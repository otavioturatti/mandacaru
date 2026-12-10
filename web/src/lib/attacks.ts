// As três fraudes do site, só em simulação (nada é enviado nem cobrado): as mesmas de
// scripts/attack/replay.ts, swap-recipient.ts e tampered.ts.
import { Keypair } from "@stellar/stellar-sdk";
import { claimArgs, forged, type ClaimArgs, type ClaimPackage } from "../../../scripts/lib/shared/claim.ts";
import { balanceOf, isSpent, simulateClaim, type Simulation } from "./chain.ts";

/** O que importa antes e depois de uma fraude: o nullifier gasto e o saldo de quem receberia. */
export type Snapshot = { spent: boolean; balance: bigint };

export async function snapshot(args: ClaimArgs): Promise<Snapshot> {
  const [spent, balance] = await Promise.all([
    isSpent(args.campaign_id, args.nullifier_hash),
    balanceOf(args.recipient),
  ]);
  return { spent, balance };
}

export type AttackOutcome = {
  /** O pacote original, sem fraude, seria aceito? (controle; no replay, não se aplica) */
  control?: Simulation;
  attack: Simulation;
  /** Quem receberia na fraude. */
  target: string;
  before: Snapshot;
  after: Snapshot;
};

async function attempt(args: ClaimArgs, control?: ClaimArgs): Promise<AttackOutcome> {
  const before = await snapshot(args);
  const controlResult = control ? await simulateClaim(control) : undefined;
  const attack = await simulateClaim(args);
  const after = await snapshot(args);
  return { control: controlResult, attack, target: args.recipient, before, after };
}

/** (a) Sacar de novo: o pacote de um saque que já aconteceu. Esperado: AlreadyClaimed (#7). */
export function replay(spent: ClaimPackage): Promise<AttackOutcome> {
  return attempt(claimArgs(spent));
}

/**
 * (b) Relayer desonesto: mantém a prova válida e troca o destinatário por uma carteira
 * dele. Esperado: InvalidProof (#8), com o controle (o pacote original) aceito.
 */
export function swapRecipient(valid: ClaimPackage, thief = Keypair.random().publicKey()): Promise<AttackOutcome> {
  return attempt({ ...claimArgs(valid), recipient: thief }, claimArgs(valid));
}

/**
 * (c) Prova adulterada: o ponto C vira o ponto A (pontos válidos da curva, mas a equação
 * do Groth16 não fecha). Esperado: InvalidProof (#8), com o controle aceito.
 */
export function tamperedProof(valid: ClaimPackage): Promise<AttackOutcome> {
  return attempt(forged(claimArgs(valid)), claimArgs(valid));
}

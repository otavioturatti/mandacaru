// O modo de reserva do site: o saque e três fraudes continuam demonstráveis sem gastar
// credencial, só em simulação (nada é enviado nem cobrado).
//
// No saque, o navegador gera a prova de verdade (o mesmo proveFor do saque) com uma
// credencial que já sacou e pergunta ao verifier implantado, em simulação, se ela confere
// com os 5 sinais públicos que o aid montaria; depois simula o claim no aid, que recusa a
// credencial pelo nullifier já gasto (AlreadyClaimed, #7) antes de olhar a prova.
//
// Nas fraudes que partem de uma prova válida (troca de carteira, prova adulterada e prova
// de outra campanha), o site monta os sinais como o aid montaria para o pacote adulterado
// e simula direto no verifier: ele não guarda estado, então o resultado não depende de o
// nullifier estar gasto. O que fica de fora são as travas que o aid confere antes da prova
// (campanha fechada, prazo, teto, saldo e nullifier gasto).
import { Keypair } from "@stellar/stellar-sdk";
import type { CampaignStatsV3 } from "../../../scripts/lib/aid-types.ts";
import { claimArgs, forged, type ClaimArgs, type ClaimPackage } from "../../../scripts/lib/shared/claim.ts";
import { CodedError } from "../../../scripts/lib/shared/coded-error.ts";
import { recipientHashOf, scopeOf } from "../../../scripts/lib/shared/encoding.ts";
import { PUBLIC_SIGNAL_ORDER_V3 } from "../../../scripts/lib/shared/registry.ts";
import { campaignStats, simulateClaim, simulateVerify, type Simulation } from "./chain.ts";
import { proveFor, type ProvedPackage } from "./claim.ts";

/** O nome de cada sinal público, na ordem do circuito v3 e do verifier. */
export type SignalName = (typeof PUBLIC_SIGNAL_ORDER_V3)[number];

/** O que o aid lê da campanha para montar os sinais: a raiz e o hash dos critérios da abertura. */
export type CampaignSignals = Pick<CampaignStatsV3, "root" | "criteria_hash">;

/**
 * Os 5 sinais públicos que o claim do aid monta para um pacote, na ordem do circuito
 * (contracts/aid/src/lib.rs, claim): o nullifier do pacote, a raiz da campanha, o escopo
 * da campanha, o hash do destinatário do pacote e o hash dos critérios da campanha. Raiz,
 * escopo, destinatário e critérios vêm da campanha e do endereço, não de quem envia.
 */
export function aidSignals(
  pkg: Pick<ClaimPackage, "campaign_id" | "recipient" | "nullifier_hash">,
  aidId: string,
  campaign: CampaignSignals,
): bigint[] {
  const byName: Record<SignalName, bigint> = {
    nullifierHash: BigInt(pkg.nullifier_hash),
    root: BigInt(campaign.root),
    scope: scopeOf(aidId, pkg.campaign_id),
    recipientHash: recipientHashOf(pkg.recipient),
    criteriaHash: BigInt(campaign.criteria_hash),
  };
  return PUBLIC_SIGNAL_ORDER_V3.map((name) => byName[name]);
}

/** Os sinais que mudaram de uma lista para a outra, pelo nome (para a página dizer o que a fraude trocou). */
export function changedSignals(control: readonly bigint[], attack: readonly bigint[]): SignalName[] {
  return PUBLIC_SIGNAL_ORDER_V3.filter((_, i) => control[i] !== attack[i]);
}

/** A campanha da própria prova, como o plano a conferiu com o contrato antes de provar. */
function ownCampaign(valid: ProvedPackage): CampaignSignals {
  return { root: valid.plan.root, criteria_hash: valid.plan.criteriaHash };
}

export type ReserveResult = ProvedPackage & {
  /** O verifier, em simulação, com a prova e os sinais que o aid montaria: true se confere. */
  verified: boolean;
  /** O claim simulado no aid. Com uma credencial que já sacou: AlreadyClaimed (#7). */
  aid: Simulation;
};

/**
 * O saque no modo de reserva: carteira nova, árvore, circuito e prova como no saque de
 * verdade (proveFor), e então duas simulações, sem relayer, sem friendbot e sem envio: o
 * verifier com os sinais que o aid montaria ("verify") e o claim no aid ("aidSim").
 */
export async function runReserve(opts: Parameters<typeof proveFor>[0]): Promise<ReserveResult> {
  const step = opts.onStep ?? (() => {});
  const proved = await proveFor(opts);
  const args = claimArgs(proved.pkg);

  step({ id: "verify", status: "running" });
  const verified = await simulateVerify(args.proof, aidSignals(proved.pkg, opts.aidId, ownCampaign(proved)));
  step({ id: "verify", status: "done", detail: { verified: String(verified) } });

  step({ id: "aidSim", status: "running" });
  const aid = await simulateClaim(args);
  step({ id: "aidSim", status: "done", detail: aid.accepted ? { accepted: "true" } : { code: aid.code, name: aid.name } });

  return { ...proved, verified, aid };
}

/** Uma fraude simulada direto no verifier: o controle (a prova e os sinais certos) e a fraude. */
export type VerifierOutcome = {
  /** A prova de partida com os sinais que o aid montaria: o verifier aceita? */
  control: boolean;
  /** A fraude: o verifier aceita? (esperado: false) */
  attack: boolean;
  /** Os sinais do controle e os da fraude, na ordem do circuito. */
  signals: { control: bigint[]; attack: bigint[] };
  /** Quem receberia na fraude. */
  target: string;
};

async function atVerifier(
  valid: ProvedPackage,
  aidId: string,
  attack: { proof?: ClaimArgs["proof"]; pkg?: Partial<ClaimPackage>; campaign?: CampaignSignals },
): Promise<VerifierOutcome> {
  const args = claimArgs(valid.pkg);
  const control = aidSignals(valid.pkg, aidId, ownCampaign(valid));
  const pkg = { ...valid.pkg, ...attack.pkg };
  const signals = aidSignals(pkg, aidId, attack.campaign ?? ownCampaign(valid));
  const controlOk = await simulateVerify(args.proof, control);
  const attackOk = await simulateVerify(attack.proof ?? args.proof, signals);
  return { control: controlOk, attack: attackOk, signals: { control, attack: signals }, target: pkg.recipient };
}

/**
 * Relayer desonesto, no verifier: a mesma prova, com o recipientHash da carteira do ladrão
 * (o que o aid calcularia do endereço da chamada). Esperado: false.
 */
export function swapAtVerifier(valid: ProvedPackage, aidId: string, thief = Keypair.random().publicKey()): Promise<VerifierOutcome> {
  return atVerifier(valid, aidId, { pkg: { recipient: thief } });
}

/** Prova adulterada, no verifier: C vira A (forged dos scripts), com os mesmos sinais do controle. Esperado: false. */
export function forgedAtVerifier(valid: ProvedPackage, aidId: string): Promise<VerifierOutcome> {
  return atVerifier(valid, aidId, { proof: forged(claimArgs(valid.pkg)).proof });
}

/**
 * Prova de outra campanha, no verifier: o aid montaria o escopo da campanha `to` e usaria a
 * raiz e o hash dos critérios que ela gravou na abertura (lidos do stats dela). Esperado: false.
 */
export async function crossAtVerifier(valid: ProvedPackage, aidId: string, to: number): Promise<VerifierOutcome> {
  const stats = await campaignStats(to);
  if (!stats) throw new CodedError("campaignMissing", `a campanha ${to} não existe`, { campaign: to });
  return atVerifier(valid, aidId, { pkg: { campaign_id: to }, campaign: stats });
}

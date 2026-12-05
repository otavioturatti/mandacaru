import { readdirSync } from "node:fs";
import { join } from "node:path";
import { claimArgs, readClaimPackage } from "../lib/claim-package.ts";
import { brl, clientFor, ContractCallError, identity, keypairOf, read } from "../lib/stellar.ts";

export type ClaimArgs = ReturnType<typeof claimArgs>;

/** Lê o estado que importa antes e depois de um ataque: nullifier gasto e saldo do destinatário. */
export async function snapshot(args: ClaimArgs): Promise<string> {
  const aid = await clientFor("aid");
  const token = await clientFor("token");
  const spent = await read<boolean>(aid, "is_spent", { campaign_id: args.campaign_id, nullifier_hash: args.nullifier_hash });
  const balance = await read<bigint>(token, "balance", { id: args.recipient });
  return `nullifier gasto: ${spent}, saldo de ${args.recipient.slice(0, 8)}...: ${brl(balance)}`;
}

/** Simula o claim como o relayer faria (nada é enviado) e devolve o erro do contrato, se houver. */
export async function simulateClaim(args: ClaimArgs): Promise<string | undefined> {
  const aid = await clientFor("aid", keypairOf(identity("relayer")));
  try {
    await read(aid, "claim", args);
    return undefined;
  } catch (e) {
    if (e instanceof ContractCallError) return e.errorName;
    throw e;
  }
}

/**
 * Confere que o contrato recusa o ataque com o erro esperado; sai com código 1 se não recusar.
 * `watch` é o saque cujo estado é mostrado antes e depois (por padrão, o próprio ataque).
 */
export async function expectRejected(label: string, args: ClaimArgs, expected: string, watch = args): Promise<void> {
  console.log(`antes:  ${await snapshot(watch)}`);
  const error = await simulateClaim(args);
  if (error !== expected) {
    console.error(`✗ ${label}: esperado ${expected}, veio ${error ?? "ACEITO"}`);
    process.exit(1);
  }
  console.log(`✓ ${label}: recusado pelo contrato com ${expected}`);
  console.log(`depois: ${await snapshot(watch)}`);
}

/** Primeiro pacote em .secrets/claims cujo nullifier já foi gasto (um saque que já aconteceu). */
export async function spentPackage(): Promise<ClaimArgs> {
  const dir = join(process.env.MANDACARU_SECRETS_DIR ?? ".secrets", "claims");
  const aid = await clientFor("aid");
  for (const name of readdirSync(dir).sort()) {
    const args = claimArgs(readClaimPackage(join(dir, name)));
    if (await read<boolean>(aid, "is_spent", { campaign_id: args.campaign_id, nullifier_hash: args.nullifier_hash })) {
      return args;
    }
  }
  throw new Error("nenhum saque feito ainda: rode familia:prove e relayer:submit antes");
}

import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { claimPackage, type ClaimPackage, type ProofBytes } from "./shared/claim.ts";

// O formato do pacote e a conversão para os argumentos do claim vivem em shared/claim.ts,
// que o site (web/) também usa; aqui ficam a gravação e a leitura do arquivo.
export { claimArgs, type ClaimPackage } from "./shared/claim.ts";

const claimsDir = () => join(process.env.MANDACARU_SECRETS_DIR ?? ".secrets", "claims");

/**
 * Grava o pacote em .secrets/claims/campanha-<id>-<12 primeiros hex do nullifier>.json
 * (ou em $MANDACARU_SECRETS_DIR/claims) e devolve o caminho.
 */
export function writeClaimPackage(p: {
  campaignId: number;
  recipient: string;
  nullifierHash: bigint;
  proof: ProofBytes;
}): string {
  mkdirSync(claimsDir(), { recursive: true, mode: 0o700 });
  const pkg = claimPackage(p);
  const file = join(claimsDir(), `campanha-${p.campaignId}-${p.nullifierHash.toString(16).padStart(64, "0").slice(0, 12)}.json`);
  writeFileSync(file, JSON.stringify(pkg, null, 2) + "\n", { mode: 0o600 });
  chmodSync(file, 0o600);
  return file;
}

export function readClaimPackage(file: string): ClaimPackage {
  return JSON.parse(readFileSync(file, "utf8")) as ClaimPackage;
}

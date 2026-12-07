import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ProofBytes } from "./proof.ts";

/**
 * O que a família entrega ao relayer: campanha, destinatário, nullifier e prova.
 * Nenhum segredo da família vai aqui; o relayer não descobre qual família é.
 */
export type ClaimPackage = {
  campaign_id: number;
  recipient: string;
  nullifier_hash: string;
  proof: { a: string; b: string; c: string };
};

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
  const pkg: ClaimPackage = {
    campaign_id: p.campaignId,
    recipient: p.recipient,
    nullifier_hash: p.nullifierHash.toString(),
    proof: { a: p.proof.a.toString("hex"), b: p.proof.b.toString("hex"), c: p.proof.c.toString("hex") },
  };
  const file = join(claimsDir(), `campanha-${p.campaignId}-${p.nullifierHash.toString(16).padStart(64, "0").slice(0, 12)}.json`);
  writeFileSync(file, JSON.stringify(pkg, null, 2) + "\n", { mode: 0o600 });
  chmodSync(file, 0o600);
  return file;
}

export function readClaimPackage(file: string): ClaimPackage {
  return JSON.parse(readFileSync(file, "utf8")) as ClaimPackage;
}

/** Argumentos do método claim do contrato aid. */
export function claimArgs(pkg: ClaimPackage) {
  const bytes = (hex: string, len: number, name: string) => {
    const b = Buffer.from(hex, "hex");
    if (b.length !== len) throw new Error(`proof.${name} deveria ter ${len} bytes, tem ${b.length}`);
    return b;
  };
  return {
    campaign_id: pkg.campaign_id,
    recipient: pkg.recipient,
    nullifier_hash: BigInt(pkg.nullifier_hash),
    proof: { a: bytes(pkg.proof.a, 96, "a"), b: bytes(pkg.proof.b, 192, "b"), c: bytes(pkg.proof.c, 96, "c") },
  };
}

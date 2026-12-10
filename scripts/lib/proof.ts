import { readFileSync } from "node:fs";
import { proveCircuit, serializeProof, type SnarkjsProof } from "@caatinga/zk";
import { proofBytesFrom, type ProofBytes } from "./shared/claim.ts";

export type { ProofBytes };

/** Caminhos do circuito claim, os mesmos que o `ctg zk prove claim` usa. */
export const CLAIM = {
  circuitName: "claim",
  circuitPath: "circuits/claim",
  artifactsDir: ".artifacts/zk/claim",
} as const;

/** Gera a prova do circuito claim a partir do input em `inputPath`, pela biblioteca do Caatinga. */
export async function proveClaim(inputPath: string): Promise<{ proof: SnarkjsProof; publicSignals: string[] }> {
  await proveCircuit({ ...CLAIM, inputPath, debug: false });
  const read = (file: string) => JSON.parse(readFileSync(`${CLAIM.artifactsDir}/${file}`, "utf8"));
  return { proof: read("proof.json"), publicSignals: read("public.json") };
}

/**
 * Converte a prova do snarkjs nos bytes que o host Soroban espera (via serializeProof do
 * Caatinga). A junção dos bytes vive em shared/claim.ts, que o site (web/) também usa.
 */
export function proofBytes(proof: SnarkjsProof): ProofBytes {
  return proofBytesFrom(serializeProof(proof));
}

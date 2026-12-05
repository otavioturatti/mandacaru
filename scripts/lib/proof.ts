import { readFileSync } from "node:fs";
import { proveCircuit, serializeProof, type SnarkjsProof } from "@caatinga/zk";

/** Caminhos do circuito claim, os mesmos que o `ctg zk prove claim` usa. */
export const CLAIM = {
  circuitName: "claim",
  circuitPath: "circuits/claim",
  artifactsDir: ".artifacts/zk/claim",
  inputPath: "circuits/claim/input.json",
} as const;

/** Prova no formato do contrato: G1 com 96 bytes (x||y), G2 com 192 bytes. */
export type ProofBytes = { a: Buffer; b: Buffer; c: Buffer };

/** Gera a prova do circuito claim a partir do input.json, pela biblioteca do Caatinga. */
export async function proveClaim(): Promise<{ proof: SnarkjsProof; publicSignals: string[] }> {
  await proveCircuit({ ...CLAIM, debug: false });
  const read = (file: string) => JSON.parse(readFileSync(`${CLAIM.artifactsDir}/${file}`, "utf8"));
  return { proof: read("proof.json"), publicSignals: read("public.json") };
}

/** Converte a prova do snarkjs nos bytes que o host Soroban espera (via serializeProof do Caatinga). */
export function proofBytes(proof: SnarkjsProof): ProofBytes {
  const s = serializeProof(proof);
  return {
    a: Buffer.concat([s.a.x, s.a.y]),
    b: Buffer.concat([s.b.x[0], s.b.x[1], s.b.y[0], s.b.y[1]]),
    c: Buffer.concat([s.c.x, s.c.y]),
  };
}

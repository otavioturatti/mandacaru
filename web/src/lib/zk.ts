// O lado ZK do site: Poseidon pelo mesmo circuito hash2 dos scripts, e a prova Groth16
// pelo snarkjs, com os mesmos main.wasm e circuit_final.zkey de .artifacts/zk/claim/.
// Roda no navegador e no Node (os testes e o teste de ponta a ponta usam este módulo).
import { serializeProof } from "@caatinga/zk/browser";
import { WitnessCalculatorBuilder } from "circom_runtime";
import type * as Snarkjs from "snarkjs";
import { PUBLIC_SIGNAL_ORDER } from "../../../scripts/lib/shared/encoding.ts";
import { proofBytesFrom, type ClaimInput, type ProofBytes } from "../../../scripts/lib/shared/claim.ts";
import { poseidonWith, type Poseidon, type WitnessCalculator } from "../../../scripts/lib/shared/poseidon.ts";

/** Poseidon255 calculado pelo witness do hash2.wasm (o mesmo dos scripts, compilado de circuits/hash2). */
export function poseidonFromWasm(hash2Wasm: Uint8Array): Poseidon {
  let calculator: Promise<WitnessCalculator> | undefined;
  return poseidonWith(() => (calculator ??= WitnessCalculatorBuilder(hash2Wasm)));
}

export type SnarkjsProof = Awaited<ReturnType<typeof Snarkjs.groth16.fullProve>>["proof"];

export type ProvedClaim = {
  proof: SnarkjsProof;
  publicSignals: string[];
  /** Bytes da prova no formato do contrato (serializeProof do Caatinga). */
  bytes: ProofBytes;
  /** Tempo da prova (witness + Groth16), em milissegundos. */
  ms: number;
};

/**
 * Gera a prova do circuito claim, como o `proveClaim` dos scripts, mas na memória: o
 * input com os segredos não vai para disco nenhum. Confere que os sinais públicos saíram
 * na ordem do circuito (nullifierHash, root, scope, recipientHash) com os valores esperados.
 */
export async function proveClaim(
  input: ClaimInput,
  expected: { nullifierHash: bigint; root: bigint; scope: bigint; recipientHash: bigint },
  claimWasm: Uint8Array,
  claimZkey: Uint8Array,
): Promise<ProvedClaim> {
  // O snarkjs é grande: o navegador só o baixa na primeira prova.
  const snarkjs = await import("snarkjs");
  const started = performance.now();
  const { proof, publicSignals } = await snarkjs.groth16.fullProve(
    input,
    { type: "mem", data: claimWasm },
    { type: "mem", data: claimZkey },
  );
  const ms = performance.now() - started;
  PUBLIC_SIGNAL_ORDER.forEach((name, i) => {
    if (BigInt(publicSignals[i]) !== expected[name]) {
      throw new Error(`o sinal público ${name} da prova não é o esperado`);
    }
  });
  return { proof, publicSignals, bytes: proofBytesFrom(serializeProof(proof)), ms };
}

// O lado ZK do site: Poseidon pelo mesmo circuito hash2 dos scripts, e a prova Groth16
// pelo snarkjs, com os mesmos main.wasm e circuit_final.zkey de .artifacts/zk/claim/.
// Roda no navegador e no Node (os testes e o teste de ponta a ponta usam este módulo).
import { serializeProof } from "@caatinga/zk/browser";
import { WitnessCalculatorBuilder } from "circom_runtime";
import type * as Snarkjs from "snarkjs";
import { proofBytesFrom, type ProofBytes } from "../../../scripts/lib/shared/claim.ts";
import { CodedError } from "../../../scripts/lib/shared/coded-error.ts";
import { poseidonWith, type Poseidon, type WitnessCalculator } from "../../../scripts/lib/shared/poseidon.ts";
import { PUBLIC_SIGNAL_ORDER_V3, type ClaimInputV3 } from "../../../scripts/lib/shared/registry.ts";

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

export type PublicSignalsV3 = Record<(typeof PUBLIC_SIGNAL_ORDER_V3)[number], bigint>;

/**
 * Gera a prova do circuito claim v3, como o `proveRegistryClaim` dos scripts, mas na
 * memória: o input com os segredos, o município e a renda não vai para disco nenhum.
 * Confere que saíram os 5 sinais públicos, na ordem do circuito (nullifierHash, root,
 * scope, recipientHash, criteriaHash), com os valores esperados.
 */
export async function proveClaim(
  input: ClaimInputV3,
  expected: PublicSignalsV3,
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
  if (publicSignals.length !== PUBLIC_SIGNAL_ORDER_V3.length) {
    throw new CodedError(
      "signalCount",
      `a prova tem ${publicSignals.length} sinais públicos; a v3 tem ${PUBLIC_SIGNAL_ORDER_V3.length}`,
      { count: publicSignals.length, expected: PUBLIC_SIGNAL_ORDER_V3.length },
    );
  }
  PUBLIC_SIGNAL_ORDER_V3.forEach((name, i) => {
    if (BigInt(publicSignals[i]) !== expected[name]) {
      throw new CodedError("signalMismatch", `o sinal público ${name} da prova não é o esperado`, { name });
    }
  });
  return { proof, publicSignals, bytes: proofBytesFrom(serializeProof(proof)), ms };
}

/** Onde o circuito recusou: o template (sem o sufixo numérico do compilador) e a linha do fonte. */
export type WitnessFrame = { template: string; line: number };

/**
 * A restrição que recusou (`template`, `line`) e a pilha inteira, de dentro para fora
 * (`frames`). A pilha começa nos blocos de construção (Num2Bits, Poseidon255); a restrição
 * que importa é a primeira que não é um deles, como a AssertLessEqThan que chama o Num2Bits.
 */
export type WitnessRefusal = WitnessFrame & { frames: WitnessFrame[] };

/** Templates de bits.circom e poseidon255.circom: peças usadas pelas restrições do claim. */
const BUILDING_BLOCKS = new Set(["Num2Bits", "Poseidon255", "x5", "m", "ark"]);

/**
 * Lê o erro do witness ("Error in template AssertInList_12 line: 20"): é assim que o
 * circuito recusa uma entrada que não cumpre as restrições, antes de haver prova. Devolve
 * `undefined` se o erro não veio de uma restrição do circuito.
 */
export function witnessRefusal(e: unknown): WitnessRefusal | undefined {
  const text = [e instanceof Error ? e.message : String(e), ...Object.values((e as object) ?? {}).map(String)].join("\n");
  const frames: WitnessFrame[] = [];
  for (const m of text.matchAll(/Error in template (\S+) line: (\d+)/g)) {
    const frame = { template: m[1].replace(/_\d+$/, ""), line: Number(m[2]) };
    if (!frames.some((f) => f.template === frame.template && f.line === frame.line)) frames.push(frame);
  }
  if (frames.length === 0) return undefined;
  const main = frames.find((f) => !BUILDING_BLOCKS.has(f.template)) ?? frames[0];
  return { ...main, frames };
}

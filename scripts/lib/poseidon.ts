import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { poseidonWith } from "./shared/poseidon.ts";
import { witnessCalculator, type WitnessCalculator } from "./witness.ts";

const DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "build", "hash2_js");
let calculator: Promise<WitnessCalculator> | undefined;

function load(): Promise<WitnessCalculator> {
  calculator ??= witnessCalculator(DIR, "hash2.wasm").catch((e) => {
    calculator = undefined;
    throw new Error(`${(e as Error).message} (rode \`npm run circuit:hash2\`)`);
  });
  return calculator;
}

// O cálculo (e a recusa de valores fora do campo) vive em shared/poseidon.ts, que o
// site (web/) também usa, com o mesmo hash2.wasm baixado pelo navegador.
const hashes = poseidonWith(load);

/** Poseidon255 de uma entrada (t = 2), igual ao circuito e ao soroban-poseidon. */
export async function poseidon1(a: bigint): Promise<bigint> {
  return hashes.poseidon1(a);
}

/** Poseidon255 de duas entradas (t = 3), igual ao circuito e ao soroban-poseidon. */
export async function poseidon2(a: bigint, b: bigint): Promise<bigint> {
  return hashes.poseidon2(a, b);
}

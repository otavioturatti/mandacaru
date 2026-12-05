import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// Ordem do campo escalar do BLS12-381.
const R = 0x73eda753299d7d483339d80809a1d80553bda402fffe5bfeffffffff00000001n;
const DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "build", "hash2_js");

type WitnessCalculator = {
  calculateWitness(input: Record<string, string>, sanityCheck: boolean): Promise<bigint[]>;
};
let calculator: Promise<WitnessCalculator> | undefined;

function load(): Promise<WitnessCalculator> {
  if (!calculator) {
    if (!existsSync(join(DIR, "hash2.wasm"))) {
      throw new Error("build/hash2_js não existe: rode `npm run circuit:hash2`");
    }
    const require = createRequire(import.meta.url);
    const builder = require(join(DIR, "witness_calculator.js"));
    calculator = builder(readFileSync(join(DIR, "hash2.wasm")));
  }
  return calculator!;
}

function assertField(x: bigint): void {
  // O witness do circom reduz a entrada módulo R em silêncio; aqui isso seria
  // um erro escondido (x e x + R virariam o mesmo hash), então recusamos.
  if (x < 0n || x >= R) throw new RangeError(`valor fora do campo BLS12-381: ${x}`);
}

async function run(a: bigint, b: bigint): Promise<[bigint, bigint]> {
  assertField(a);
  assertField(b);
  const w = await (await load()).calculateWitness({ a: a.toString(), b: b.toString() }, true);
  // w[0] é a constante 1; depois vêm as saídas na ordem declarada (h1, h2).
  return [w[1], w[2]];
}

/** Poseidon255 de uma entrada (t = 2), igual ao circuito e ao soroban-poseidon. */
export async function poseidon1(a: bigint): Promise<bigint> {
  return (await run(a, 0n))[0];
}

/** Poseidon255 de duas entradas (t = 3), igual ao circuito e ao soroban-poseidon. */
export async function poseidon2(a: bigint, b: bigint): Promise<bigint> {
  return (await run(a, b))[1];
}

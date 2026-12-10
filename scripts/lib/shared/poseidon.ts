// Parte pura de poseidon.ts, sem dependência do Node: usada pelos scripts e pelo site (web/).
// O hash é o witness do circuito circuits/hash2 (o mesmo Poseidon255 do claim); quem
// chama diz como carregar o calculador (do disco, nos scripts; baixado, no navegador).
import { R } from "./encoding.ts";

/** O calculador de witness que o circom gera (witness_calculator.js ou circom_runtime). */
export type WitnessCalculator = {
  calculateWitness(input: Record<string, unknown>, sanityCheck: boolean): Promise<bigint[]>;
};

export type Poseidon = {
  /** Poseidon255 de uma entrada (t = 2), igual ao circuito e ao soroban-poseidon. */
  poseidon1(a: bigint): Promise<bigint>;
  /** Poseidon255 de duas entradas (t = 3), igual ao circuito e ao soroban-poseidon. */
  poseidon2(a: bigint, b: bigint): Promise<bigint>;
};

function assertField(x: bigint): void {
  // O witness do circom reduz a entrada módulo R em silêncio; aqui isso seria
  // um erro escondido (x e x + R virariam o mesmo hash), então recusamos.
  if (x < 0n || x >= R) throw new RangeError(`valor fora do campo BLS12-381: ${x}`);
}

/** Poseidon255 calculado pelo witness do circuito hash2, carregado por `load`. */
export function poseidonWith(load: () => Promise<WitnessCalculator>): Poseidon {
  async function run(a: bigint, b: bigint): Promise<[bigint, bigint]> {
    assertField(a);
    assertField(b);
    const w = await (await load()).calculateWitness({ a: a.toString(), b: b.toString() }, true);
    // w[0] é a constante 1; depois vêm as saídas na ordem declarada (h1, h2).
    return [w[1], w[2]];
  }
  return {
    poseidon1: async (a) => (await run(a, 0n))[0],
    poseidon2: async (a, b) => (await run(a, b))[1],
  };
}

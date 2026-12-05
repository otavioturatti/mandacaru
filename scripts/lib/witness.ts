import { copyFileSync, existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";

export type WitnessCalculator = {
  calculateWitness(input: Record<string, unknown>, sanityCheck: boolean): Promise<bigint[]>;
};

/**
 * Carrega o calculador de witness que o circom gera em `<circuito>_js/`.
 * O `witness_calculator.js` dele é CommonJS e este projeto é ESM, então ele é
 * carregado por uma cópia `.cjs` na mesma pasta (que é gerada e ignorada pelo git).
 */
export async function witnessCalculator(jsDir: string, wasmName: string): Promise<WitnessCalculator> {
  const dir = resolve(jsDir);
  const wasm = join(dir, wasmName);
  if (!existsSync(wasm)) throw new Error(`${wasm} não existe: compile o circuito antes`);
  const cjs = join(dir, "witness_calculator.cjs");
  copyFileSync(join(dir, "witness_calculator.js"), cjs);
  const builder = createRequire(import.meta.url)(cjs);
  return builder(readFileSync(wasm));
}

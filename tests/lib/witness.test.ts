import { execFile } from "node:child_process";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

const run = promisify(execFile);
const code = (jsDir: string) => `
import { witnessCalculator } from "./scripts/lib/witness.ts";
const c = await witnessCalculator(${JSON.stringify(jsDir)}, "hash2.wasm");
const w = await c.calculateWitness({ a: "1", b: "2" }, true);
console.log(w[2].toString());
`;

describe("witnessCalculator", () => {
  it("vários processos carregando ao mesmo tempo não se atropelam (corrida no .cjs)", async () => {
    // Numa cópia própria de build/hash2_js: apagar o .cjs do original derrubaria os
    // outros arquivos de teste que o vitest roda em paralelo e usam o mesmo calculador.
    const work = mkdtempSync(join(tmpdir(), "mandacaru-witness-"));
    const jsDir = join(work, "hash2_js");
    try {
      cpSync("build/hash2_js", jsDir, { recursive: true });
      for (let round = 0; round < 3; round++) {
        rmSync(join(jsDir, "witness_calculator.cjs"), { force: true });
        const outs = await Promise.all(
          Array.from({ length: 12 }, () =>
            run(process.execPath, ["--import", "tsx", "--input-type=module", "-e", code(jsDir)]).then((r) =>
              r.stdout.trim(),
            ),
          ),
        );
        expect(new Set(outs)).toEqual(
          new Set(["28821147804331559602169231704816259064962739503761913593647409715501647586810"]),
        );
      }
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
  }, 120_000);
});

import { execFile } from "node:child_process";
import { rmSync } from "node:fs";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

const run = promisify(execFile);
const CODE = `
import { witnessCalculator } from "./scripts/lib/witness.ts";
const c = await witnessCalculator("build/hash2_js", "hash2.wasm");
const w = await c.calculateWitness({ a: "1", b: "2" }, true);
console.log(w[2].toString());
`;

describe("witnessCalculator", () => {
  it("vários processos carregando ao mesmo tempo não se atropelam (corrida no .cjs)", async () => {
    for (let round = 0; round < 3; round++) {
      rmSync("build/hash2_js/witness_calculator.cjs", { force: true });
      const outs = await Promise.all(
        Array.from({ length: 12 }, () =>
          run(process.execPath, ["--import", "tsx", "--input-type=module", "-e", CODE]).then((r) => r.stdout.trim()),
        ),
      );
      expect(new Set(outs)).toEqual(
        new Set(["28821147804331559602169231704816259064962739503761913593647409715501647586810"]),
      );
    }
  }, 120_000);
});

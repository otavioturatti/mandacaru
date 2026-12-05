import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadFamilies, newFamily, saveFamilies } from "../../scripts/lib/family.ts";
import { poseidon2 } from "../../scripts/lib/poseidon.ts";

// Cada teste usa uma pasta de segredos sintética no tmp; apaga no fim.
afterEach(() => {
  if (process.env.MANDACARU_SECRETS_DIR) rmSync(process.env.MANDACARU_SECRETS_DIR, { recursive: true, force: true });
  delete process.env.MANDACARU_SECRETS_DIR;
});

describe("family", () => {
  it("commitment = poseidon2(nullifierKey, secret)", async () => {
    const f = await newFamily();
    expect(f.commitment).toBe(await poseidon2(f.nullifierKey, f.secret));
    expect(f.nullifierKey).not.toBe(f.secret);
  });

  it("salva e carrega as famílias de uma campanha, com arquivo legível só pelo dono", async () => {
    process.env.MANDACARU_SECRETS_DIR = mkdtempSync(join(tmpdir(), "mandacaru-"));
    const fams = [await newFamily(), await newFamily()];
    saveFamilies(7, fams);
    expect(loadFamilies(7)).toEqual(fams);
    const file = join(process.env.MANDACARU_SECRETS_DIR, "families-campaign-7.json");
    expect(statSync(file).mode & 0o077).toBe(0);
    expect(readFileSync(file, "utf8")).toContain(fams[0].secret.toString());
  });
});

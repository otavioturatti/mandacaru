import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import vectors from "../vectors/encoding.json" with { type: "json" };
import { writeClaimInput } from "../../scripts/lib/claim-input.ts";
import { newFamily } from "../../scripts/lib/family.ts";
import { recipientHashOf, scopeOf } from "../../scripts/lib/field.ts";
import { CLAIM, proveClaim } from "../../scripts/lib/proof.ts";
import { withSecretDir } from "../../scripts/lib/secret-dir.ts";
import { buildTree } from "../../scripts/lib/tree.ts";

describe("proveClaim (o que sobra no disco depois de uma prova)", () => {
  it("o witness fica só na memória: nenhum .wtns e nenhum arquivo em .artifacts/zk/claim/ com os segredos da família", async () => {
    const fams = [await newFamily(), await newFamily()];
    const tree = await buildTree(fams.map((f) => f.commitment));
    const scope = scopeOf(vectors.aidContractId, vectors.campaignId);
    const { publicSignals } = await withSecretDir(async (dir) => {
      const input = join(dir, "input.json");
      writeClaimInput(fams[1], tree.path(1), tree.root, scope, recipientHashOf(vectors.recipient), input);
      return proveClaim(input);
    });
    expect(publicSignals).toHaveLength(4);

    const files = readdirSync(CLAIM.artifactsDir)
      .map((f) => join(CLAIM.artifactsDir, f))
      .filter((f) => statSync(f).isFile());
    expect(files.filter((f) => f.endsWith(".wtns"))).toEqual([]);
    const secrets = [fams[1].secret.toString(), fams[1].nullifierKey.toString()];
    for (const f of files) {
      const text = readFileSync(f, "latin1");
      for (const s of secrets) expect(text.includes(s), `${f} contém um segredo da família`).toBe(false);
    }
  }, 60_000);
});

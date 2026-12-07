import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import vectors from "../vectors/encoding.json" with { type: "json" };
import { writeClaimInput } from "../../scripts/lib/claim-input.ts";
import { newFamily } from "../../scripts/lib/family.ts";
import { recipientHashOf, scopeOf } from "../../scripts/lib/field.ts";
import { CLAIM, proveClaim } from "../../scripts/lib/proof.ts";
import { withSecretDir } from "../../scripts/lib/secret-dir.ts";
import { buildTree } from "../../scripts/lib/tree.ts";

/** Todos os arquivos de `dir`, com as subpastas. */
function filesUnder(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: "utf8" })
    .map((f) => join(dir, f))
    .filter((f) => statSync(f).isFile());
}

/**
 * Formas em que um segredo apareceria num arquivo: decimal (input e JSON), hexadecimal,
 * e os 32 bytes em little-endian (o formato binário do witness, `.wtns`) e em big-endian.
 */
function encodings(x: bigint): Buffer[] {
  const be = Buffer.from(x.toString(16).padStart(64, "0"), "hex");
  return [Buffer.from(x.toString()), Buffer.from(x.toString(16)), be, Buffer.from(be).reverse()];
}

// O que o teste confere é o que sobra no disco depois da prova. Um arquivo gravado e
// apagado no meio dela não aparece aqui; que o witness fica na memória é o que o
// `snarkjs groth16 fullprove` faz.
describe("proveClaim (o que sobra no disco depois de uma prova)", () => {
  it("nenhum .wtns e nenhum arquivo com os segredos da família em .artifacts/zk/claim/ (com subpastas) nem no diretório temporário da prova", async () => {
    const fams = [await newFamily(), await newFamily()];
    const tree = await buildTree(fams.map((f) => f.commitment));
    const scope = scopeOf(vectors.aidContractId, vectors.campaignId);
    // Um diretório temporário só desta prova: a pasta dos segredos (withSecretDir) e o
    // snarkjs, que roda num processo filho e herda o TMPDIR, gravariam aqui.
    const tmp = mkdtempSync(join(tmpdir(), "mandacaru-prove-tmp-"));
    const oldTmp = process.env.TMPDIR;
    process.env.TMPDIR = tmp;
    try {
      const { publicSignals } = await withSecretDir(async (dir) => {
        expect(dir.startsWith(tmp)).toBe(true);
        const input = join(dir, "input.json");
        writeClaimInput(fams[1], tree.path(1), tree.root, scope, recipientHashOf(vectors.recipient), input);
        return proveClaim(input);
      });
      expect(publicSignals).toHaveLength(4);

      const files = [...filesUnder(CLAIM.artifactsDir), ...filesUnder(tmp)];
      expect(files.filter((f) => f.endsWith(".wtns"))).toEqual([]);
      const secrets = [fams[1].secret, fams[1].nullifierKey].flatMap(encodings);
      for (const f of files) {
        const bytes = readFileSync(f);
        for (const s of secrets) expect(bytes.includes(s), `${f} contém um segredo da família`).toBe(false);
      }
    } finally {
      if (oldTmp === undefined) delete process.env.TMPDIR;
      else process.env.TMPDIR = oldTmp;
      rmSync(tmp, { recursive: true, force: true });
    }
  }, 60_000);
});

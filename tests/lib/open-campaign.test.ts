import { describe, expect, it } from "vitest";
import {
  openCampaignChecked,
  rootMatchesCommitments,
  sameCommitments,
  type OpenArgs,
} from "../../scripts/lib/open-campaign.ts";
import { buildTree } from "../../scripts/lib/tree.ts";

const ARGS: OpenArgs = { campaign_id: 7, amount: 500n, claim_until: 2_000n };

describe("openCampaignChecked (só abre a campanha com a raiz da árvore das famílias)", () => {
  it("simula com os mesmos argumentos, confere a raiz e só então envia, uma vez", async () => {
    const calls: [string, OpenArgs][] = [];
    const r = await openCampaignChecked(
      ARGS,
      42n,
      async (a) => {
        calls.push(["simula", a]);
        return 42n;
      },
      async (a) => {
        calls.push(["envia", a]);
        return { result: 42n, hash: "abc" };
      },
    );
    expect(r).toEqual({ root: 42n, hash: "abc" });
    // Os argumentos inteiros (campanha, valor e prazo), não só a campanha: um envio com
    // outro valor ou outro prazo passaria pela conferência da raiz, que não depende deles.
    expect(calls).toEqual([
      ["simula", ARGS],
      ["envia", ARGS],
    ]);
  });

  it("raiz da simulação diferente: recusa sem enviar nada", async () => {
    let sends = 0;
    const send = async () => {
      sends++;
      return { result: 43n, hash: "x" };
    };
    await expect(openCampaignChecked(ARGS, 42n, async () => 43n, send)).rejects.toThrow(/nada foi enviado/);
    expect(sends).toBe(0);
  });

  it("raiz devolvida pela rede diferente da simulada: avisa que a campanha já foi aberta", async () => {
    const send = async () => ({ result: 44n, hash: "def" });
    await expect(openCampaignChecked(ARGS, 42n, async () => 42n, send)).rejects.toThrow(/já foi aberta.*def/);
  });
});

describe("rootMatchesCommitments (retomada com a campanha já aberta)", () => {
  it("aceita só a raiz da árvore dos compromissos, na ordem e completos", async () => {
    const commitments = [11n, 22n, 33n];
    const { root } = await buildTree(commitments);
    expect(await rootMatchesCommitments(root, commitments)).toBe(true);
    expect(await rootMatchesCommitments(root + 1n, commitments)).toBe(false);
    expect(await rootMatchesCommitments(root, [11n, 22n])).toBe(false);
    expect(await rootMatchesCommitments(root, [22n, 11n, 33n])).toBe(false);
  });
});

describe("sameCommitments (lista publicada contra as famílias salvas em .secrets/)", () => {
  it("aceita só a mesma lista, completa e na mesma ordem", () => {
    expect(sameCommitments([11n, 22n, 33n], [11n, 22n, 33n])).toBe(true);
    expect(sameCommitments([11n, 22n, 33n], [11n, 22n])).toBe(false);
    expect(sameCommitments([11n, 22n], [11n, 22n, 33n])).toBe(false);
    expect(sameCommitments([11n, 22n, 33n], [22n, 11n, 33n])).toBe(false);
    expect(sameCommitments([11n, 22n, 33n], [11n, 22n, 34n])).toBe(false);
    expect(sameCommitments([], [])).toBe(true);
  });
});

import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { CampaignStatsV3 } from "../../scripts/lib/aid-types.ts";
import { auditProblemsV3 } from "../../scripts/lib/audit.ts";
import { claimsLeft, missingFunds } from "../../scripts/lib/funding.ts";
import { openCampaignCheckedV3, openingProblems, publicLeavesProblem, type OpenArgsV3 } from "../../scripts/lib/open-campaign-v3.ts";
import { existingCampaigns, PUBLIC_CREDENTIALS_DIR, publicDemoLeaves, publicLeavesIn } from "../../scripts/lib/public-leaves.ts";
import type { StoredFamily } from "../../scripts/lib/registry-store.ts";

const args: OpenArgsV3 = {
  campaign_id: 1,
  amount: 500n,
  claim_until: 2_000n,
  max_claims: 3,
  municipios: [4304606, 4314902],
  renda_max: 80_000,
};
const expected = { root: 11n, enrolled: 5, criteriaHash: 22n };
// Raiz sem folha pública: a abertura de sempre.
const safe = { leavesAtOpening: [1n, 2n, 3n, 4n, 5n], publicLeaves: new Set<bigint>([9n]), demonstracao: false };
const stats = (over: Partial<CampaignStatsV3> = {}): CampaignStatsV3 => ({
  enrolled: 5,
  claimed: 0,
  amount: 500n,
  balance: 0n,
  open: true,
  claim_until: 2_000n,
  paid: 0n,
  root: 11n,
  max_claims: 3,
  municipios: [4304606, 4314902],
  renda_max: 80_000,
  criteria_hash: 22n,
  ...over,
});

describe("openingProblems (o que o contrato gravaria contra o que os scripts calculam)", () => {
  it("nada diverge quando raiz, total, critérios, teto, municípios e renda batem", () => {
    expect(openingProblems(stats(), args, expected)).toEqual([]);
  });

  it.each([
    ["raiz", { root: 12n }, /raiz/],
    ["total na abertura", { enrolled: 4 }, /4 famílias na abertura/],
    ["hash dos critérios", { criteria_hash: 23n }, /hash dos critérios/],
    ["teto", { max_claims: 2 }, /teto 2/],
    ["ordem dos municípios", { municipios: [4314902, 4304606] }, /municípios/],
    ["renda máxima", { renda_max: 79_999 }, /renda máxima/],
  ])("acusa %s diferente", (_name, over, message) => {
    expect(openingProblems(stats(over), args, expected).join("; ")).toMatch(message);
  });
});

describe("openCampaignCheckedV3", () => {
  it("simulação divergente: não envia nada", async () => {
    let sent = false;
    await expect(
      openCampaignCheckedV3(
        args,
        expected,
        safe,
        async () => stats({ root: 99n }),
        async () => {
          sent = true;
          return { result: stats(), hash: "h" };
        },
      ),
    ).rejects.toThrow(/Nada foi enviado/);
    expect(sent).toBe(false);
  });

  it("simulação certa: envia e devolve o hash", async () => {
    const out = await openCampaignCheckedV3(args, expected, safe, async () => stats(), async () => ({ result: stats(), hash: "h" }));
    expect(out.hash).toBe("h");
  });
});

describe("folhas de credenciais públicas na raiz", () => {
  const unsafe = { ...safe, publicLeaves: new Set<bigint>([2n, 4n, 9n]) };

  it("sem --demonstracao, recusa antes de simular e não envia nada", async () => {
    let touched = false;
    const mark = async () => {
      touched = true;
      return stats();
    };
    await expect(
      openCampaignCheckedV3(args, expected, unsafe, mark, async () => ({ result: await mark(), hash: "h" })),
    ).rejects.toThrow(/2 folhas de credenciais públicas.*--demonstracao.*Nada foi enviado/);
    expect(touched).toBe(false);
  });

  it("com --demonstracao, abre; sem folha pública, abre sem pedir nada", async () => {
    const send = async () => ({ result: stats(), hash: "h" });
    expect((await openCampaignCheckedV3(args, expected, { ...unsafe, demonstracao: true }, async () => stats(), send)).hash).toBe("h");
    expect(publicLeavesProblem(safe)).toBeUndefined();
    expect(publicLeavesIn([1n, 2n, 3n, 4n], unsafe.publicLeaves)).toEqual([2n, 4n]);
  });

  it("as folhas públicas são as do lote do site salvo e as das credenciais publicadas", () => {
    const dir = mkdtempSync(join(tmpdir(), "publicas-"));
    writeFileSync(join(dir, "credenciais.json"), JSON.stringify({ credentials: [{ leaf: "70" }, { leaf: "71" }] }));
    writeFileSync(join(dir, "saque-ja-feito.json"), JSON.stringify({ package: { nullifier_hash: "5" } }));
    const fam = (leaf: bigint, lote: StoredFamily["lote"]) => ({ leaf, lote }) as StoredFamily;
    const registry = [fam(1n, "lote1"), fam(2n, "lote2"), fam(3n, "site")];
    expect([...publicDemoLeaves(registry, dir)].sort()).toEqual([3n, 70n, 71n]);
    expect(publicDemoLeaves([], join(dir, "nao-existe")).size).toBe(0);
  });

  it("o arquivo publicado da campanha 4 traz as 100 folhas do site", () => {
    const published = JSON.parse(readFileSync(join(PUBLIC_CREDENTIALS_DIR, "credenciais-campanha-4.json"), "utf8"));
    const leaves = publicDemoLeaves([]);
    expect(leaves.size).toBe(100);
    for (const c of published.credentials) expect(leaves.has(BigInt(c.leaf))).toBe(true);
    // As 100 estão na raiz da campanha 4: abrir outra campanha sobre esse cadastro exige --demonstracao.
    const atOpening = published.leaves_at_opening.map(BigInt);
    expect(publicLeavesProblem({ leavesAtOpening: atOpening, publicLeaves: leaves, demonstracao: false })).toMatch(/100 folhas/);
  });

  it("existingCampaigns acha campanhas com buracos e para depois de `gap` números vazios", async () => {
    const ids = new Set([1, 2, 4, 9]);
    const asked: number[] = [];
    const found = await existingCampaigns(async (id) => {
      asked.push(id);
      return ids.has(id) ? id * 10 : undefined;
    }, 5);
    expect(found).toEqual([[1, 10], [2, 20], [4, 40], [9, 90]]);
    expect(Math.max(...asked)).toBe(14);
  });
});

describe("funding na v3: o teto de saques, não o cadastro inteiro", () => {
  it("claimsLeft usa max_claims quando existe e enrolled na v2", () => {
    expect(claimsLeft(stats({ claimed: 1 }))).toBe(2);
    const { max_claims: _, ...v2 } = stats({ claimed: 1 });
    expect(claimsLeft(v2)).toBe(4);
  });

  it("missingFunds cobre só o teto que falta", () => {
    expect(missingFunds(stats({ claimed: 1, balance: 100n }), 1_000n)).toBe(2n * 500n - 100n);
  });
});

describe("auditProblemsV3", () => {
  const leaves = [1n, 2n, 3n, 4n, 5n];
  it("tudo confere: lista vazia", () => {
    expect(auditProblemsV3(stats({ claimed: 2, paid: 1_000n }), 11n, leaves, 22n)).toEqual([]);
  });
  it("acusa raiz, critérios, teto e repetição", () => {
    const problems = auditProblemsV3(stats({ claimed: 4, paid: 2_000n, max_claims: 3 }), 10n, [1n, 1n, 3n, 4n, 5n], 21n).join("; ");
    expect(problems).toMatch(/raiz on-chain/);
    expect(problems).toMatch(/hash dos critérios/);
    expect(problems).toMatch(/mais saques \(4\) que o teto/);
    expect(problems).toMatch(/repete 1 folha/);
  });
  it("acusa teto acima do total na abertura", () => {
    expect(auditProblemsV3(stats({ max_claims: 6 }), 11n, leaves, 22n).join("; ")).toMatch(/teto \(6\) passa/);
  });
});

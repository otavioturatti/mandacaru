import { describe, expect, it } from "vitest";
import type { CampaignStatsV3 } from "../../scripts/lib/aid-types.ts";
import { auditProblemsV3 } from "../../scripts/lib/audit.ts";
import { claimsLeft, missingFunds } from "../../scripts/lib/funding.ts";
import { openCampaignCheckedV3, openingProblems, type OpenArgsV3 } from "../../scripts/lib/open-campaign-v3.ts";

const args: OpenArgsV3 = {
  campaign_id: 1,
  amount: 500n,
  claim_until: 2_000n,
  max_claims: 3,
  municipios: [4304606, 4314902],
  renda_max: 80_000,
};
const expected = { root: 11n, enrolled: 5, criteriaHash: 22n };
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
    const out = await openCampaignCheckedV3(args, expected, async () => stats(), async () => ({ result: stats(), hash: "h" }));
    expect(out.hash).toBe("h");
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

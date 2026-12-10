// O verify-root sem --campaign audita todas as campanhas que existem; com --campaign N,
// só a N. Aqui a rede é simulada: um cadastro de 6 folhas e três campanhas abertas com 4,
// 5 e 6 delas, com raiz, critérios e totais coerentes, e depois uma delas adulterada.
import { describe, expect, it } from "vitest";
import type { CampaignStatsV3 } from "../../scripts/lib/aid-types.ts";
import { criteriaHashOf } from "../../scripts/lib/registry.ts";
import { buildTree } from "../../scripts/lib/tree.ts";
import { ContractCallError } from "../../scripts/lib/shared/stellar.ts";
import {
  campaignsToAudit,
  runVerifyRoot,
  statsOrUndefined,
  verifyRoot,
  type AuditReader,
} from "../../scripts/lib/verify-root.ts";

const CANOAS = 4304606;
const PATOS = 2510808;
const LEAVES = [11n, 22n, 33n, 44n, 55n, 66n];

async function campaign(enrolled: number, claimed = 1): Promise<CampaignStatsV3> {
  const municipios = [CANOAS, PATOS];
  const renda_max = 50_000;
  return {
    enrolled,
    claimed,
    paid: 10n * BigInt(claimed),
    amount: 10n,
    balance: 100n,
    claim_until: 2_000_000_000n,
    root: (await buildTree(LEAVES.slice(0, enrolled))).root,
    open: true,
    max_claims: enrolled,
    municipios,
    renda_max,
    criteria_hash: await criteriaHashOf({ municipios, rendaMax: renda_max }),
  };
}

/** Rede simulada com as campanhas dadas (número -> stats); registra os números perguntados. */
async function reader(campaigns: Record<number, CampaignStatsV3>): Promise<AuditReader & { asked: number[] }> {
  const asked: number[] = [];
  const root = (await buildTree(LEAVES)).root;
  return {
    asked,
    leaves: async () => [...LEAVES],
    registryStats: async () => ({ enrolled: LEAVES.length, root }),
    stats: async (id) => {
      asked.push(id);
      return campaigns[id];
    },
    ledgerTime: async () => 1_000_000_000n,
  };
}

describe("verify-root: quais campanhas audita", () => {
  it("sem --campaign, audita todas as que existem (1 a 3) e para na 4, que não existe", async () => {
    const r = await reader({ 1: await campaign(4), 2: await campaign(5), 3: await campaign(6) });
    const report = await verifyRoot(r, undefined, () => {});
    expect(report.campaigns.map((c) => c.id)).toEqual([1, 2, 3]);
    expect(report.ok).toBe(true);
    expect(r.asked).toEqual([1, 2, 3, 4]);
  });

  it("com --campaign N, audita só a N", async () => {
    const r = await reader({ 1: await campaign(4), 2: await campaign(5), 3: await campaign(6) });
    const report = await verifyRoot(r, 2, () => {});
    expect(report.campaigns.map((c) => c.id)).toEqual([2]);
    expect(r.asked).toEqual([2]);
  });

  it("com --campaign de uma campanha que não existe, erro claro", async () => {
    const r = await reader({ 1: await campaign(4) });
    await expect(verifyRoot(r, 7, () => {})).rejects.toThrow("a campanha 7 não existe neste aid");
  });

  it("sem nenhuma campanha, erro em vez de um ✓ vazio", async () => {
    await expect(campaignsToAudit(undefined, async () => undefined)).rejects.toThrow("nenhuma campanha");
  });

  it("sem --campaign, acusa o problema de uma campanha que não é a 1", async () => {
    const bad = { ...(await campaign(6)), root: 1n };
    const r = await reader({ 1: await campaign(4), 2: await campaign(5), 3: bad });
    const report = await verifyRoot(r, undefined, () => {});
    expect(report.ok).toBe(false);
    expect(report.campaigns.find((c) => c.id === 1)?.problems).toEqual([]);
    expect(report.campaigns.find((c) => c.id === 3)?.problems).toEqual([expect.stringContaining("raiz")]);
  });

  it("acusa cadastro cuja raiz atual não é a das folhas publicadas", async () => {
    const r = await reader({ 1: await campaign(4) });
    const report = await verifyRoot({ ...r, registryStats: async () => ({ enrolled: 6, root: 5n }) }, undefined, () => {});
    expect(report.ok).toBe(false);
    expect(report.registryProblems).toEqual([expect.stringContaining("raiz atual do cadastro")]);
  });
});

describe("verify-root: a leitura do stats e o código de saída", () => {
  it("CampaignNotFound vira campanha inexistente; qualquer outro erro sobe", async () => {
    const c1 = await campaign(4);
    const stats = statsOrUndefined(async (id) => {
      if (id === 1) return c1;
      if (id === 2) throw new ContractCallError("stats", 1, "CampaignNotFound");
      throw new Error("RPC fora do ar");
    });
    expect(await stats(1)).toBe(c1);
    expect(await stats(2)).toBeUndefined();
    await expect(stats(3)).rejects.toThrow("RPC fora do ar");
    const other = statsOrUndefined(async () => {
      throw new ContractCallError("stats", 8, "InvalidProof");
    });
    await expect(other(1)).rejects.toThrow("InvalidProof");
  });

  it("sem --campaign, com o contrato respondendo CampaignNotFound, para na primeira campanha que não existe", async () => {
    const all: Record<number, CampaignStatsV3> = { 1: await campaign(4), 2: await campaign(5), 3: await campaign(6) };
    const asked: number[] = [];
    const r = await reader({});
    const contract = statsOrUndefined(async (id) => {
      asked.push(id);
      const s = all[id];
      if (s === undefined) throw new ContractCallError("stats", 1, "CampaignNotFound");
      return s;
    });
    const report = await verifyRoot({ ...r, stats: contract }, undefined, () => {});
    expect(report.campaigns.map((c) => c.id)).toEqual([1, 2, 3]);
    expect(asked).toEqual([1, 2, 3, 4]);
    expect(report.ok).toBe(true);
  });

  it("código de saída 0 com tudo certo, e o ✓ cita as campanhas auditadas", async () => {
    const r = await reader({ 1: await campaign(4), 2: await campaign(5) });
    const out: string[] = [];
    const errors: string[] = [];
    expect(await runVerifyRoot(r, undefined, (l) => out.push(l), (l) => errors.push(l))).toBe(0);
    expect(errors).toEqual([]);
    expect(out.at(-1)).toContain("✓ Campanhas 1, 2");
  });

  it("código de saída 1 quando uma campanha não bate, com o problema em logError", async () => {
    const bad = { ...(await campaign(5)), criteria_hash: 9n };
    const r = await reader({ 1: await campaign(4), 2: bad });
    const errors: string[] = [];
    expect(await runVerifyRoot(r, undefined, () => {}, (l) => errors.push(l))).toBe(1);
    expect(errors).toEqual([expect.stringMatching(/^✗ campanha 2: .*critérios/)]);
  });

  it("código de saída 1 quando a raiz do cadastro não bate, ou quando a campanha pedida não existe", async () => {
    const r = await reader({ 1: await campaign(4) });
    const errors: string[] = [];
    const bad = { ...r, registryStats: async () => ({ enrolled: 6, root: 5n }) };
    expect(await runVerifyRoot(bad, undefined, () => {}, (l) => errors.push(l))).toBe(1);
    expect(errors).toEqual([expect.stringContaining("✗ cadastro:")]);
    expect(await runVerifyRoot(r, 7, () => {}, () => {})).toBe(1);
  });
});

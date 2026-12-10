// Os dados da demonstração v3 (scripts/lib/demo-v3.ts) mostram o que o roteiro promete:
// famílias que se encaixam em uma campanha, em duas e em nenhuma; a mesma família nas
// campanhas 1 e 3; uma família do segundo lote só na 3; e o site com famílias de fora.
import { describe, expect, it } from "vitest";
import {
  ATTACK_FAMILIES,
  attackFamilyFor,
  CAMPAIGNS,
  campaignDef,
  eligibleCount,
  familyAttributes,
  isAttackFamily,
  LOTE_ATTRIBUTES,
  MUNICIPIOS,
} from "../../scripts/lib/demo-v3.ts";
import { assertMunicipio, assertRenda, fitsCriteria, MAX_MUNICIPIOS } from "../../scripts/lib/shared/registry.ts";

const all = [...LOTE_ATTRIBUTES.lote1, ...LOTE_ATTRIBUTES.lote2, ...LOTE_ATTRIBUTES.site];
const fits = (id: number) => (a: (typeof all)[number]) => fitsCriteria(a, campaignDef(id));

describe("dados da demonstração v3", () => {
  it("códigos IBGE de 7 dígitos, distintos, e rendas válidas", () => {
    const codes = Object.values(MUNICIPIOS).map((m) => m.code);
    expect(new Set(codes).size).toBe(codes.length);
    for (const c of codes) expect(() => assertMunicipio(c)).not.toThrow();
    for (const a of all) expect(() => assertRenda("renda", a.renda)).not.toThrow();
    for (const c of CAMPAIGNS) expect(() => assertRenda("rendaMax", c.rendaMax)).not.toThrow();
  });

  it("cada campanha tem de 1 a 8 municípios distintos, conhecidos, e famílias elegíveis", () => {
    const known = new Set(Object.values(MUNICIPIOS).map((m) => m.code));
    for (const c of CAMPAIGNS) {
      expect(c.municipios.length).toBeGreaterThan(0);
      expect(c.municipios.length).toBeLessThanOrEqual(MAX_MUNICIPIOS);
      expect(new Set(c.municipios).size).toBe(c.municipios.length);
      for (const m of c.municipios) expect(known.has(m)).toBe(true);
    }
    const lote1 = LOTE_ATTRIBUTES.lote1;
    const lote12 = [...lote1, ...LOTE_ATTRIBUTES.lote2];
    expect(eligibleCount(lote1, campaignDef(1))).toBeGreaterThan(0);
    expect(eligibleCount(lote1, campaignDef(2))).toBeGreaterThan(0);
    expect(eligibleCount(lote12, campaignDef(3))).toBeGreaterThan(eligibleCount(lote1, campaignDef(3)));
  });

  it("no lote 1 há família que não se encaixa em campanha nenhuma, por município e por renda", () => {
    const none = LOTE_ATTRIBUTES.lote1.filter((a) => CAMPAIGNS.every((c) => !fitsCriteria(a, c)));
    expect(none.some((a) => CAMPAIGNS.every((c) => !c.municipios.includes(a.municipio)))).toBe(true);
    expect(none.some((a) => CAMPAIGNS.some((c) => c.municipios.includes(a.municipio)))).toBe(true);
  });

  it("há família do lote 1 que se encaixa na 1 e na 3, e família do lote 2 que se encaixa só na 3", () => {
    expect(LOTE_ATTRIBUTES.lote1.some((a) => fits(1)(a) && fits(3)(a))).toBe(true);
    expect(LOTE_ATTRIBUTES.lote2.some((a) => fits(3)(a) && !fits(1)(a))).toBe(true);
    expect(LOTE_ATTRIBUTES.lote2.some((a) => fits(1)(a))).toBe(true);
  });

  it("site: 100 famílias, a maioria elegível na campanha 4, e algumas de fora por município e por renda", () => {
    const site = LOTE_ATTRIBUTES.site;
    expect(site).toHaveLength(100);
    const ok = eligibleCount(site, campaignDef(4));
    expect(ok).toBeGreaterThanOrEqual(50);
    expect(ok).toBeLessThan(100);
    const c4 = campaignDef(4);
    expect(site.some((a) => !c4.municipios.includes(a.municipio))).toBe(true);
    expect(site.some((a) => c4.municipios.includes(a.municipio) && a.renda > c4.rendaMax)).toBe(true);
  });
});

describe("famílias reservadas para as fraudes (nunca sacam)", () => {
  it("familyAttributes segue a ordem do cadastro: lote 1, lote 2, site", () => {
    expect(familyAttributes(1)).toEqual({ ...LOTE_ATTRIBUTES.lote1[0], lote: "lote1" });
    expect(familyAttributes(37)).toEqual({ ...LOTE_ATTRIBUTES.lote2[4], lote: "lote2" });
    expect(familyAttributes(43)).toEqual({ ...LOTE_ATTRIBUTES.site[0], lote: "site" });
    expect(() => familyAttributes(143)).toThrow(/não há família 143/);
  });

  it("a 3 serve às campanhas 1 e 3 (cadastrada antes das duas) e a 15 à 2", () => {
    expect(ATTACK_FAMILIES).toEqual([3, 15]);
    expect([1, 2, 3].map(attackFamilyFor)).toEqual([3, 15, 3]);
    for (const id of [1, 2, 3]) {
      const n = attackFamilyFor(id);
      expect(isAttackFamily(n)).toBe(true);
      expect(fitsCriteria(familyAttributes(n), campaignDef(id))).toBe(true);
    }
    // Nenhuma reservada é do site (as credenciais dele são públicas) nem se encaixa na campanha 4.
    expect(() => attackFamilyFor(4)).toThrow(/nenhuma família reservada/);
    expect(ATTACK_FAMILIES.every((n) => familyAttributes(n).lote === "lote1")).toBe(true);
  });

  it("tirando as reservadas, as campanhas 1 a 3 ainda têm famílias elegíveis para sacar", () => {
    const upTo = (id: number) => {
      const lotes = ["lote1", "lote2", "site"].slice(0, ["lote1", "lote2", "site"].indexOf(campaignDef(id).after) + 1);
      return all.map((a, i) => ({ a, n: i + 1 })).filter(({ a, n }) => lotes.includes(familyAttributes(n).lote) && fits(id)(a));
    };
    for (const id of [1, 2, 3]) {
      const free = upTo(id).filter(({ n }) => !isAttackFamily(n));
      expect(free.length).toBeGreaterThanOrEqual(upTo(id).length - 1);
      expect(free.length).toBeGreaterThan(0);
    }
  });
});

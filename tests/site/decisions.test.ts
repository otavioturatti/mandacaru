// Decisões do site separadas do DOM e da rede (web/src/lib/decisions.ts): a explicação de
// cada fraude segue o erro que o contrato devolveu; a prova de controle gasta é descartada;
// o sorteio não dá as credenciais por esgotadas quando a selecionada é a última livre; e o
// pacote do saque já feito sem hash não derruba o site.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SPENT_PACKAGE_FILE } from "../../web/src/config.ts";
import { hasKey, setLang, t } from "../../web/src/i18n.ts";
import { controlIsStale, EXPECTED_CODE, parseSpentPackage, pickFreeCredential, whyKind, type AttackId } from "../../web/src/lib/decisions.ts";

const ATTACKS: AttackId[] = ["replay", "swap", "forged", "cross"];

describe("explicação de cada fraude: a do erro que o contrato devolveu", () => {
  it("com o erro esperado (#7 no replay, #8 nas outras), a explicação fixa da fraude", () => {
    expect(EXPECTED_CODE).toEqual({ replay: 7, swap: 8, forged: 8, cross: 8 });
    for (const id of ATTACKS) expect(whyKind(id, EXPECTED_CODE[id])).toBe("expected");
  });

  it("um #7 numa fraude que esperava #8 quer dizer que a credencial da prova de controle sacou", () => {
    for (const id of ["swap", "forged", "cross"] as const) expect(whyKind(id, 7)).toBe("controlSpent");
  });

  it("prazo, campanha fechada, teto e saldo têm explicação própria, em qualquer fraude", () => {
    for (const id of ATTACKS) {
      expect(whyKind(id, 15)).toBe("windowOver");
      expect(whyKind(id, 2)).toBe("closed");
      expect(whyKind(id, 16)).toBe("allClaimed");
      expect(whyKind(id, 17)).toBe("funds");
    }
  });

  it("qualquer outro código cai na explicação genérica; o #8 no replay também", () => {
    expect(whyKind("replay", 8)).toBe("other");
    expect(whyKind("swap", 5)).toBe("other");
    expect(whyKind("cross", 99)).toBe("other");
  });

  it("cada explicação existe nas duas línguas, sem marcador sobrando e sem a explicação fixa de InvalidProof", () => {
    for (const l of ["pt", "en"] as const) {
      setLang(l);
      for (const kind of ["controlSpent", "closed", "windowOver", "allClaimed", "funds", "other"]) {
        const key = `attacks.why.${kind}`;
        expect(hasKey(key), key).toBe(true);
        if (!hasKey(key)) continue;
        const text = t(key, { target: 4, name: "AlreadyClaimed", code: 7, campaign: 4, other: 1 });
        expect(text).not.toMatch(/\{\w+\}/);
        if (kind !== "other") expect(text).not.toContain("InvalidProof");
      }
    }
    setLang("pt");
  });
});

describe("prova de controle: descartada quando a credencial dela sacou", () => {
  const ok = { accepted: true, code: 0 };
  it("controle aceito e fraude recusada com #8: a prova de controle continua valendo", () => {
    expect(controlIsStale("swap", { control: ok, attack: { accepted: false, code: 8 } })).toBe(false);
  });
  it("fraude recusada com #7 (nullifier gasto antes da prova): descarta", () => {
    expect(controlIsStale("forged", { control: ok, attack: { accepted: false, code: 7 } })).toBe(true);
  });
  it("controle recusado (qualquer erro): descarta", () => {
    expect(controlIsStale("cross", { control: { accepted: false, code: 7 }, attack: { accepted: false, code: 7 } })).toBe(true);
    expect(controlIsStale("swap", { control: { accepted: false, code: 15 }, attack: { accepted: false, code: 15 } })).toBe(true);
  });
  it("o replay não usa prova de controle", () => {
    expect(controlIsStale("replay", { attack: { accepted: false, code: 7 } })).toBe(false);
  });
});

describe("sorteio de credencial livre", () => {
  const keep = (ns: number[]) => ns;
  const freeSet = (free: number[]) => async (n: number) => free.includes(n);

  it("acha outra credencial livre que não é a selecionada", async () => {
    expect(await pickFreeCredential({ candidates: [1, 2, 3], selected: 1, isFree: freeSet([1, 3]), shuffle: keep })).toEqual({ kind: "other", number: 3 });
  });

  it("com a selecionada como a última livre, ela continua sacável (não declara esgotamento)", async () => {
    const asked: number[] = [];
    const isFree = async (n: number) => {
      asked.push(n);
      return n === 2;
    };
    expect(await pickFreeCredential({ candidates: [1, 2, 3], selected: 2, isFree, shuffle: keep })).toEqual({ kind: "onlySelected", number: 2 });
    // Primeiro as outras; a selecionada só é conferida no fim.
    expect(asked).toEqual([1, 3, 2]);
  });

  it("todas sacadas, inclusive a selecionada: esgotadas", async () => {
    expect(await pickFreeCredential({ candidates: [1, 2, 3], selected: 2, isFree: freeSet([]), shuffle: keep })).toEqual({ kind: "exhausted" });
  });

  it("selecionada que não se encaixa (fora dos candidatos) não é conferida nem devolvida", async () => {
    const asked: number[] = [];
    const isFree = async (n: number) => {
      asked.push(n);
      return true;
    };
    expect(await pickFreeCredential({ candidates: [], selected: 9, isFree, shuffle: keep })).toEqual({ kind: "exhausted" });
    expect(asked).toEqual([]);
  });

  it("sem selecionada (0), sorteia entre todas", async () => {
    expect(await pickFreeCredential({ candidates: [4, 5], selected: 0, isFree: freeSet([5]), shuffle: keep })).toEqual({ kind: "other", number: 5 });
  });
});

describe("pacote do saque já feito publicado com o site", () => {
  it("o arquivo publicado tem pacote e hash", () => {
    const json = JSON.parse(readFileSync(join("web", "public", "demo", SPENT_PACKAGE_FILE), "utf8")) as unknown;
    const spent = parseSpentPackage(json);
    expect(spent?.pkg).toBeDefined();
    expect(spent?.hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("sem hash, o replay continua (só sem o link); sem pacote ou malformado, não há replay", () => {
    const json = JSON.parse(readFileSync(join("web", "public", "demo", SPENT_PACKAGE_FILE), "utf8")) as { hash?: string };
    delete json.hash;
    const spent = parseSpentPackage(json);
    expect(spent?.pkg).toBeDefined();
    expect(spent?.hash).toBeUndefined();
    expect(parseSpentPackage({ hash: "ab" })).toBeUndefined();
    expect(parseSpentPackage(undefined)).toBeUndefined();
    expect(parseSpentPackage("texto")).toBeUndefined();
  });

  it("o site:credentials:v3 recusa --spent sem --hash, antes de ler a rede", () => {
    const r = spawnSync("npx", ["tsx", "scripts/site/export-credentials-v3.ts", "--spent", "pacote-inexistente.json"], { encoding: "utf8" });
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain("--spent exige --hash");
  }, 120_000);
});

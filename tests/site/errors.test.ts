// Os erros que o site mostra: cada CodedError lançado no código do site e nas funções
// compartilhadas tem texto nos dois idiomas, e uma falha de rede (friendbot ou RPC) vira
// um texto claro que oferece o modo de reserva, em vez da mensagem crua em português.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CodedError } from "../../scripts/lib/shared/coded-error.ts";
import { hasKey, setLang, t, type Key } from "../../web/src/i18n.ts";
import { classifyError } from "../../web/src/lib/errors.ts";

/** Os códigos de todo `new CodedError("código"` em web/src e scripts/lib/shared. */
function thrownCodes(): string[] {
  const files = ["web/src", "web/src/lib", "scripts/lib/shared"].flatMap((dir) =>
    readdirSync(dir)
      .filter((f) => f.endsWith(".ts"))
      .map((f) => join(dir, f)),
  );
  const codes = files.flatMap((f) => [...readFileSync(f, "utf8").matchAll(/new CodedError\(\s*"(\w+)"/g)].map((m) => m[1]));
  return [...new Set(codes)].sort();
}

describe("erros do site", () => {
  it("todo código lançado tem texto em português e em inglês, diferentes entre si", () => {
    const codes = thrownCodes();
    expect(codes).toEqual(expect.arrayContaining(["friendbot", "relayerMissing", "rpc", "campaignMissing", "notEnrolled"]));
    for (const code of codes) {
      const key = `error.${code}`;
      expect(hasKey(key), key).toBe(true);
      setLang("pt");
      const pt = t(key as Key);
      setLang("en");
      const en = t(key as Key);
      expect(en, key).not.toBe(pt);
    }
    setLang("pt");
  });

  it("o CodedError guarda a mensagem em português (scripts e testes) e o código com os parâmetros (site)", () => {
    const e = new CodedError("campaignMissing", "a campanha 9 não existe", { campaign: 9 });
    expect(e.message).toBe("a campanha 9 não existe");
    expect(classifyError(e)).toEqual({ code: "campaignMissing", params: { campaign: 9 } });
    setLang("en");
    expect(t("error.campaignMissing", { campaign: 9 })).toBe("Campaign 9 does not exist in this contract.");
    setLang("pt");
  });

  it("falha do friendbot: texto claro nos dois idiomas, com o detalhe e a oferta do modo de reserva", () => {
    const c = classifyError(new CodedError("friendbot", "friendbot: HTTP 503", { detail: "friendbot: HTTP 503" }))!;
    setLang("pt");
    const pt = t(`error.${c.code}` as Key, c.params);
    expect(pt).toContain("friendbot: HTTP 503");
    expect(pt).toContain("Demonstrar sem gastar credencial");
    expect(pt).toContain(t("reserve.toggle"));
    setLang("en");
    const en = t(`error.${c.code}` as Key, c.params);
    expect(en).toContain("friendbot: HTTP 503");
    expect(en).toContain(t("reserve.toggle"));
    expect(en).not.toMatch(/não|conta|navegador/);
    setLang("pt");
  });

  it.each([
    "Failed to fetch",
    "TypeError: fetch failed",
    "NetworkError when attempting to fetch resource.",
    "Load failed",
    "Network Error",
    "timeout of 30000ms exceeded",
    "Request failed with status code 503",
    "Request failed with status code 429",
    "getLatestLedger: HTTP 502",
    "connect ECONNREFUSED 1.2.3.4:443",
  ])("falha de rede vira rpc: %s", (message) => {
    expect(classifyError(new Error(message))).toEqual({ code: "rpc", params: { detail: message } });
  });

  it("erro sem código e que não é de rede não é reclassificado", () => {
    expect(classifyError(new Error("Request failed with status code 404"))).toBeUndefined();
    expect(classifyError(new Error("algo inesperado"))).toBeUndefined();
    expect(classifyError(undefined)).toBeUndefined();
  });

  it("nenhum texto de erro usa travessão", () => {
    for (const lang of ["pt", "en"] as const) {
      setLang(lang);
      for (const code of thrownCodes()) expect(t(`error.${code}` as Key)).not.toMatch(/[\u2013\u2014]/);
    }
    setLang("pt");
  });
});

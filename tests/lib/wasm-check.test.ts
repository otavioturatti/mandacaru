import { describe, expect, it } from "vitest";
import { wasmVerdict } from "../../scripts/lib/wasm-check.ts";

const row = (name: string, local: string, recorded = local, onchain = local) => ({ name, local, recorded, onchain });

describe("wasmVerdict (WASM compilado x registrado x o que a testnet executa)", () => {
  it("passa quando os três hashes batem em todos os contratos", () => {
    expect(wasmVerdict([row("aid", "aa"), row("token", "bb")])).toEqual({ ok: true, problems: [] });
  });

  it("falha se a testnet executa outro código (upgrade ou JSON editado)", () => {
    const v = wasmVerdict([row("verifier", "aa", "aa", "ff")]);
    expect(v.ok).toBe(false);
    expect(v.problems.join("\n")).toMatch(/verifier.*on-chain/);
  });

  it("falha se o compilado difere do registrado no caatinga.artifacts.json", () => {
    const v = wasmVerdict([row("aid", "aa", "bb", "aa")]);
    expect(v.ok).toBe(false);
    expect(v.problems.join("\n")).toMatch(/aid.*artifacts/);
  });

  it("falha quando não há contrato nenhum para conferir", () => {
    expect(wasmVerdict([]).ok).toBe(false);
  });
});

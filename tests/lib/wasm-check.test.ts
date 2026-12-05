import { Address, xdr } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { addressesInInstance, linkVerdict, wasmVerdict } from "../../scripts/lib/wasm-check.ts";

const row = (name: string, local: string, recorded = local, onchain = local) => ({ name, local, recorded, onchain });
const all = () => [row("token", "aa"), row("verifier", "bb"), row("aid", "cc")];

describe("wasmVerdict (WASM compilado x registrado x o que a testnet executa)", () => {
  it("passa quando os três hashes batem nos três contratos", () => {
    expect(wasmVerdict(all())).toEqual({ ok: true, problems: [] });
  });

  it("falha se a testnet executa outro código (upgrade ou JSON editado)", () => {
    const v = wasmVerdict([row("token", "aa"), row("verifier", "bb", "bb", "ff"), row("aid", "cc")]);
    expect(v.ok).toBe(false);
    expect(v.problems.join("\n")).toMatch(/verifier.*on-chain/);
  });

  it("falha se o compilado difere do registrado no caatinga.artifacts.json", () => {
    const v = wasmVerdict([row("token", "aa"), row("verifier", "bb"), row("aid", "cc", "dd", "cc")]);
    expect(v.ok).toBe(false);
    expect(v.problems.join("\n")).toMatch(/aid.*artifacts/);
  });

  it("falha se falta um dos três contratos (token, verifier e aid)", () => {
    const v = wasmVerdict([row("token", "aa"), row("aid", "cc")]);
    expect(v.ok).toBe(false);
    expect(v.problems.join("\n")).toMatch(/verifier/);
  });

  it("falha quando não há contrato nenhum para conferir", () => {
    expect(wasmVerdict([]).ok).toBe(false);
  });
});

const VERIFIER = "CBGZS5JAICM5FO3F5K3YZYVX5LIRDEKNXSW2XYW3RQTZ5IKGURG5FHPX";
const TOKEN = "CAN5WIAWCNRDEWHGIYPDM7TU66NA4XFPE3EL5J3PEYS5TNOFAPRWGLLC";
const ADMIN = "GCN72WLVYZL3MOJXG3JV7DIVHR7MZVVX5KB5V2EESXSQN5UH4NHHQYG3";
const key = (...parts: xdr.ScVal[]) => xdr.ScVal.scvVec(parts);
const sym = (s: string) => xdr.ScVal.scvSymbol(s);
const entry = (k: xdr.ScVal, v: xdr.ScVal) => new xdr.ScMapEntry({ key: k, val: v });

describe("addressesInInstance (endereços gravados na instância do aid)", () => {
  it("lê as chaves de uma variante só (DataKey::Verifier, ::Token, ::Admin) e ignora as outras", () => {
    const storage = [
      entry(key(sym("Admin")), new Address(ADMIN).toScVal()),
      entry(key(sym("Verifier")), new Address(VERIFIER).toScVal()),
      entry(key(sym("Token")), new Address(TOKEN).toScVal()),
      entry(key(sym("Commitments"), xdr.ScVal.scvU32(1)), xdr.ScVal.scvVec([])),
    ];
    expect(addressesInInstance(storage)).toEqual({ Admin: ADMIN, Verifier: VERIFIER, Token: TOKEN });
  });
});

describe("linkVerdict (o aid implantado chama o verifier e o token registrados?)", () => {
  it("passa quando os endereços gravados no aid são os registrados", () => {
    const v = linkVerdict([
      { key: "Verifier", expected: VERIFIER, onchain: VERIFIER },
      { key: "Token", expected: TOKEN, onchain: TOKEN },
    ]);
    expect(v).toEqual({ ok: true, problems: [] });
  });

  it("falha se o aid aponta para outro verifier (um que aceitasse qualquer prova, por exemplo)", () => {
    const v = linkVerdict([
      { key: "Verifier", expected: VERIFIER, onchain: TOKEN },
      { key: "Token", expected: TOKEN, onchain: TOKEN },
    ]);
    expect(v.ok).toBe(false);
    expect(v.problems.join("\n")).toMatch(/Verifier/);
  });

  it("falha se a ligação não existe na instância", () => {
    const v = linkVerdict([{ key: "Token", expected: TOKEN, onchain: undefined }]);
    expect(v.ok).toBe(false);
  });

  it("falha quando não há ligação nenhuma para conferir", () => {
    expect(linkVerdict([]).ok).toBe(false);
  });
});

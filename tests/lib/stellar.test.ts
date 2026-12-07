import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AID_ERRORS, contractErrorFrom, ledgerTimeFrom } from "../../scripts/lib/stellar.ts";
import { flag, intFlag } from "../../scripts/lib/args.ts";

describe("stellar", () => {
  it("AID_ERRORS é o mesmo enum AidError do contrato", () => {
    const src = readFileSync("contracts/aid/src/lib.rs", "utf8");
    const body = src.slice(src.indexOf("pub enum AidError"), src.indexOf("}", src.indexOf("pub enum AidError")));
    const fromRust = Object.fromEntries([...body.matchAll(/(\w+) = (\d+),/g)].map((m) => [Number(m[2]), m[1]]));
    expect(AID_ERRORS).toEqual(fromRust);
  });

  it("contractErrorFrom lê o código do erro na mensagem da simulação", () => {
    expect(contractErrorFrom("HostError: Error(Contract, #8)\n...")).toEqual({ code: 8, name: "InvalidProof" });
    expect(contractErrorFrom("Error(Contract, #42)")).toEqual({ code: 42, name: "erro #42" });
    expect(contractErrorFrom("Error(Budget, ExceededLimit)")).toBeUndefined();
  });
});

describe("ledgerTimeFrom (horário do ledger, o relógio que o contrato usa no prazo)", () => {
  it("lê o closeTime do getLatestLedger cru, em segundos", () => {
    const body = { jsonrpc: "2.0", id: 1, result: { sequence: 6125790, closeTime: "1796652599", protocolVersion: 30 } };
    expect(ledgerTimeFrom(body)).toBe(1_796_652_599n);
  });

  it("recusa resposta sem closeTime ou com erro da RPC", () => {
    expect(() => ledgerTimeFrom({ jsonrpc: "2.0", id: 1, result: { sequence: 1 } })).toThrow(/closeTime/);
    expect(() => ledgerTimeFrom({ jsonrpc: "2.0", id: 1, error: { code: -32601, message: "x" } })).toThrow(/closeTime/);
    expect(() => ledgerTimeFrom({ result: { closeTime: "12a" } })).toThrow(/closeTime/);
  });
});

describe("args", () => {
  it("lê --nome valor e números inteiros", () => {
    const argv = ["node", "x", "--family", "7", "--campaign", "2", "pacote.json"];
    expect(flag("family", argv)).toBe("7");
    expect(flag("recipient", argv)).toBeUndefined();
    expect(intFlag("campaign", 1, argv)).toBe(2);
    expect(intFlag("outra", 1, argv)).toBe(1);
    expect(() => intFlag("family", 1, ["node", "x", "--family", "sete"])).toThrow();
  });
});

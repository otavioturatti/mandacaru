import { describe, expect, it } from "vitest";
import { Address, xdr } from "@stellar/stellar-sdk";
import { ledgerKeysToExtend } from "../../scripts/lib/ttl.ts";

const deployed = {
  token: {
    contractId: "CAN5WIAWCNRDEWHGIYPDM7TU66NA4XFPE3EL5J3PEYS5TNOFAPRWGLLC",
    wasmHash: "00d3a917dce5a45fbffcea32d581c705823faeca1d74af337da10754853e87d9",
  },
  verifier: {
    contractId: "CBGZS5JAICM5FO3F5K3YZYVX5LIRDEKNXSW2XYW3RQTZ5IKGURG5FHPX",
    wasmHash: "98d624e5e19828b5a734b5786c8072e6179576ce698c46bb47716e3d066a5429",
  },
  aid: {
    contractId: "CCJXDVSJ3IV2H5JAFEIB3QEPV3NWIDWBP2R5R7FEWXMTOUHKAR7LI4PL",
    wasmHash: "24ff26fd6804a9e150e32dd1b51933698cbb3465b8c375247ce31ae5f3142d28",
  },
};

const dataKeys = (keys: xdr.LedgerKey[]) =>
  keys
    .filter((k) => k.switch() === xdr.LedgerEntryType.contractData())
    .map((k) => ({
      contract: Address.fromScAddress(k.contractData().contract()).toString(),
      key: k.contractData().key(),
      persistent: k.contractData().durability() === xdr.ContractDataDurability.persistent(),
    }));

const enumKey = (v: xdr.ScVal) =>
  v.switch() === xdr.ScValType.scvVec()
    ? v.vec()!.map((x) => (x.switch() === xdr.ScValType.scvSymbol() ? x.sym().toString() : x))
    : [];

describe("chaves cujo TTL o órgão estende (ledgerKeysToExtend)", () => {
  // Cadastro único com 300 famílias (duas páginas de 256) e duas campanhas.
  const keys = ledgerKeysToExtend(deployed, { campaigns: [1, 2], enrolled: 300 });

  it("inclui o código WASM dos três contratos, pelo hash implantado", () => {
    const codes = keys
      .filter((k) => k.switch() === xdr.LedgerEntryType.contractCode())
      .map((k) => k.contractCode().hash().toString("hex"))
      .sort();
    expect(codes).toEqual(Object.values(deployed).map((c) => c.wasmHash).sort());
  });

  it("inclui a instância dos três contratos", () => {
    const instances = dataKeys(keys)
      .filter((k) => k.key.switch() === xdr.ScValType.scvLedgerKeyContractInstance() && k.persistent)
      .map((k) => k.contract)
      .sort();
    expect(instances).toEqual(Object.values(deployed).map((c) => c.contractId).sort());
  });

  it("inclui a árvore Tree, cada página Page(p) do cadastro único e cada Campaign(n) do aid", () => {
    const aidKeys = dataKeys(keys)
      .filter((k) => k.contract === deployed.aid.contractId && k.persistent)
      .map((k) => enumKey(k.key))
      .filter((k) => k.length >= 1)
      .map(([tag, ...args]) => `${tag}(${args.map((a) => (a as xdr.ScVal).u32()).join(", ")})`)
      .sort();
    expect(aidKeys).toEqual(["Campaign(1)", "Campaign(2)", "Page(0)", "Page(1)", "Tree()"]);
  });

  it("cadastro vazio: nenhuma página", () => {
    const empty = ledgerKeysToExtend(deployed, { campaigns: [], enrolled: 0 });
    const tags = dataKeys(empty)
      .filter((k) => k.contract === deployed.aid.contractId && k.persistent)
      .map((k) => enumKey(k.key)[0]);
    expect(tags.filter((t) => t === "Page")).toEqual([]);
  });

  it("inclui o saldo do aid no token (as doações de todas as campanhas)", () => {
    const balances = dataKeys(keys)
      .filter((k) => k.contract === deployed.token.contractId && k.persistent)
      .map((k) => enumKey(k.key))
      .filter(([tag]) => tag === "Balance")
      .map(([, who]) => Address.fromScVal(who as xdr.ScVal).toString());
    expect(balances).toEqual([deployed.aid.contractId]);
  });
});

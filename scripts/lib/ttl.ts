import { Address, Contract, nativeToScVal, xdr } from "@stellar/stellar-sdk";

export type Deployed = Record<"token" | "verifier" | "aid", { contractId: string; wasmHash: string }>;

const persistent = (contractId: string, key: xdr.ScVal) =>
  xdr.LedgerKey.contractData(
    new xdr.LedgerKeyContractData({
      contract: new Address(contractId).toScAddress(),
      key,
      durability: xdr.ContractDataDurability.persistent(),
    }),
  );

/** Variante de enum `#[contracttype]` com um campo: o SDK a grava como vec [símbolo, valor]. */
const variant = (tag: string, value: xdr.ScVal) => xdr.ScVal.scvVec([xdr.ScVal.scvSymbol(tag), value]);

/**
 * Entradas do ledger que mantêm o Mandacaru de pé na testnet: código e instância dos três
 * contratos (o verifier não estende o próprio TTL em nenhuma chamada), a lista e a campanha
 * de cada id, e o saldo do pool no token. Os registros Spent já ganham 120 dias a cada saque.
 */
export function ledgerKeysToExtend(deployed: Deployed, campaigns: number[]): xdr.LedgerKey[] {
  const keys: xdr.LedgerKey[] = [];
  for (const { contractId, wasmHash } of Object.values(deployed)) {
    keys.push(new Contract(contractId).getFootprint());
    keys.push(xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({ hash: Buffer.from(wasmHash, "hex") })));
  }
  for (const id of campaigns) {
    const n = nativeToScVal(id, { type: "u32" });
    keys.push(persistent(deployed.aid.contractId, variant("Campaign", n)));
    keys.push(persistent(deployed.aid.contractId, variant("Commitments", n)));
  }
  keys.push(
    persistent(deployed.token.contractId, variant("Balance", new Address(deployed.aid.contractId).toScVal())),
  );
  return keys;
}

/** Rótulo legível de uma chave, para o relatório. */
export function labelOf(key: xdr.LedgerKey, deployed: Deployed): string {
  const nameOf = (id: string) => Object.entries(deployed).find(([, c]) => c.contractId === id)?.[0] ?? id;
  if (key.switch() === xdr.LedgerEntryType.contractCode()) {
    const hash = key.contractCode().hash().toString("hex");
    return `código ${Object.entries(deployed).find(([, c]) => c.wasmHash === hash)?.[0] ?? hash}`;
  }
  const data = key.contractData();
  const owner = nameOf(Address.fromScAddress(data.contract()).toString());
  const k = data.key();
  if (k.switch() === xdr.ScValType.scvLedgerKeyContractInstance()) return `instância ${owner}`;
  const [tag, value] = k.vec()!;
  const arg =
    value.switch() === xdr.ScValType.scvU32() ? String(value.u32()) : nameOf(Address.fromScVal(value).toString());
  return `${owner} ${tag.sym().toString()}(${arg})`;
}

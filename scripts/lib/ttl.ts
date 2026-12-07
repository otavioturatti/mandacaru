import { Address, Contract, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { PAGE_SIZE } from "./aid-types.ts";

export type Deployed = Record<"token" | "verifier" | "aid", { contractId: string; wasmHash: string }>;

const persistent = (contractId: string, key: xdr.ScVal) =>
  xdr.LedgerKey.contractData(
    new xdr.LedgerKeyContractData({
      contract: new Address(contractId).toScAddress(),
      key,
      durability: xdr.ContractDataDurability.persistent(),
    }),
  );

/** Variante de enum `#[contracttype]` com campos: o SDK a grava como vec [símbolo, valores...]. */
const variant = (tag: string, ...values: xdr.ScVal[]) => xdr.ScVal.scvVec([xdr.ScVal.scvSymbol(tag), ...values]);
const u32 = (n: number) => nativeToScVal(n, { type: "u32" });

/** Campanha cujo TTL o órgão renova: o id e quantos cadastros (para saber quantas páginas). */
export type CampaignPages = { id: number; enrolled: number };

/**
 * Entradas do ledger que mantêm o Mandacaru de pé na testnet: código e instância dos três
 * contratos (o verifier não estende o próprio TTL em nenhuma chamada), a campanha e as
 * páginas da lista de cada id, e o saldo do aid no token. Os registros Spent já ganham
 * 120 dias a cada saque; Member e Tree só servem durante o cadastro.
 */
export function ledgerKeysToExtend(deployed: Deployed, campaigns: CampaignPages[]): xdr.LedgerKey[] {
  const keys: xdr.LedgerKey[] = [];
  for (const { contractId, wasmHash } of Object.values(deployed)) {
    keys.push(new Contract(contractId).getFootprint());
    keys.push(xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({ hash: Buffer.from(wasmHash, "hex") })));
  }
  for (const { id, enrolled } of campaigns) {
    keys.push(persistent(deployed.aid.contractId, variant("Campaign", u32(id))));
    for (let page = 0; page < Math.ceil(enrolled / PAGE_SIZE); page++) {
      keys.push(persistent(deployed.aid.contractId, variant("Page", u32(id), u32(page))));
    }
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
  const [tag, ...values] = k.vec()!;
  const args = values.map((v) =>
    v.switch() === xdr.ScValType.scvU32() ? String(v.u32()) : nameOf(Address.fromScVal(v).toString()),
  );
  return `${owner} ${tag.sym().toString()}(${args.join(", ")})`;
}

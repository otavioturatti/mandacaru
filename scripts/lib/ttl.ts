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

/** O que o órgão renova no aid v3: os ids das campanhas e o total do cadastro (para as páginas). */
export type AidLayout = { campaigns: number[]; enrolled: number };

/**
 * Entradas do ledger que mantêm o Mandacaru de pé na testnet: código e instância dos três
 * contratos (o verifier não estende o próprio TTL em nenhuma chamada), a árvore e as páginas
 * do cadastro único, cada campanha, e o saldo do aid no token. Os registros Spent já ganham
 * 120 dias a cada saque. Os Member (um por família, só consultados no cadastro, contra
 * repetição) não entram: se um for arquivado, a simulação do próximo enroll o restaura.
 */
export function ledgerKeysToExtend(deployed: Deployed, layout: AidLayout): xdr.LedgerKey[] {
  const keys: xdr.LedgerKey[] = [];
  for (const { contractId, wasmHash } of Object.values(deployed)) {
    keys.push(new Contract(contractId).getFootprint());
    keys.push(xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({ hash: Buffer.from(wasmHash, "hex") })));
  }
  keys.push(persistent(deployed.aid.contractId, variant("Tree")));
  for (let page = 0; page < Math.ceil(layout.enrolled / PAGE_SIZE); page++) {
    keys.push(persistent(deployed.aid.contractId, variant("Page", u32(page))));
  }
  for (const id of layout.campaigns) keys.push(persistent(deployed.aid.contractId, variant("Campaign", u32(id))));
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

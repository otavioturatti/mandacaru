import { Address, scValToNative, type xdr } from "@stellar/stellar-sdk";

/** Hashes (sha256 em hex) de um contrato: compilado agora, registrado pelo ctg deploy e executado na rede. */
export type WasmRow = { name: string; local: string; recorded: string; onchain: string };

/** Os contratos do grafo: todos precisam ser conferidos. */
export const REQUIRED_CONTRACTS = ["token", "verifier", "aid"] as const;

/** Os três hashes precisam bater em todos os contratos, e os três contratos do grafo precisam estar lá. */
export function wasmVerdict(rows: WasmRow[]): { ok: boolean; problems: string[] } {
  const problems: string[] = [];
  if (rows.length === 0) problems.push("nenhum contrato para conferir");
  for (const name of REQUIRED_CONTRACTS) {
    if (rows.length > 0 && !rows.some((r) => r.name === name)) problems.push(`${name}: não está no caatinga.artifacts.json`);
  }
  for (const r of rows) {
    if (r.local !== r.recorded) problems.push(`${r.name}: compilado ${r.local} difere do registrado em caatinga.artifacts.json ${r.recorded}`);
    if (r.local !== r.onchain) problems.push(`${r.name}: compilado ${r.local} difere do código on-chain ${r.onchain}`);
  }
  return { ok: problems.length === 0, problems };
}

/**
 * Endereços gravados na instância de um contrato sob chaves de uma variante só
 * (no aid: `DataKey::Admin`, `DataKey::Verifier`, `DataKey::Token`, que viram `[Symbol]`).
 */
export function addressesInInstance(storage: xdr.ScMapEntry[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const e of storage) {
    if (e.val().switch().name !== "scvAddress") continue;
    const key = scValToNative(e.key());
    if (Array.isArray(key) && key.length === 1 && typeof key[0] === "string") {
      out[key[0]] = Address.fromScVal(e.val()).toString();
    }
  }
  return out;
}

/** Uma ligação do aid: o endereço que ele tem gravado (on-chain) e o que o ctg deploy registrou. */
export type LinkRow = { key: string; expected: string; onchain: string | undefined };

/** O aid implantado precisa chamar exatamente o verifier e o token registrados. */
export function linkVerdict(rows: LinkRow[]): { ok: boolean; problems: string[] } {
  const problems: string[] = [];
  if (rows.length === 0) problems.push("nenhuma ligação do aid para conferir");
  for (const r of rows) {
    if (r.onchain !== r.expected) {
      problems.push(`aid: ${r.key} gravado on-chain é ${r.onchain ?? "(ausente)"}, mas o registrado é ${r.expected}`);
    }
  }
  return { ok: problems.length === 0, problems };
}

/** Hashes (sha256 em hex) de um contrato: compilado agora, registrado pelo ctg deploy e executado na rede. */
export type WasmRow = { name: string; local: string; recorded: string; onchain: string };

/** Os três hashes precisam bater em todos os contratos, e precisa haver ao menos um contrato. */
export function wasmVerdict(rows: WasmRow[]): { ok: boolean; problems: string[] } {
  const problems: string[] = [];
  if (rows.length === 0) problems.push("nenhum contrato para conferir");
  for (const r of rows) {
    if (r.local !== r.recorded) problems.push(`${r.name}: compilado ${r.local} difere do registrado em caatinga.artifacts.json ${r.recorded}`);
    if (r.local !== r.onchain) problems.push(`${r.name}: compilado ${r.local} difere do código on-chain ${r.onchain}`);
  }
  return { ok: problems.length === 0, problems };
}

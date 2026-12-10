// Folhas públicas: as das famílias de demonstração cujos segredos estão publicados (o lote
// "site" do cadastro salvo e as credenciais em web/public/demo/v3/). O cadastro só cresce,
// e cada abertura grava a raiz de todas as folhas cadastradas até ali: quem tem esses
// segredos saca em qualquer campanha aberta depois cujos critérios a família cumpra, e
// qualquer um calcula os nullifiers delas. Por isso abrir uma campanha com essas folhas na
// raiz só faz sentido numa implantação de demonstração (scripts/lib/open-campaign-v3.ts).
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { StoredFamily } from "./registry-store.ts";

export const PUBLIC_CREDENTIALS_DIR = join("web", "public", "demo", "v3");

/** Folhas do lote "site" do cadastro salvo e das credenciais publicadas em `dir`. */
export function publicDemoLeaves(registry: readonly StoredFamily[], dir = PUBLIC_CREDENTIALS_DIR): Set<bigint> {
  const out = new Set<bigint>(registry.filter((f) => f.lote === "site").map((f) => BigInt(f.leaf)));
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir).sort()) {
    if (!name.endsWith(".json")) continue;
    const file = JSON.parse(readFileSync(join(dir, name), "utf8")) as { credentials?: Array<{ leaf?: string }> };
    for (const c of file.credentials ?? []) if (c.leaf !== undefined) out.add(BigInt(c.leaf));
  }
  return out;
}

/** As folhas de `leaves` que são públicas. */
export function publicLeavesIn(leaves: readonly bigint[], publicLeaves: ReadonlySet<bigint>): bigint[] {
  return leaves.filter((l) => publicLeaves.has(BigInt(l)));
}

/**
 * As campanhas que existem: 1, 2, 3... até a primeira que não existe. O contrato não tem
 * contador nem lista de campanhas (só `stats` por número), e os números são sequenciais:
 * o `orgao:setup` abre as campanhas de scripts/lib/demo-v3.ts em ordem e recusa abrir a N
 * sem a N - 1. Uma campanha aberta fora dessa sequência (um `ctg invoke` direto com
 * campaign_id 20, por exemplo) não aparece aqui; por isso o critério é a sequência, sem
 * lacuna, e não um palpite sobre quantos números vazios pular.
 */
export async function existingCampaigns<S>(statsOf: (id: number) => Promise<S | undefined>): Promise<Array<[number, S]>> {
  const out: Array<[number, S]> = [];
  for (let id = 1; ; id++) {
    const s = await statsOf(id);
    if (s === undefined) return out;
    out.push([id, s]);
  }
}

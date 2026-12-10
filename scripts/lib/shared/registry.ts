// Parte pura da v3 (cadastro único com critérios por campanha), sem dependência do Node,
// para os scripts (registry.ts) e, depois da integração, para o site (web/). O hash de
// dois valores vem de quem chama, como em tree.ts: o Poseidon255 do witness do hash2,
// o mesmo do circuito claim e do soroban-poseidon do contrato.
//
//   familyCommit  = P2(nullifierKey, secret)        a família entrega só isto ao órgão
//   attrs         = P2(municipio, renda)
//   leaf          = P2(familyCommit, attrs)          o órgão calcula e cadastra
//   hm            = árvore de 8 folhas sobre municipios[8] (nó = P2(esq, dir), 7 hashes)
//   criteriaHash  = P2(hm, rendaMax)                 o contrato calcula na abertura da campanha
//
// municipio é o código IBGE de 7 dígitos; renda e rendaMax são a renda mensal por pessoa
// em centavos, inteiros em [0, 2^32). A lista da campanha tem de 1 a 8 municípios e é
// completada até 8 repetindo o último.
import type { FamilySecrets } from "./claim.ts";
import type { Hash2, MerklePath } from "./tree.ts";

/** Ordem dos sinais públicos do circuito claim v3 no public.json e no verificador. */
export const PUBLIC_SIGNAL_ORDER_V3 = ["nullifierHash", "root", "scope", "recipientHash", "criteriaHash"] as const;

/** Tamanho fixo da lista de municípios no circuito. */
export const MAX_MUNICIPIOS = 8;

/** Limite (exclusivo) de renda e rendaMax: o circuito prova que cabem em 32 bits. */
export const RENDA_LIMIT = 2 ** 32;

/** Critérios de uma campanha: 1 a 8 códigos IBGE e a renda máxima por pessoa, em centavos. */
export type Criteria = { municipios: readonly number[]; rendaMax: number };

/** O que o órgão sabe da família, além do compromisso: município e renda por pessoa. */
export type FamilyAttributes = { municipio: number; renda: number };

/** Recusa valor que não é inteiro em [0, 2^32). */
export function assertRenda(name: string, x: number): void {
  if (!Number.isSafeInteger(x) || x < 0 || x >= RENDA_LIMIT) {
    throw new RangeError(`${name} tem de ser inteiro em [0, 2^32) (centavos), recebeu ${x}`);
  }
}

/** Recusa valor que não é código IBGE de município (7 dígitos). */
export function assertMunicipio(code: number): void {
  if (!Number.isSafeInteger(code) || code < 1_000_000 || code > 9_999_999) {
    throw new RangeError(`município tem de ser código IBGE de 7 dígitos, recebeu ${code}`);
  }
}

/** A lista da campanha completada até 8, repetindo o último município. Não altera a original. */
export function padMunicipios(municipios: readonly number[]): number[] {
  if (municipios.length < 1 || municipios.length > MAX_MUNICIPIOS) {
    throw new RangeError(`a campanha tem de ter de 1 a ${MAX_MUNICIPIOS} municípios, recebeu ${municipios.length}`);
  }
  municipios.forEach(assertMunicipio);
  const out = [...municipios];
  while (out.length < MAX_MUNICIPIOS) out.push(out[out.length - 1]);
  return out;
}

/** Raiz da árvore de 8 folhas sobre a lista completada (nó = hash2(esq, dir), 7 hashes). */
export async function municipiosRootWith(hash2: Hash2, municipios: readonly number[]): Promise<bigint> {
  let level = padMunicipios(municipios).map(BigInt);
  while (level.length > 1) {
    const next: bigint[] = [];
    for (let j = 0; j < level.length; j += 2) next.push(await hash2(level[j], level[j + 1]));
    level = next;
  }
  return level[0];
}

/** criteriaHash = hash2(raiz da lista de municípios, rendaMax). */
export async function criteriaHashWith(hash2: Hash2, criteria: Criteria): Promise<bigint> {
  assertRenda("rendaMax", criteria.rendaMax);
  return hash2(await municipiosRootWith(hash2, criteria.municipios), BigInt(criteria.rendaMax));
}

/** attrs = hash2(municipio, renda). */
export async function attrsWith(hash2: Hash2, a: FamilyAttributes): Promise<bigint> {
  assertMunicipio(a.municipio);
  assertRenda("renda", a.renda);
  return hash2(BigInt(a.municipio), BigInt(a.renda));
}

/** Folha do cadastro: hash2(familyCommit, attrs). O órgão só precisa do compromisso da família. */
export async function leafWith(hash2: Hash2, familyCommit: bigint, a: FamilyAttributes): Promise<bigint> {
  return hash2(familyCommit, await attrsWith(hash2, a));
}

/** A família se encaixa nos critérios: município na lista e renda até o limite, inclusive. */
export function fitsCriteria(a: FamilyAttributes, criteria: Criteria): boolean {
  return criteria.municipios.includes(a.municipio) && a.renda <= criteria.rendaMax;
}

/** Entradas do circuito claim v3, em decimal, com os mesmos nomes dos sinais. */
export type ClaimInputV3 = {
  nullifierKey: string;
  secret: string;
  municipio: string;
  renda: string;
  pathSiblings: string[];
  leafIndex: string;
  municipios: string[];
  rendaMax: string;
  root: string;
  scope: string;
  recipientHash: string;
  criteriaHash: string;
};

/**
 * Monta as entradas da prova v3. Confere o formato (faixas e tamanho da lista), não se a
 * família se encaixa nos critérios: isso quem decide é o circuito (o witness falha).
 */
export function claimInputV3(p: {
  family: FamilySecrets & FamilyAttributes;
  path: MerklePath;
  root: bigint;
  scope: bigint;
  recipientHash: bigint;
  criteria: Criteria;
  criteriaHash: bigint;
}): ClaimInputV3 {
  assertMunicipio(p.family.municipio);
  assertRenda("renda", p.family.renda);
  assertRenda("rendaMax", p.criteria.rendaMax);
  return {
    nullifierKey: p.family.nullifierKey.toString(),
    secret: p.family.secret.toString(),
    municipio: p.family.municipio.toString(),
    renda: p.family.renda.toString(),
    pathSiblings: p.path.siblings.map(String),
    leafIndex: p.path.index.toString(),
    municipios: padMunicipios(p.criteria.municipios).map(String),
    rendaMax: p.criteria.rendaMax.toString(),
    root: p.root.toString(),
    scope: p.scope.toString(),
    recipientHash: p.recipientHash.toString(),
    criteriaHash: p.criteriaHash.toString(),
  };
}

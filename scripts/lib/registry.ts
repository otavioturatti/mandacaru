// v3: cadastro único com critérios por campanha (docs/design-v3.html). As fórmulas vivem
// em shared/registry.ts; aqui elas usam o Poseidon dos scripts (o witness do hash2), e
// ficam a família com município e renda, as entradas gravadas e a prova v3.
// As funções da v2 que ainda servem (family.ts, proof.ts) continuam como estavam.
import { chmodSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { SnarkjsProof } from "@caatinga/zk";
import { newFamily, type Family } from "./family.ts";
import { poseidon2 } from "./poseidon.ts";
import { proofBytes, proveClaim, type ProofBytes } from "./proof.ts";
import { withSecretDir } from "./secret-dir.ts";
import {
  attrsWith,
  claimInputV3,
  criteriaHashWith,
  fitsCriteria,
  leafWith,
  municipiosRootWith,
  PUBLIC_SIGNAL_ORDER_V3,
  type ClaimInputV3,
  type Criteria,
  type FamilyAttributes,
} from "./shared/registry.ts";
import type { MerkleTree } from "./tree.ts";

export {
  assertMunicipio,
  assertRenda,
  claimInputV3,
  fitsCriteria,
  MAX_MUNICIPIOS,
  padMunicipios,
  PUBLIC_SIGNAL_ORDER_V3,
  RENDA_LIMIT,
  type ClaimInputV3,
  type Criteria,
  type FamilyAttributes,
} from "./shared/registry.ts";

/**
 * Família do cadastro único: os segredos (só ela tem), o compromisso que ela entrega ao
 * órgão (`commitment`, o mesmo P2(nullifierKey, secret) da v2), o município e a renda que
 * o órgão registra, e a folha que vai para o contrato.
 */
export type RegistryFamily = Family & FamilyAttributes & { attrs: bigint; leaf: bigint };

/** attrs = P2(municipio, renda). */
export function attrsOf(a: FamilyAttributes): Promise<bigint> {
  return attrsWith(poseidon2, a);
}

/** Folha do cadastro: P2(familyCommit, P2(municipio, renda)). */
export function leafOf(familyCommit: bigint, a: FamilyAttributes): Promise<bigint> {
  return leafWith(poseidon2, familyCommit, a);
}

/** Família nova (segredos aleatórios) com o município e a renda dados. */
export async function newRegistryFamily(a: FamilyAttributes): Promise<RegistryFamily> {
  const attrs = await attrsOf(a);
  const f = await newFamily();
  return { ...f, municipio: a.municipio, renda: a.renda, attrs, leaf: await poseidon2(f.commitment, attrs) };
}

/** Raiz da árvore de 8 folhas sobre a lista de municípios (completada repetindo o último). */
export function municipiosRoot(municipios: readonly number[]): Promise<bigint> {
  return municipiosRootWith(poseidon2, municipios);
}

/** criteriaHash = P2(raiz da lista de municípios, rendaMax), o 5º sinal público. */
export function criteriaHashOf(criteria: Criteria): Promise<bigint> {
  return criteriaHashWith(poseidon2, criteria);
}

/** Grava as entradas da prova v3. Contém segredos: use uma pasta de withSecretDir; só o dono lê. */
export function writeClaimInputV3(input: ClaimInputV3, file: string): void {
  writeFileSync(file, JSON.stringify(input, null, 2) + "\n", { mode: 0o600 });
  chmodSync(file, 0o600);
}

export type RegistryProof = {
  proof: SnarkjsProof;
  publicSignals: string[];
  bytes: ProofBytes;
  nullifierHash: bigint;
  criteriaHash: bigint;
};

/**
 * Prova v3 de uma família do cadastro para uma campanha: confere que a família está na
 * árvore e se encaixa nos critérios (para falhar com uma mensagem clara, e não no witness),
 * grava as entradas numa pasta temporária 0700 fora do repositório, gera a prova pelo
 * Caatinga (proveClaim, as chaves de .artifacts/zk/claim/) e confere os 5 sinais públicos.
 */
export async function proveRegistryClaim(p: {
  family: RegistryFamily;
  tree: MerkleTree;
  criteria: Criteria;
  scope: bigint;
  recipientHash: bigint;
}): Promise<RegistryProof> {
  const index = p.tree.leaves.indexOf(p.family.leaf);
  if (index < 0) throw new Error("a família não está no cadastro (folha fora da árvore)");
  if (!p.criteria.municipios.includes(p.family.municipio)) {
    throw new Error("a família não se encaixa nos critérios: município fora da lista da campanha");
  }
  if (!fitsCriteria(p.family, p.criteria)) {
    throw new Error("a família não se encaixa nos critérios: renda acima do limite da campanha");
  }
  const criteriaHash = await criteriaHashOf(p.criteria);
  const nullifierHash = await poseidon2(p.family.nullifierKey, p.scope);
  const input = claimInputV3({
    family: p.family,
    path: p.tree.path(index),
    root: p.tree.root,
    scope: p.scope,
    recipientHash: p.recipientHash,
    criteria: p.criteria,
    criteriaHash,
  });
  const { proof, publicSignals } = await withSecretDir(async (dir) => {
    const file = join(dir, "input.json");
    writeClaimInputV3(input, file);
    return proveClaim(file);
  });
  const expected: Record<(typeof PUBLIC_SIGNAL_ORDER_V3)[number], bigint> = {
    nullifierHash,
    root: p.tree.root,
    scope: p.scope,
    recipientHash: p.recipientHash,
    criteriaHash,
  };
  if (publicSignals.length !== PUBLIC_SIGNAL_ORDER_V3.length) {
    throw new Error(`a prova tem ${publicSignals.length} sinais públicos; a v3 tem ${PUBLIC_SIGNAL_ORDER_V3.length}`);
  }
  PUBLIC_SIGNAL_ORDER_V3.forEach((name, i) => {
    if (BigInt(publicSignals[i]) !== expected[name]) throw new Error(`public.json[${i}] não é ${name}`);
  });
  return { proof, publicSignals, bytes: proofBytes(proof), nullifierHash, criteriaHash };
}

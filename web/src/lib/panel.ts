// O painel público: o cadastro único e cada campanha, com as raízes e o hash dos critérios
// recalculados no navegador, como o `npm run verify-root` faz no terminal (mesma árvore,
// mesma auditoria).
import type { CampaignStats, CampaignStatsV3, RegistryStats } from "../../../scripts/lib/aid-types.ts";
import { auditProblemsV3 } from "../../../scripts/lib/audit.ts";
import type { Poseidon } from "../../../scripts/lib/shared/poseidon.ts";
import { criteriaHashWith } from "../../../scripts/lib/shared/registry.ts";
import { buildTreeWith } from "../../../scripts/lib/shared/tree.ts";
import { criteriaOf } from "./claim.ts";

export type CampaignStateKey = "open" | "expired" | "closed" | "closedExpired";

/**
 * A situação da campanha como o contrato a trata, a mesma regra do `campaignState` de
 * scripts/lib/funding.ts (aberta só até o instante do prazo, inclusive), como chave
 * para o texto em português ou inglês.
 */
export function campaignStateKey(c: Pick<CampaignStats, "open" | "claim_until">, now: bigint): CampaignStateKey {
  const late = now > BigInt(c.claim_until);
  if (c.open) return late ? "expired" : "open";
  return late ? "closedExpired" : "closed";
}

/** Raiz das `count` primeiras folhas, guardada: campanhas abertas sobre o mesmo cadastro repetem a árvore. */
export function rootCache(poseidon: Poseidon, leaves: readonly bigint[]): (count: number) => Promise<bigint> {
  const roots = new Map<number, Promise<bigint>>();
  return (count) => {
    let r = roots.get(count);
    if (!r) {
      r = buildTreeWith(poseidon.poseidon2, leaves.slice(0, count)).then((t) => t.root);
      roots.set(count, r);
    }
    return r;
  };
}

export type RegistryCheck = {
  onChain: bigint;
  computed: bigint;
  /** Folhas publicadas. */
  count: number;
  /** Total que o contrato registra. */
  enrolled: number;
  ok: boolean;
  ms: number;
};

/** O cadastro inteiro: a raiz das folhas publicadas contra a do registry_stats(). */
export async function checkRegistry(
  leaves: readonly bigint[],
  stats: RegistryStats,
  rootOf: (count: number) => Promise<bigint>,
): Promise<RegistryCheck> {
  const started = performance.now();
  const computed = await rootOf(leaves.length);
  const onChain = BigInt(stats.root);
  return {
    onChain,
    computed,
    count: leaves.length,
    enrolled: Number(stats.enrolled),
    ok: computed === onChain && leaves.length === Number(stats.enrolled),
    ms: performance.now() - started,
  };
}

export type RootCheck = {
  onChain: bigint;
  computed: bigint;
  /** Folhas na raiz da campanha (as primeiras do cadastro, até a abertura). */
  count: number;
  criteriaOnChain: bigint;
  criteriaComputed: bigint;
  /** A raiz e o hash dos critérios recalculados são os gravados no contrato. */
  ok: boolean;
  /** O que a auditoria do verify-root acusaria (lista vazia: tudo confere). */
  problems: string[];
  ms: number;
};

/**
 * Uma campanha: a raiz das `enrolled` primeiras folhas do cadastro (o cadastro só cresce,
 * então a árvore da abertura é o começo da lista) e o hash dos municípios e da renda
 * máxima publicados, comparados com os gravados no contrato.
 */
export async function checkCampaign(
  poseidon: Poseidon,
  stats: CampaignStatsV3,
  leaves: readonly bigint[],
  rootOf: (count: number) => Promise<bigint>,
): Promise<RootCheck> {
  const started = performance.now();
  const atOpening = leaves.slice(0, Number(stats.enrolled));
  const computed = await rootOf(atOpening.length);
  const criteriaComputed = await criteriaHashWith(poseidon.poseidon2, criteriaOf(stats));
  const onChain = BigInt(stats.root);
  const criteriaOnChain = BigInt(stats.criteria_hash);
  return {
    onChain,
    computed,
    count: atOpening.length,
    criteriaOnChain,
    criteriaComputed,
    ok: computed === onChain && criteriaComputed === criteriaOnChain,
    problems: auditProblemsV3(stats, computed, atOpening, criteriaComputed),
    ms: performance.now() - started,
  };
}

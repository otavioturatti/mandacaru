// O painel público: situação de cada campanha e a raiz recalculada no navegador, como
// o `npm run verify-root` faz no terminal (mesma árvore, mesma auditoria).
import type { CampaignStats } from "../../../scripts/lib/aid-types.ts";
import { auditProblems } from "../../../scripts/lib/audit.ts";
import type { Poseidon } from "../../../scripts/lib/shared/poseidon.ts";
import { buildTreeWith } from "../../../scripts/lib/shared/tree.ts";
import { commitmentsOf } from "./chain.ts";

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

export type RootCheck = {
  onChain: bigint;
  computed: bigint;
  count: number;
  /** A raiz recalculada é a gravada no contrato. */
  ok: boolean;
  /** O que a auditoria do verify-root acusaria (lista vazia: tudo confere). */
  problems: string[];
  ms: number;
};

/** Baixa a lista publicada, recalcula a raiz da árvore de Poseidon e compara com a do contrato. */
export async function checkRoot(poseidon: Poseidon, campaignId: number, stats: CampaignStats): Promise<RootCheck> {
  const started = performance.now();
  const commitments = await commitmentsOf(campaignId);
  const { root } = await buildTreeWith(poseidon.poseidon2, commitments);
  const onChain = BigInt(stats.root);
  return {
    onChain,
    computed: root,
    count: commitments.length,
    ok: root === onChain,
    problems: auditProblems(stats, root, commitments),
    ms: performance.now() - started,
  };
}

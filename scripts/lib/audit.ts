import type { CampaignStats } from "./aid-types.ts";

/**
 * O que a auditoria pública acusa numa campanha. Lista vazia: tudo confere.
 * Mais saques que famílias cadastradas só acontece com prova forjada (cerimônia
 * ou verifier comprometidos), mesmo quando a raiz está certa.
 */
export function auditProblems(
  s: Pick<CampaignStats, "root" | "enrolled" | "claimed">,
  recomputedRoot: bigint,
  published: number,
): string[] {
  const problems: string[] = [];
  if (recomputedRoot !== s.root)
    problems.push(
      "a raiz on-chain não corresponde aos compromissos publicados",
    );
  if (published !== s.enrolled) {
    problems.push(
      `a campanha registra ${s.enrolled} cadastros, mas há ${published} compromissos publicados`,
    );
  }
  if (s.claimed > s.enrolled) {
    problems.push(
      `há mais saques (${s.claimed}) que famílias cadastradas (${s.enrolled}): sinal de prova forjada`,
    );
  }
  return problems;
}

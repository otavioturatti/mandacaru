import type { CampaignStats } from "./aid-types.ts";

/**
 * O que a auditoria pública acusa numa campanha. Lista vazia: tudo confere.
 *
 * Na v2 o próprio contrato calcula a raiz, recusa compromisso repetido e não deixa
 * haver mais saques que cadastros; esta conferência refaz tudo de fora, com os
 * dados públicos, sem confiar no contrato. Mais saques que compromissos distintos,
 * com a raiz certa, só acontece com prova forjada (cerimônia ou verifier comprometidos).
 */
export function auditProblems(
  s: Pick<CampaignStats, "root" | "enrolled" | "claimed" | "paid" | "amount">,
  recomputedRoot: bigint,
  commitments: readonly bigint[],
): string[] {
  const problems: string[] = [];
  const rootOk = recomputedRoot === s.root;
  if (!rootOk) problems.push("a raiz on-chain não corresponde aos compromissos publicados");
  if (commitments.length !== s.enrolled) {
    problems.push(`a campanha registra ${s.enrolled} cadastros, mas há ${commitments.length} compromissos publicados`);
  }
  const distinct = new Set(commitments).size;
  if (distinct < commitments.length) {
    problems.push(
      `a lista publicada repete ${commitments.length - distinct} compromisso(s): cada repetição é uma vaga sem família`,
    );
  }
  if (s.claimed > distinct) {
    problems.push(
      `há mais saques (${s.claimed}) que compromissos distintos (${distinct})` + (rootOk ? ": sinal de prova forjada" : ""),
    );
  }
  if (s.paid !== s.amount * BigInt(s.claimed)) {
    problems.push(`o total pago (${s.paid}) não é saques vezes o valor (${s.claimed} x ${s.amount})`);
  }
  return problems;
}

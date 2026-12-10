import type { CampaignStats, CampaignStatsV3 } from "./aid-types.ts";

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

/**
 * Auditoria pública de uma campanha da v3. Lista vazia: tudo confere.
 *
 * `leavesAtOpening` são as `enrolled` primeiras folhas do cadastro publicado (o cadastro
 * só cresce, então a árvore da abertura é o começo da lista); `recomputedRoot` é a raiz
 * delas e `recomputedCriteria` é o hash dos municípios e da renda máxima publicados no
 * stats. O contrato já garante tudo isso; esta conferência refaz de fora, com dados
 * públicos. Mais saques que o teto, ou que folhas distintas com a raiz certa, só
 * acontece com prova forjada (cerimônia ou verifier comprometidos).
 */
export function auditProblemsV3(
  s: Pick<CampaignStatsV3, "root" | "enrolled" | "claimed" | "paid" | "amount" | "max_claims" | "criteria_hash">,
  recomputedRoot: bigint,
  leavesAtOpening: readonly bigint[],
  recomputedCriteria: bigint,
): string[] {
  const problems: string[] = [];
  const rootOk = recomputedRoot === BigInt(s.root);
  if (!rootOk) problems.push("a raiz on-chain não corresponde às folhas publicadas até a abertura");
  if (leavesAtOpening.length !== s.enrolled) {
    problems.push(`a campanha registra ${s.enrolled} famílias na abertura, mas há ${leavesAtOpening.length} folhas publicadas até ali`);
  }
  const distinct = new Set(leavesAtOpening).size;
  if (distinct < leavesAtOpening.length) {
    problems.push(`o cadastro publicado repete ${leavesAtOpening.length - distinct} folha(s)`);
  }
  if (s.claimed > distinct) {
    problems.push(`há mais saques (${s.claimed}) que folhas distintas (${distinct})` + (rootOk ? ": sinal de prova forjada" : ""));
  }
  if (s.paid !== s.amount * BigInt(s.claimed)) {
    problems.push(`o total pago (${s.paid}) não é saques vezes o valor (${s.claimed} x ${s.amount})`);
  }
  if (recomputedCriteria !== BigInt(s.criteria_hash)) {
    problems.push("o hash dos critérios on-chain não corresponde aos municípios e à renda máxima publicados");
  }
  if (s.max_claims > s.enrolled) problems.push(`o teto (${s.max_claims}) passa do total de famílias na abertura (${s.enrolled})`);
  if (s.claimed > s.max_claims) problems.push(`há mais saques (${s.claimed}) que o teto da campanha (${s.max_claims})`);
  return problems;
}

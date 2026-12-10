// Vereditos dos ataques que terminam antes da prova (attack:not-eligible e
// attack:late-family). Um ataque só conta como recusado se falhou pelo motivo esperado:
// qualquer outro erro (snarkjs que não instalou, artefato do circuito que falta, RPC fora
// do ar, raiz divergente) é falha do script, não prova de nada sobre o circuito.

/** Um ponto do circuito em que o witness falhou: o template (sem o sufixo numérico) e a linha. */
export type WitnessFrame = { template: string; line: number };

/** O template que recusa a família honesta em cada critério (circuits/claim/criteria.circom). */
export const CRITERION_TEMPLATE = { municipio: "AssertInList", renda: "AssertLessEqThan" } as const;

/** Template principal do circuito (circuits/claim/main.circom), onde fica a conferência da raiz. */
export const MAIN_TEMPLATE = "AidClaim";

/** O texto do erro, com as propriedades extras que o snarkjs pendura nele. */
function errorText(e: unknown): string {
  return [e instanceof Error ? e.message : String(e), ...Object.values((e as object) ?? {}).map(String)].join("\n");
}

/** Os pontos em que o witness falhou ("Error in template AssertInList_12 line: 20"), sem repetidos. */
export function witnessFailures(e: unknown): WitnessFrame[] {
  const frames: WitnessFrame[] = [];
  for (const m of errorText(e).matchAll(/Error in template (\S+) line: (\d+)/g)) {
    const frame = { template: m[1].replace(/_\d+$/, ""), line: Number(m[2]) };
    if (!frames.some((f) => f.template === frame.template && f.line === frame.line)) frames.push(frame);
  }
  return frames;
}

/** A linha de main.circom com a conferência da raiz (`root === merkle.root;`), contada de 1. */
export function rootCheckLine(mainCircom: string): number {
  const i = mainCircom.split("\n").findIndex((l) => l.trim() === "root === merkle.root;");
  if (i < 0) throw new Error("não achei `root === merkle.root;` em main.circom");
  return i + 1;
}

/** O witness falhou no template esperado (e na linha, se dada)? */
export function failedAt(frames: readonly WitnessFrame[], expected: { template: string; line?: number }): boolean {
  return frames.some((f) => f.template === expected.template && (expected.line === undefined || f.line === expected.line));
}

/** O familia:prove parou porque a família foi cadastrada depois da abertura (make-claim.ts)? */
export function refusedAsLateFamily(message: string): boolean {
  return /foi cadastrada depois da abertura da campanha \d+: não está na raiz dela/.test(message);
}

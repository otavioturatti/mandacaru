import type { CampaignStatsV3 } from "./aid-types.ts";

/** Argumentos do `open_campaign` do aid v3. */
export type OpenArgsV3 = {
  campaign_id: number;
  amount: bigint;
  claim_until: bigint;
  max_claims: number;
  municipios: number[];
  renda_max: number;
};

/** O que o órgão espera que o contrato grave: calculado nos scripts, sem o contrato. */
export type ExpectedOpening = { root: bigint; enrolled: number; criteriaHash: bigint };

const hex16 = (x: bigint) => BigInt(x).toString(16).padStart(64, "0").slice(0, 16);

/** O que diverge entre a campanha que o contrato gravaria (ou gravou) e a esperada. */
export function openingProblems(s: CampaignStatsV3, args: OpenArgsV3, expected: ExpectedOpening): string[] {
  const problems: string[] = [];
  if (BigInt(s.root) !== expected.root) {
    problems.push(`raiz ${hex16(s.root)}... em vez de ${hex16(expected.root)}... (a da árvore do cadastro)`);
  }
  if (s.enrolled !== expected.enrolled) problems.push(`${s.enrolled} famílias na abertura em vez de ${expected.enrolled}`);
  if (BigInt(s.criteria_hash) !== expected.criteriaHash) {
    problems.push(`hash dos critérios ${hex16(s.criteria_hash)}... em vez de ${hex16(expected.criteriaHash)}...`);
  }
  if (s.max_claims !== args.max_claims) problems.push(`teto ${s.max_claims} em vez de ${args.max_claims}`);
  const same = s.municipios.length === args.municipios.length && s.municipios.every((m, i) => Number(m) === args.municipios[i]);
  if (!same) problems.push(`municípios ${s.municipios.join(",")} em vez de ${args.municipios.join(",")}`);
  if (Number(s.renda_max) !== args.renda_max) problems.push(`renda máxima ${s.renda_max} em vez de ${args.renda_max}`);
  return problems;
}

/**
 * Abre a campanha só se o que o contrato vai gravar for o que os scripts calculam: a raiz
 * da árvore do cadastro naquele momento (a que as famílias usam na prova), o total de
 * famílias e o hash dos critérios (o 5º sinal público). Primeiro simula o `open_campaign`
 * (nada é enviado) e compara; se divergir, para ali, porque nenhuma família conseguiria
 * provar. Depois do envio, confere de novo o que foi gravado.
 */
export async function openCampaignCheckedV3(
  args: OpenArgsV3,
  expected: ExpectedOpening,
  simulate: (args: OpenArgsV3) => Promise<CampaignStatsV3>,
  send: (args: OpenArgsV3) => Promise<{ result: CampaignStatsV3; hash: string }>,
): Promise<{ stats: CampaignStatsV3; hash: string }> {
  const before = openingProblems(await simulate(args), args, expected);
  if (before.length > 0) throw new Error(`a simulação do open_campaign diverge: ${before.join("; ")}. Nada foi enviado`);
  const { result, hash } = await send(args);
  const after = openingProblems(result, args, expected);
  if (after.length > 0) throw new Error(`a campanha foi aberta (${hash}), mas diverge do simulado: ${after.join("; ")}`);
  return { stats: result, hash };
}

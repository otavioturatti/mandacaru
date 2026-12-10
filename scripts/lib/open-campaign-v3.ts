import type { CampaignStatsV3 } from "./aid-types.ts";
import { publicLeavesIn } from "./public-leaves.ts";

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

/**
 * Folhas que entram na raiz da campanha e as folhas públicas (credenciais de demonstração
 * publicadas, scripts/lib/public-leaves.ts). `demonstracao` é a autorização explícita para
 * abrir mesmo assim, numa implantação que é só de demonstração.
 */
export type PublicLeavesGuard = {
  leavesAtOpening: readonly bigint[];
  publicLeaves: ReadonlySet<bigint>;
  demonstracao: boolean;
};

/** Por que não abrir a campanha, se a raiz dela teria folhas públicas sem a autorização. */
export function publicLeavesProblem(g: PublicLeavesGuard): string | undefined {
  const found = publicLeavesIn(g.leavesAtOpening, g.publicLeaves);
  if (found.length === 0 || g.demonstracao) return undefined;
  return (
    `a raiz desta campanha teria ${found.length} folhas de credenciais públicas de demonstração: quem tem esses ` +
    "segredos sacaria nela, e qualquer um calcularia os nullifiers dessas famílias e separaria os saques delas " +
    "dos das outras. Só abra com --demonstracao, num aid que é só de demonstração"
  );
}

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
 * provar. Depois do envio, confere de novo o que foi gravado. Antes de tudo, recusa uma
 * raiz com folhas de credenciais públicas, a menos que `guard.demonstracao` autorize.
 */
export async function openCampaignCheckedV3(
  args: OpenArgsV3,
  expected: ExpectedOpening,
  guard: PublicLeavesGuard,
  simulate: (args: OpenArgsV3) => Promise<CampaignStatsV3>,
  send: (args: OpenArgsV3) => Promise<{ result: CampaignStatsV3; hash: string }>,
): Promise<{ stats: CampaignStatsV3; hash: string }> {
  const unsafe = publicLeavesProblem(guard);
  if (unsafe) throw new Error(`${unsafe}. Nada foi enviado`);
  const before = openingProblems(await simulate(args), args, expected);
  if (before.length > 0) throw new Error(`a simulação do open_campaign diverge: ${before.join("; ")}. Nada foi enviado`);
  const { result, hash } = await send(args);
  const after = openingProblems(result, args, expected);
  if (after.length > 0) throw new Error(`a campanha foi aberta (${hash}), mas diverge do simulado: ${after.join("; ")}`);
  return { stats: result, hash };
}

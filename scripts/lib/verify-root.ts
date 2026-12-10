// Auditoria pública da v3 (o `npm run verify-root`), separada da rede para ser testada:
// quem chama entrega as leituras (folhas, registry_stats e o stats de cada campanha) e a
// hora do ledger. Sem --campaign, audita todas as campanhas que existem (de 1 até a
// primeira que não existe, ver existingCampaigns); com --campaign N, só a N.
import type { CampaignStatsV3, RegistryStats } from "./aid-types.ts";
import { auditProblemsV3 } from "./audit.ts";
import { municipioName, reais } from "./demo-v3.ts";
import { campaignState } from "./funding.ts";
import { existingCampaigns } from "./public-leaves.ts";
import { criteriaHashOf } from "./registry.ts";
import { brl, ContractCallError } from "./shared/stellar.ts";
import { buildTree } from "./tree.ts";

/** O que a auditoria lê do aid. `stats` devolve `undefined` para campanha que não existe. */
export type AuditReader = {
  leaves: () => Promise<bigint[]>;
  registryStats: () => Promise<RegistryStats>;
  stats: (id: number) => Promise<CampaignStatsV3 | undefined>;
  ledgerTime: () => Promise<bigint>;
};

/** Resultado da auditoria: os problemas de cada campanha auditada e os do cadastro. */
export type AuditReport = {
  campaigns: Array<{ id: number; problems: string[] }>;
  registryProblems: string[];
  ok: boolean;
};

const hex = (x: bigint) => BigInt(x).toString(16).padStart(64, "0");

/**
 * As campanhas a auditar: só a `only`, se veio (erro claro se ela não existe), ou todas
 * as que existem (erro se não houver nenhuma).
 */
export async function campaignsToAudit(
  only: number | undefined,
  statsOf: AuditReader["stats"],
): Promise<Array<[number, CampaignStatsV3]>> {
  if (only !== undefined) {
    const s = await statsOf(only);
    if (s === undefined) throw new Error(`a campanha ${only} não existe neste aid`);
    return [[only, s]];
  }
  const all = await existingCampaigns(statsOf);
  if (all.length === 0) throw new Error("este aid ainda não tem nenhuma campanha");
  return all;
}

/** Audita o cadastro e as campanhas escolhidas, escrevendo o relatório em `log`. */
export async function verifyRoot(
  reader: AuditReader,
  only: number | undefined,
  log: (line: string) => void = console.log,
): Promise<AuditReport> {
  const leaves = await reader.leaves();
  const registry = await reader.registryStats();
  const registryRoot = (await buildTree(leaves)).root;
  log(`Cadastro único: ${leaves.length} folhas publicadas, ${new Set(leaves).size} distintas (o contrato registra ${registry.enrolled})`);
  log(`  raiz atual on-chain:    ${hex(registry.root)}`);
  log(`  raiz atual recalculada: ${hex(registryRoot)}`);
  const registryProblems: string[] = [];
  if (leaves.length !== registry.enrolled) {
    registryProblems.push(`o contrato registra ${registry.enrolled} famílias, mas há ${leaves.length} folhas publicadas`);
  }
  if (registryRoot !== BigInt(registry.root)) registryProblems.push("a raiz atual do cadastro não corresponde às folhas publicadas");

  const chosen = await campaignsToAudit(only, reader.stats);
  if (only === undefined) log(`\nCampanhas que existem: ${chosen.map(([id]) => id).join(", ")}`);
  const now = await reader.ledgerTime();
  const campaigns: AuditReport["campaigns"] = [];
  for (const [id, s] of chosen) {
    const atOpening = leaves.slice(0, s.enrolled);
    const { root } = await buildTree(atOpening);
    const municipios = s.municipios.map(Number);
    const criteria = await criteriaHashOf({ municipios, rendaMax: Number(s.renda_max) });
    log(`\nCampanha ${id}: aberta com as ${s.enrolled} primeiras folhas`);
    log(`  raiz on-chain:    ${hex(s.root)}`);
    log(`  raiz recalculada: ${hex(root)}`);
    log(`  municípios: ${municipios.map(municipioName).join(", ")}; renda até ${reais(Number(s.renda_max))} por pessoa`);
    log(`  critérios on-chain:     ${hex(s.criteria_hash)}`);
    log(`  critérios recalculados: ${hex(criteria)}`);
    log(`  saques: ${s.claimed} de no máximo ${s.max_claims}, ${brl(s.paid)} pagos, saldo ${brl(s.balance)}`);
    log(`  saque até ${new Date(Number(s.claim_until) * 1000).toISOString()}, ${campaignState(s, now)}`);
    campaigns.push({ id, problems: auditProblemsV3(s, root, atOpening, criteria) });
  }
  const ok = registryProblems.length === 0 && campaigns.every((c) => c.problems.length === 0);
  return { campaigns, registryProblems, ok };
}

/**
 * O leitor do `stats` de uma campanha com a campanha inexistente como `undefined`: o
 * contrato responde CampaignNotFound (#1), e é essa conversão que faz o percurso sem
 * --campaign parar na primeira campanha que não existe. Qualquer outro erro sobe.
 */
export function statsOrUndefined(
  read: (id: number) => Promise<CampaignStatsV3>,
): (id: number) => Promise<CampaignStatsV3 | undefined> {
  return async (id) => {
    try {
      return await read(id);
    } catch (e) {
      if (e instanceof ContractCallError && e.errorName === "CampaignNotFound") return undefined;
      throw e;
    }
  };
}

/**
 * O `npm run verify-root` inteiro, sem o process.exit: audita, escreve os problemas em
 * `logError` e devolve o código de saída (0 se tudo bate; 1 se alguma conferência falhou
 * ou se a auditoria nem pôde rodar, por exemplo com uma campanha que não existe).
 */
export async function runVerifyRoot(
  reader: AuditReader,
  only: number | undefined,
  log: (line: string) => void = console.log,
  logError: (line: string) => void = console.error,
): Promise<number> {
  let report: AuditReport;
  try {
    report = await verifyRoot(reader, only, log);
  } catch (e) {
    logError(`✗ ${e instanceof Error ? e.message : String(e)}`);
    return 1;
  }
  for (const p of report.registryProblems) logError(`✗ cadastro: ${p}`);
  for (const c of report.campaigns) for (const p of c.problems) logError(`✗ campanha ${c.id}: ${p}`);
  if (!report.ok) return 1;
  const ids = report.campaigns.map((c) => c.id).join(", ");
  log(
    `\n✓ Campanhas ${ids}: as raízes são as das folhas publicadas, sem repetidos; os critérios, os publicados; ` +
      "saques, teto e total pago batem",
  );
  return 0;
}

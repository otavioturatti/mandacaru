// Auditoria pública (v3): qualquer um lê as folhas do cadastro único publicadas no
// contrato, recalcula a raiz do cadastro inteiro e a da campanha (as `enrolled` primeiras
// folhas, o cadastro na abertura), recalcula o hash dos critérios a partir dos municípios
// e da renda máxima publicados, e confere que a lista não tem repetidos e que saques, teto
// e total pago batem. Não usa segredo nenhum. O contrato já garante isso; aqui se refaz de fora.
//
//   npm run verify-root -- [--campaign 1]
import type { CampaignStatsV3, RegistryStats } from "./lib/aid-types.ts";
import { intFlag } from "./lib/args.ts";
import { auditProblemsV3 } from "./lib/audit.ts";
import { municipioName, reais } from "./lib/demo-v3.ts";
import { campaignState } from "./lib/funding.ts";
import { criteriaHashOf } from "./lib/registry.ts";
import { leavesOf } from "./lib/registry-store.ts";
import { brl, clientFor, contractId, ledgerTime, read } from "./lib/stellar.ts";
import { buildTree } from "./lib/tree.ts";

const CAMPAIGN = intFlag("campaign", 1);
const aid = await clientFor("aid");
const leaves = await leavesOf(aid);
const registry = await read<RegistryStats>(aid, "registry_stats");
const s = await read<CampaignStatsV3>(aid, "stats", { campaign_id: CAMPAIGN });
const hex = (x: bigint) => BigInt(x).toString(16).padStart(64, "0");

const registryRoot = (await buildTree(leaves)).root;
const atOpening = leaves.slice(0, s.enrolled);
const { root } = await buildTree(atOpening);
const municipios = s.municipios.map(Number);
const criteria = await criteriaHashOf({ municipios, rendaMax: Number(s.renda_max) });

console.log(`Contrato aid ${contractId("aid")}`);
console.log(`Cadastro único: ${leaves.length} folhas publicadas, ${new Set(leaves).size} distintas (o contrato registra ${registry.enrolled})`);
console.log(`  raiz atual on-chain:    ${hex(registry.root)}`);
console.log(`  raiz atual recalculada: ${hex(registryRoot)}`);
console.log(`\nCampanha ${CAMPAIGN}: aberta com as ${s.enrolled} primeiras folhas`);
console.log(`  raiz on-chain:    ${hex(s.root)}`);
console.log(`  raiz recalculada: ${hex(root)}`);
console.log(`  municípios: ${municipios.map(municipioName).join(", ")}; renda até ${reais(Number(s.renda_max))} por pessoa`);
console.log(`  critérios on-chain:    ${hex(s.criteria_hash)}`);
console.log(`  critérios recalculados: ${hex(criteria)}`);
console.log(`  saques: ${s.claimed} de no máximo ${s.max_claims}, ${brl(s.paid)} pagos, saldo ${brl(s.balance)}`);
console.log(`  saque até ${new Date(Number(s.claim_until) * 1000).toISOString()}, ${campaignState(s, await ledgerTime())}`);

const problems = auditProblemsV3(s, root, atOpening, criteria);
if (leaves.length !== registry.enrolled) problems.push(`o contrato registra ${registry.enrolled} famílias, mas há ${leaves.length} folhas publicadas`);
if (registryRoot !== BigInt(registry.root)) problems.push("a raiz atual do cadastro não corresponde às folhas publicadas");
if (problems.length > 0) {
  for (const p of problems) console.error(`✗ ${p}`);
  process.exit(1);
}
console.log("\n✓ As raízes são as das folhas publicadas, sem repetidos; os critérios, os publicados; saques, teto e total pago batem");
process.exit(0);

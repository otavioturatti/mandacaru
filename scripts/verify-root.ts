// Auditoria pública: qualquer um recalcula a raiz a partir dos compromissos
// publicados no contrato e confere com a raiz da campanha, e que os saques não
// passam do número de famílias cadastradas. Não usa segredo nenhum.
//
//   npm run verify-root -- [--campaign 1]
import type { CampaignStats } from "./lib/aid-types.ts";
import { intFlag } from "./lib/args.ts";
import { auditProblems } from "./lib/audit.ts";
import { brl, clientFor, contractId, read } from "./lib/stellar.ts";
import { buildTree } from "./lib/tree.ts";

const CAMPAIGN = intFlag("campaign", 1);
const aid = await clientFor("aid");
const commitments = (
  await read<bigint[]>(aid, "commitments", { campaign_id: CAMPAIGN })
).map(BigInt);
const s = await read<CampaignStats>(aid, "stats", { campaign_id: CAMPAIGN });
const { root } = await buildTree(commitments);
const hex = (x: bigint) => x.toString(16).padStart(64, "0");

console.log(`Contrato aid ${contractId("aid")}, campanha ${CAMPAIGN}`);
console.log(
  `Compromissos publicados: ${commitments.length} (a campanha registra ${s.enrolled})`,
);
console.log(`Raiz on-chain:    ${hex(s.root)}`);
console.log(`Raiz recalculada: ${hex(root)}`);
console.log(`Saques: ${s.claimed} de ${s.enrolled}, ${brl(s.paid)} pagos`);
const problems = auditProblems(s, root, commitments.length);
if (problems.length > 0) {
  for (const p of problems) console.error(`✗ ${p}`);
  process.exit(1);
}
console.log("✓ A raiz corresponde exatamente aos compromissos publicados");

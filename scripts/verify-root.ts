// Auditoria pública: qualquer um lê os compromissos publicados no contrato,
// recalcula a raiz e confere com a da campanha, e confere que a lista não tem
// repetidos e que saques e total pago batem com os cadastros. Não usa segredo
// nenhum. Na v2 o próprio contrato já garante isso; aqui se refaz tudo de fora.
//
//   npm run verify-root -- [--campaign 1]
import type { CampaignStats } from "./lib/aid-types.ts";
import { intFlag } from "./lib/args.ts";
import { auditProblems } from "./lib/audit.ts";
import { campaignState } from "./lib/funding.ts";
import { commitmentsOf } from "./lib/commitments.ts";
import { brl, clientFor, contractId, read } from "./lib/stellar.ts";
import { buildTree } from "./lib/tree.ts";

const CAMPAIGN = intFlag("campaign", 1);
const aid = await clientFor("aid");
const commitments = await commitmentsOf(aid, CAMPAIGN);
const s = await read<CampaignStats>(aid, "stats", { campaign_id: CAMPAIGN });
const { root } = await buildTree(commitments);
const hex = (x: bigint) => x.toString(16).padStart(64, "0");

console.log(`Contrato aid ${contractId("aid")}, campanha ${CAMPAIGN}`);
console.log(
  `Compromissos publicados: ${commitments.length}, distintos: ${new Set(commitments).size} (a campanha registra ${s.enrolled})`,
);
console.log(`Raiz on-chain:    ${hex(s.root)}`);
console.log(`Raiz recalculada: ${hex(root)}`);
console.log(`Saques: ${s.claimed} de ${s.enrolled}, ${brl(s.paid)} pagos, saldo da campanha ${brl(s.balance)}`);
console.log(`Saque até ${new Date(Number(s.claim_until) * 1000).toISOString()}, ${campaignState(s, BigInt(Math.floor(Date.now() / 1000)))}`);
const problems = auditProblems(s, root, commitments);
if (problems.length > 0) {
  for (const p of problems) console.error(`✗ ${p}`);
  process.exit(1);
}
console.log("✓ A raiz é a dos compromissos publicados, sem repetidos, e saques e total pago batem com os cadastros");

// Órgão: depois do prazo de saque, recebe de volta a sobra de uma campanha (o que
// ninguém sacou). Antes do prazo o contrato recusa, mesmo com a campanha fechada.
//
//   npm run orgao:reclaim -- [--campaign 1]
import type { CampaignStatsV3 } from "../lib/aid-types.ts";
import { intFlag } from "../lib/args.ts";
import { brl, clientFor, ContractCallError, identity, invoke, keypairOf, read, txLink } from "../lib/stellar.ts";

const CAMPAIGN = intFlag("campaign", 1);
const orgao = keypairOf(identity("orgao"));
const aid = await clientFor("aid", orgao);
const s = await read<CampaignStatsV3>(aid, "stats", { campaign_id: CAMPAIGN });
console.log(
  `Campanha ${CAMPAIGN}: saldo ${brl(s.balance)}, ${s.claimed} saques de no máximo ${s.max_claims}, ` +
    `saque até ${new Date(Number(s.claim_until) * 1000).toISOString()}`,
);
try {
  const { result, hash } = await invoke<bigint>(aid, "reclaim", { campaign_id: CAMPAIGN, to: orgao.publicKey() });
  console.log(`✓ ${brl(BigInt(result))} devolvidos ao órgão  ${txLink(hash)}`);
} catch (e) {
  if (e instanceof ContractCallError) {
    console.error(`✗ Recusado pelo contrato: ${e.errorName} (#${e.code}). Nada foi transferido.`);
    process.exit(2);
  }
  throw e;
}
process.exit(0);

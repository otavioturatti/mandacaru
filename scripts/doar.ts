// Doação: qualquer pessoa põe BRLt numa campanha aberta, assinando só a própria
// transferência. Na testnet, o órgão (admin do token de teste) emite os BRLt para
// a identidade "doador" antes; com uma stablecoin de verdade, o doador já os teria.
//
//   stellar keys generate doador --network testnet --fund   (uma vez)
//   npm run doar -- [--campaign 1] [--amount 1000]   (valor em BRLt)
import type { CampaignStats } from "./lib/aid-types.ts";
import { intFlag } from "./lib/args.ts";
import { donationPlan } from "./lib/funding.ts";
import { brl, clientFor, ContractCallError, identity, invoke, keypairOf, ledgerTime, read, txLink } from "./lib/stellar.ts";

const CAMPAIGN = intFlag("campaign", 1);
const AMOUNT = BigInt(intFlag("amount", 1000)) * 10_000_000n;

const orgao = keypairOf(identity("orgao"));
const doador = keypairOf(identity("doador"));
const token = await clientFor("token", orgao);
const aid = await clientFor("aid", doador);

try {
  // Confere antes de emitir os BRLt de teste, pelo horário do ledger: campanha
  // inexistente, fechada, perto do prazo ou já coberta para aqui, sem transação
  // nenhuma; acima do que falta, doa só o que falta (scripts/lib/funding.ts).
  const before = await read<CampaignStats>(aid, "stats", { campaign_id: CAMPAIGN });
  const plan = donationPlan(before, await ledgerTime(), AMOUNT);
  if ("refused" in plan) {
    console.error(`✗ Campanha ${CAMPAIGN}: ${plan.refused}. Nada foi emitido nem transferido.`);
    process.exit(2);
  }
  if (plan.note) console.log(`  ${brl(AMOUNT)} pedidos, ${brl(plan.amount)} doados: ${plan.note}.`);
  const { hash: minted } = await invoke(token, "mint", { to: doador.publicKey(), amount: plan.amount });
  console.log(`  BRLt de teste para o doador ${doador.publicKey()}  ${txLink(minted)}`);
  const { hash } = await invoke(aid, "fund", { campaign_id: CAMPAIGN, from: doador.publicKey(), amount: plan.amount });
  const s = await read<CampaignStats>(aid, "stats", { campaign_id: CAMPAIGN });
  console.log(`✓ ${brl(plan.amount)} doados para a campanha ${CAMPAIGN}; saldo dela agora ${brl(s.balance)}  ${txLink(hash)}`);
} catch (e) {
  if (e instanceof ContractCallError) {
    console.error(`✗ Recusado pelo contrato: ${e.errorName} (#${e.code}). Nada foi transferido.`);
    process.exit(2);
  }
  throw e;
}
process.exit(0);

// Doação: qualquer pessoa põe BRLt numa campanha aberta, assinando só a própria
// transferência. Na testnet, o órgão (admin do token de teste) emite os BRLt para
// a identidade "doador" antes; com uma stablecoin de verdade, o doador já os teria.
//
//   stellar keys generate doador --network testnet --fund   (uma vez)
//   npm run doar -- [--campaign 1] [--amount 1000]   (valor em BRLt)
import type { CampaignStats } from "./lib/aid-types.ts";
import { intFlag } from "./lib/args.ts";
import { donateChecked } from "./lib/funding.ts";
import { brl, clientFor, ContractCallError, identity, invoke, keypairOf, ledgerTime, read, txLink } from "./lib/stellar.ts";

const CAMPAIGN = intFlag("campaign", 1);
const AMOUNT = BigInt(intFlag("amount", 1000)) * 10_000_000n;

const orgao = keypairOf(identity("orgao"));
const doador = keypairOf(identity("doador"));
const token = await clientFor("token", orgao);
const aid = await clientFor("aid", doador);
const stats = () => read<CampaignStats>(aid, "stats", { campaign_id: CAMPAIGN });

try {
  // Confere a campanha pelo horário do ledger antes de emitir os BRLt de teste e de
  // novo logo antes de doar: valor zero, campanha inexistente, fechada, perto do prazo
  // ou já coberta para aqui; acima do que falta, doa só o que falta
  // (donateChecked em scripts/lib/funding.ts).
  const out = await donateChecked(AMOUNT, {
    stats,
    now: ledgerTime,
    mint: async (amount) => (await invoke(token, "mint", { to: doador.publicKey(), amount })).hash,
    fund: async (amount) => (await invoke(aid, "fund", { campaign_id: CAMPAIGN, from: doador.publicKey(), amount })).hash,
  });
  if (out.minted) console.log(`  ${brl(out.minted.amount)} de teste para o doador ${doador.publicKey()}  ${txLink(out.minted.hash)}`);
  if ("refused" in out) {
    const left = out.minted
      ? `Os ${brl(out.minted.amount)} de teste emitidos ficaram com o doador; nada foi doado.`
      : "Nada foi emitido nem transferido.";
    console.error(`✗ Campanha ${CAMPAIGN}: ${out.refused}. ${left}`);
    process.exit(2);
  }
  if (out.note) console.log(`  ${brl(AMOUNT)} pedidos, ${brl(out.donated)} doados: ${out.note}.`);
  const s = await stats();
  console.log(`✓ ${brl(out.donated)} doados para a campanha ${CAMPAIGN}; saldo dela agora ${brl(s.balance)}  ${txLink(out.hash)}`);
} catch (e) {
  if (e instanceof ContractCallError) {
    console.error(`✗ Recusado pelo contrato: ${e.errorName} (#${e.code}). Nada foi transferido.`);
    process.exit(2);
  }
  throw e;
}
process.exit(0);

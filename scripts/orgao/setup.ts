// Órgão: cadastra as famílias da campanha (o contrato monta a árvore Merkle),
// abre a campanha (o contrato calcula a raiz) e doa o que falta para pagar todas.
// Pode rodar de novo: retoma de onde parou.
//
//   npm run orgao:setup -- [--campaign 1] [--families 64] [--days 60] [--minutes N] [--batch 32] [--amount 500]
//
// --days: prazo de saque a partir de agora. --minutes: prazo curto, em minutos
// (para ensaiar a devolução da sobra com `npm run orgao:reclaim`). --amount: valor
// por família, em BRLt inteiros (padrão 500; a campanha do site usa 10).
import { Keypair } from "@stellar/stellar-sdk";
import { DEMO_AMOUNT, type CampaignStats } from "../lib/aid-types.ts";
import { intFlag, positiveIntFlag } from "../lib/args.ts";
import { commitmentsOf } from "../lib/commitments.ts";
import { hasFamilies, loadFamilies, newFamily, saveFamilies, type Family } from "../lib/family.ts";
import { recipientHashOf, scopeOf } from "../lib/field.ts";
import { campaignState, missingFunds } from "../lib/funding.ts";
import { openCampaignChecked, rootMatchesCommitments, sameCommitments } from "../lib/open-campaign.ts";
import {
  brl,
  clientFor,
  ContractCallError,
  contractId,
  identity,
  invoke,
  keypairOf,
  ledgerTime,
  read,
  txLink,
} from "../lib/stellar.ts";
import { buildTree } from "../lib/tree.ts";

// --families e --batch valem pelo menos 1, conferidos antes de qualquer leitura ou envio:
// com --batch 0 o laço do cadastro não andaria (enroll vazio a cada volta, cobrando
// taxa), e com --families 0 a lista vazia ficaria salva em .secrets/ para as próximas execuções.
const CAMPAIGN = intFlag("campaign", 1);
const COUNT = positiveIntFlag("families", 64);
const DAYS = intFlag("days", 60);
const MINUTES = intFlag("minutes", 0);
const BATCH = positiveIntFlag("batch", 32);
const AMOUNT = BigInt(positiveIntFlag("amount", Number(DEMO_AMOUNT / 10_000_000n))) * 10_000_000n;

const orgao = keypairOf(identity("orgao"));
const aidId = contractId("aid");
const aid = await clientFor("aid", orgao);
const token = await clientFor("token", orgao);
const hex16 = (x: bigint) => x.toString(16).padStart(64, "0").slice(0, 16);
console.log(`Órgão ${orgao.publicKey()}\nContrato aid ${aidId}\nCampanha ${CAMPAIGN}\n`);

// 0. A identidade precisa ser a admin do aid implantado. Num clone, o
// caatinga.artifacts.json ainda aponta para os contratos do autor.
const admin = await read<string>(aid, "admin");
if (admin !== orgao.publicKey()) {
  throw new Error(
    `a identidade ${identity("orgao")} não é a admin do aid ${aidId} (admin: ${admin}). ` +
      "Implante os seus contratos com `npx ctg deploy --network testnet --source orgao --force`.",
  );
}

// 1. O contrato implantado calcula escopo e destinatário igual aos scripts.
const probe = Keypair.random().publicKey();
const scopeOnChain = await read<bigint>(aid, "scope_of", { campaign_id: CAMPAIGN });
const recipientOnChain = await read<bigint>(aid, "recipient_hash_of", { recipient: probe });
if (scopeOnChain !== scopeOf(aidId, CAMPAIGN) || recipientOnChain !== recipientHashOf(probe)) {
  throw new Error("scope_of ou recipient_hash_of on-chain divergem de scripts/lib/field.ts");
}
console.log("✓ scope_of e recipient_hash_of on-chain batem com os scripts");

async function stats(): Promise<CampaignStats | undefined> {
  try {
    return await read<CampaignStats>(aid, "stats", { campaign_id: CAMPAIGN });
  } catch (e) {
    if (e instanceof ContractCallError && e.errorName === "CampaignNotFound") return undefined;
    throw e;
  }
}

if (!(await stats())) {
  // 2. Famílias: segredos ficam em .secrets/, só os compromissos vão para a rede.
  let families: Family[];
  if (hasFamilies(CAMPAIGN)) {
    families = loadFamilies(CAMPAIGN);
    console.log(`✓ ${families.length} famílias já geradas em .secrets/`);
  } else {
    families = [];
    for (let i = 0; i < COUNT; i++) families.push(await newFamily());
    saveFamilies(CAMPAIGN, families);
    console.log(`✓ ${COUNT} famílias geradas (segredos em .secrets/families-campaign-${CAMPAIGN}.json)`);
  }
  const commitments = families.map((f) => f.commitment);

  // 3. Cadastro em lotes; o contrato põe cada compromisso na árvore e recusa repetidos.
  // Retoma o que já estiver on-chain.
  const onChain = await commitmentsOf(aid, CAMPAIGN);
  if (onChain.some((c, i) => c !== commitments[i])) {
    throw new Error("os compromissos on-chain não são os das famílias salvas em .secrets/");
  }
  for (let i = onChain.length; i < commitments.length; i += BATCH) {
    const batch = commitments.slice(i, i + BATCH);
    const { result, hash } = await invoke<number>(aid, "enroll", { campaign_id: CAMPAIGN, commitments: batch });
    console.log(`✓ enroll: ${result} famílias cadastradas  ${txLink(hash)}`);
  }

  // 4. Abre a campanha: o contrato calcula a raiz. Antes de enviar, a simulação tem de
  // dar a raiz da árvore que as famílias montam (scripts/lib/tree.ts); se não der, nada
  // é enviado. O prazo conta a partir do horário do ledger, o relógio do contrato.
  const claimUntil = (await ledgerTime()) + BigInt(MINUTES > 0 ? MINUTES * 60 : DAYS * 86_400);
  const expected = (await buildTree(commitments)).root;
  const { hash } = await openCampaignChecked(
    { campaign_id: CAMPAIGN, amount: AMOUNT, claim_until: claimUntil },
    expected,
    (args) => read<bigint>(aid, "open_campaign", args),
    (args) => invoke<bigint>(aid, "open_campaign", args),
  );
  console.log(`✓ campanha aberta; raiz calculada pelo contrato ${hex16(expected)}..., igual à da árvore das famílias`);
  console.log(`  ${txLink(hash)}`);
} else {
  // Retomada com a campanha já aberta: confere a raiz gravada contra a árvore dos
  // compromissos publicados e estes contra as famílias salvas em .secrets/, se houver.
  const opened = (await stats())!;
  const onChain = await commitmentsOf(aid, CAMPAIGN);
  if (!(await rootMatchesCommitments(opened.root, onChain))) {
    throw new Error("a raiz gravada na campanha não é a da árvore dos compromissos publicados");
  }
  if (hasFamilies(CAMPAIGN)) {
    const saved = loadFamilies(CAMPAIGN).map((f) => f.commitment);
    if (!sameCommitments(saved, onChain)) {
      throw new Error("os compromissos on-chain não são os das famílias salvas em .secrets/");
    }
  }
  console.log(`✓ campanha já aberta; raiz ${hex16(BigInt(opened.root))}..., a da árvore dos ${onChain.length} compromissos publicados`);
}

// 5. O órgão doa o que falta para a campanha pagar todas as famílias que ainda não sacaram.
let s = (await stats())!;
const missing = missingFunds(s, await ledgerTime());
if (missing > 0n) {
  const have = await read<bigint>(token, "balance", { id: orgao.publicKey() });
  if (have < missing) {
    const { hash } = await invoke(token, "mint", { to: orgao.publicKey(), amount: missing - have });
    console.log(`✓ órgão emitiu ${brl(missing - have)} de teste para si  ${txLink(hash)}`);
  }
  const { hash } = await invoke(aid, "fund", { campaign_id: CAMPAIGN, from: orgao.publicKey(), amount: missing });
  console.log(`✓ órgão doou ${brl(missing)} para a campanha ${CAMPAIGN}  ${txLink(hash)}`);
  s = (await stats())!;
}

console.log(
  `\nCampanha ${CAMPAIGN}: ${s.enrolled} famílias, ${brl(s.amount)} cada, ${s.claimed} saques, ` +
    `${brl(s.paid)} pagos, saldo ${brl(s.balance)}, ${campaignState(s, await ledgerTime())}, ` +
    `saque até ${new Date(Number(s.claim_until) * 1000).toISOString()}`,
);

// Órgão: cadastra as famílias da campanha, publica a raiz, abre a campanha e
// garante saldo no pool. Pode rodar de novo: retoma de onde parou.
//
//   npm run orgao:setup -- [--campaign 1] [--families 64] [--scan 16]
//
// --scan: o pool é um saldo só para todas as campanhas, então o financiamento
// soma o que as campanhas abertas 1..N ainda devem.
import { Keypair } from "@stellar/stellar-sdk";
import { DEMO_AMOUNT, type CampaignStats } from "../lib/aid-types.ts";
import { intFlag } from "../lib/args.ts";
import { hasFamilies, loadFamilies, newFamily, saveFamilies, type Family } from "../lib/family.ts";
import { outstanding } from "../lib/funding.ts";
import { recipientHashOf, scopeOf } from "../lib/field.ts";
import {
  brl,
  clientFor,
  ContractCallError,
  contractId,
  identity,
  invoke,
  keypairOf,
  read,
  txLink,
} from "../lib/stellar.ts";
import { buildTree } from "../lib/tree.ts";

const CAMPAIGN = intFlag("campaign", 1);
const COUNT = intFlag("families", 64);
const SCAN = Math.max(intFlag("scan", 16), CAMPAIGN);
const BATCH = 16;

const orgao = keypairOf(identity("orgao"));
const aidId = contractId("aid");
const aid = await clientFor("aid", orgao);
const token = await clientFor("token", orgao);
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

async function statsOf(id: number): Promise<CampaignStats | undefined> {
  try {
    return await read<CampaignStats>(aid, "stats", { campaign_id: id });
  } catch (e) {
    if (e instanceof ContractCallError && e.errorName === "CampaignNotFound") return undefined;
    throw e;
  }
}
const stats = () => statsOf(CAMPAIGN);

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

  // 3. Cadastro em lotes, retomando o que já estiver on-chain.
  const onChain = (await read<bigint[]>(aid, "commitments", { campaign_id: CAMPAIGN })).map(BigInt);
  if (onChain.some((c, i) => c !== commitments[i])) {
    throw new Error("os compromissos on-chain não são os das famílias salvas em .secrets/");
  }
  for (let i = onChain.length; i < commitments.length; i += BATCH) {
    const batch = commitments.slice(i, i + BATCH);
    const { result, hash } = await invoke<number>(aid, "enroll", { campaign_id: CAMPAIGN, commitments: batch });
    console.log(`✓ enroll: ${result} famílias cadastradas  ${txLink(hash)}`);
  }

  // 4. Abre a campanha com a raiz da árvore e o valor por família.
  const { root } = await buildTree(commitments);
  const { hash } = await invoke(aid, "open_campaign", { campaign_id: CAMPAIGN, root, amount: DEMO_AMOUNT });
  console.log(`✓ campanha aberta, raiz ${root.toString(16).padStart(64, "0").slice(0, 16)}...  ${txLink(hash)}`);
}

// 5. Pool com saldo para todas as famílias que ainda não sacaram, em todas as
// campanhas abertas: o contrato guarda um saldo só para todas elas.
const campaigns: CampaignStats[] = [];
for (let id = 1; id <= SCAN; id++) {
  const c = await statsOf(id);
  if (c) campaigns.push(c);
}
const needed = outstanding(campaigns);
const balance = await read<bigint>(token, "balance", { id: aidId });
if (balance < needed) {
  const { hash } = await invoke(token, "mint", { to: aidId, amount: needed - balance });
  console.log(`✓ pool financiado com ${brl(needed - balance)}  ${txLink(hash)}`);
}

const s = (await stats())!;
console.log(
  `\nCampanha ${CAMPAIGN}: ${s.enrolled} famílias, ${brl(s.amount)} cada, ${s.claimed} saques, ` +
    `${brl(s.paid)} pagos, pool com ${brl(await read<bigint>(token, "balance", { id: aidId }))}, ` +
    `${s.open ? "aberta" : "fechada"}`,
);

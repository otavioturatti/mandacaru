// Órgão (v3): monta a demonstração na testnet, na ordem que importa para as raízes.
//   1. cadastra o lote 1 de famílias no cadastro único (o contrato monta a árvore);
//   2. abre a campanha 1 (Enchente RS) e a 2 (Seca no sertão) com os critérios delas;
//   3. cadastra o lote 2 (essas famílias não entram nas campanhas 1 e 2);
//   4. abre a campanha 3 (Reconstrução RS), que já vê os dois lotes;
//   com --site, ainda 5. cadastra as 100 famílias do site e 6. abre a campanha 4.
// As famílias do site têm os segredos publicados (web/public/demo/v3/). Como o cadastro só
// cresce, depois delas toda campanha deste aid teria essas folhas na raiz: --site exige
// --demonstracao, e nenhuma campanha abre com folhas públicas na raiz sem ele
// (scripts/lib/open-campaign-v3.ts). Um aid com o lote do site é só de demonstração.
// Em cada campanha, o órgão doa o que falta para pagar o teto de saques (com --no-fund,
// não doa: um doador pode doar antes, e a próxima rodada completa). Pode rodar de novo:
// retoma de onde parou e confere o que já está na rede.
//
//   npm run orgao:setup -- [--site --demonstracao] [--no-fund] [--days 60] [--batch 32]
//
// Campanhas e lotes: scripts/lib/demo-v3.ts. Segredos: .secrets/registry-v3.json.
import { Keypair } from "@stellar/stellar-sdk";
import type { CampaignStatsV3, RegistryStats } from "../lib/aid-types.ts";
import { intFlag, positiveIntFlag } from "../lib/args.ts";
import { CAMPAIGNS, eligibleCount, LOTE_ATTRIBUTES, LOTES, municipioName, reais, type CampaignDef, type LoteName } from "../lib/demo-v3.ts";
import { recipientHashOf, scopeOf } from "../lib/field.ts";
import { campaignState, missingFunds } from "../lib/funding.ts";
import { openCampaignCheckedV3, openingProblems, type OpenArgsV3 } from "../lib/open-campaign-v3.ts";
import { criteriaHashOf, newRegistryFamily } from "../lib/registry.ts";
import { publicDemoLeaves } from "../lib/public-leaves.ts";
import { isPrefixOf, leavesOf, loadRegistry, registryFile, saveRegistry, type StoredFamily } from "../lib/registry-store.ts";
import { brl, clientFor, ContractCallError, contractId, identity, invoke, keypairOf, ledgerTime, read, txLink } from "../lib/stellar.ts";
import { buildTree } from "../lib/tree.ts";

const SITE = process.argv.includes("--site");
const NO_FUND = process.argv.includes("--no-fund");
const DEMONSTRACAO = process.argv.includes("--demonstracao");
const DAYS = intFlag("days", 0);
const BATCH = positiveIntFlag("batch", 32);

if (SITE && !DEMONSTRACAO) {
  throw new Error(
    "--site cadastra 100 famílias com os segredos publicados: depois disso, toda campanha deste aid teria " +
      "essas folhas na raiz. Use --site --demonstracao, e só num aid de demonstração",
  );
}

const orgao = keypairOf(identity("orgao"));
const aidId = contractId("aid");
const aid = await clientFor("aid", orgao);
const token = await clientFor("token", orgao);
const hex16 = (x: bigint) => BigInt(x).toString(16).padStart(64, "0").slice(0, 16);
console.log(`Órgão ${orgao.publicKey()}\nContrato aid ${aidId}\n`);

// 0. A identidade precisa ser a admin do aid implantado.
const admin = await read<string>(aid, "admin");
if (admin !== orgao.publicKey()) {
  throw new Error(
    `a identidade ${identity("orgao")} não é a admin do aid ${aidId} (admin: ${admin}). ` +
      "Implante os seus contratos com `npx ctg deploy --network testnet --source <identidade> --force`.",
  );
}

// 1. O contrato implantado calcula escopo e destinatário igual aos scripts.
const probe = Keypair.random().publicKey();
if (
  (await read<bigint>(aid, "scope_of", { campaign_id: 1 })) !== scopeOf(aidId, 1) ||
  (await read<bigint>(aid, "recipient_hash_of", { recipient: probe })) !== recipientHashOf(probe)
) {
  throw new Error("scope_of ou recipient_hash_of on-chain divergem de scripts/lib/field.ts");
}
console.log("✓ scope_of e recipient_hash_of on-chain batem com os scripts");

async function stats(id: number): Promise<CampaignStatsV3 | undefined> {
  try {
    return await read<CampaignStatsV3>(aid, "stats", { campaign_id: id });
  } catch (e) {
    if (e instanceof ContractCallError && e.errorName === "CampaignNotFound") return undefined;
    throw e;
  }
}

/** Famílias salvas dos lotes até `last`, inclusive, na ordem do cadastro. */
function savedUpTo(registry: StoredFamily[], last: LoteName): StoredFamily[] {
  const lotes = LOTES.slice(0, LOTES.indexOf(last) + 1);
  const out = registry.filter((f) => lotes.includes(f.lote));
  if (!isPrefixOf(out.map((f) => f.leaf), registry.map((f) => f.leaf))) {
    throw new Error(`${registryFile()} tem os lotes fora de ordem`);
  }
  return out;
}

/** Gera (se ainda não existem) e cadastra na rede as famílias do lote, em lotes de BATCH. */
async function enrollLote(lote: LoteName): Promise<void> {
  let registry = loadRegistry();
  if (!registry.some((f) => f.lote === lote)) {
    const previous = LOTES.slice(0, LOTES.indexOf(lote));
    const missing = previous.filter((l) => !registry.some((f) => f.lote === l));
    if (missing.length > 0) throw new Error(`gere antes os lotes ${missing.join(", ")}`);
    for (const attrs of LOTE_ATTRIBUTES[lote]) registry.push({ ...(await newRegistryFamily(attrs)), lote });
    saveRegistry(registry);
    console.log(`✓ ${LOTE_ATTRIBUTES[lote].length} famílias do ${lote} geradas (segredos em ${registryFile()})`);
  }
  registry = loadRegistry();
  const wanted = savedUpTo(registry, lote).map((f) => f.leaf);
  const onChain = await leavesOf(aid);
  if (!isPrefixOf(onChain, registry.map((f) => f.leaf))) {
    throw new Error("as folhas on-chain não são, na mesma ordem, as das famílias salvas em .secrets/");
  }
  if (onChain.length >= wanted.length) {
    console.log(`✓ ${lote}: já cadastrado (${onChain.length} famílias no cadastro)`);
    return;
  }
  for (let i = onChain.length; i < wanted.length; i += BATCH) {
    const batch = wanted.slice(i, Math.min(i + BATCH, wanted.length));
    const { result, hash } = await invoke<number>(aid, "enroll", { leaves: batch });
    console.log(`✓ enroll (${lote}): ${result} famílias no cadastro  ${txLink(hash)}`);
  }
}

/** Abre a campanha (se ainda não abriu), conferindo raiz, total e critérios, e a financia. */
async function openCampaign(c: CampaignDef): Promise<void> {
  const registry = loadRegistry();
  const atOpening = savedUpTo(registry, c.after);
  const criteria = { municipios: [...c.municipios], rendaMax: c.rendaMax };
  const expected = {
    root: (await buildTree(atOpening.map((f) => f.leaf))).root,
    enrolled: atOpening.length,
    criteriaHash: await criteriaHashOf(criteria),
  };
  const maxClaims = eligibleCount(atOpening, criteria);
  const amount = BigInt(c.amount) * 10_000_000n;
  let s = await stats(c.id);
  if (!s) {
    // Os números das campanhas são sequenciais: a auditoria e o site:credentials:v3 acham
    // as campanhas de 1 até a primeira que não existe (existingCampaigns, public-leaves.ts).
    if (c.id > 1 && !(await stats(c.id - 1))) {
      throw new Error(`a campanha ${c.id} só abre depois da ${c.id - 1}: os números das campanhas são sequenciais. Nada foi enviado`);
    }
    const registryNow = await read<RegistryStats>(aid, "registry_stats");
    if (registryNow.enrolled !== atOpening.length) {
      throw new Error(
        `a campanha ${c.id} abre com ${atOpening.length} famílias (até o ${c.after}), mas o cadastro tem ${registryNow.enrolled}`,
      );
    }
    const days = DAYS > 0 ? DAYS : c.days;
    const args: OpenArgsV3 = {
      campaign_id: c.id,
      amount,
      claim_until: (await ledgerTime()) + BigInt(days * 86_400),
      max_claims: maxClaims,
      municipios: [...c.municipios],
      renda_max: c.rendaMax,
    };
    const guard = {
      leavesAtOpening: atOpening.map((f) => f.leaf),
      publicLeaves: publicDemoLeaves(registry),
      demonstracao: DEMONSTRACAO,
    };
    const { hash } = await openCampaignCheckedV3(
      args,
      expected,
      guard,
      (a) => read<CampaignStatsV3>(aid, "open_campaign", a),
      (a) => invoke<CampaignStatsV3>(aid, "open_campaign", a),
    );
    console.log(`✓ campanha ${c.id} "${c.nome}" aberta  ${txLink(hash)}`);
    s = (await stats(c.id))!;
  } else {
    const problems = openingProblems(s, { ...s, campaign_id: c.id, municipios: [...c.municipios], renda_max: c.rendaMax, max_claims: maxClaims }, expected);
    if (problems.length > 0) throw new Error(`a campanha ${c.id} já aberta diverge do esperado: ${problems.join("; ")}`);
    console.log(`✓ campanha ${c.id} "${c.nome}" já aberta`);
  }
  console.log(
    `  ${c.municipios.map(municipioName).join(", ")}; renda até ${reais(c.rendaMax)} por pessoa\n` +
      `  raiz ${hex16(s.root)}... (${s.enrolled} famílias no cadastro na abertura), critérios ${hex16(s.criteria_hash)}..., ` +
      `teto ${s.max_claims} saques de ${brl(s.amount)}`,
  );

  const missing = missingFunds(s, await ledgerTime());
  if (missing > 0n && NO_FUND) console.log(`  faltam ${brl(missing)} para o teto; --no-fund: o órgão não doa agora`);
  if (missing > 0n && !NO_FUND) {
    const have = await read<bigint>(token, "balance", { id: orgao.publicKey() });
    if (have < missing) {
      const { hash } = await invoke(token, "mint", { to: orgao.publicKey(), amount: missing - have });
      console.log(`✓ órgão emitiu ${brl(missing - have)} de teste para si  ${txLink(hash)}`);
    }
    const { hash } = await invoke(aid, "fund", { campaign_id: c.id, from: orgao.publicKey(), amount: missing });
    console.log(`✓ órgão doou ${brl(missing)} para a campanha ${c.id}  ${txLink(hash)}`);
    s = (await stats(c.id))!;
  }
  console.log(`  saldo ${brl(s.balance)}, ${s.claimed} saques, ${campaignState(s, await ledgerTime())}, saque até ${new Date(Number(s.claim_until) * 1000).toISOString()}\n`);
}

const steps: Array<LoteName | CampaignDef> = [];
for (const lote of LOTES) {
  if (lote === "site" && !SITE) break;
  steps.push(lote);
  for (const c of CAMPAIGNS) if (c.after === lote) steps.push(c);
}
for (const step of steps) {
  if (typeof step === "string") await enrollLote(step);
  else await openCampaign(step);
}
const r = await read<RegistryStats>(aid, "registry_stats");
console.log(`Cadastro único: ${r.enrolled} famílias, raiz atual ${hex16(r.root)}...`);
process.exit(0);

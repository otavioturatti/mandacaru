// Publica as credenciais de demonstração da campanha do site da v3 em web/public/demo/v3/.
//
//   npm run site:credentials:v3 -- [--spent <pacote de um saque já feito>]
//
// É a única exceção ao sigilo das famílias, e vale só para o lote "site" do cadastro único
// (as 100 famílias sintéticas de scripts/lib/demo-v3.ts), cadastrado depois da abertura das
// campanhas 1 a 3: os segredos delas só valem na campanha do site, a 4, aberta depois. As
// famílias dos lotes 1 e 2 nunca saem de .secrets/.
//
// O arquivo traz tudo o que o navegador precisa para provar sem ler .secrets/: os contratos,
// a campanha (municípios na ordem gravada, renda máxima, hash dos critérios, raiz e total
// do cadastro na abertura), as folhas do cadastro até a abertura (para montar a árvore; o
// site pode conferir com `leaves` on-chain) e, de cada família, os segredos, o município, a
// renda e se ela se encaixa na campanha. Antes de gravar, confere tudo contra o contrato.
//
// Com --spent, grava também web/public/demo/v3/saque-ja-feito.json: o pacote de um saque
// já feito na campanha (sem segredo nenhum), para a fraude de repetir o saque.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { CampaignStatsV3 } from "../lib/aid-types.ts";
import { flag } from "../lib/args.ts";
import { readClaimPackage } from "../lib/claim-package.ts";
import { campaignDef, MUNICIPIOS, municipioName } from "../lib/demo-v3.ts";
import { recipientHashOf, scopeOf } from "../lib/field.ts";
import { criteriaHashOf, fitsCriteria, PUBLIC_SIGNAL_ORDER_V3 } from "../lib/registry.ts";
import { isPrefixOf, leavesOf, loadRegistry } from "../lib/registry-store.ts";
import { brl, clientFor, contractId, NETWORK, read } from "../lib/stellar.ts";
import { buildTree } from "../lib/tree.ts";

const SITE_CAMPAIGN = 4;
const def = campaignDef(SITE_CAMPAIGN);
const aidId = contractId("aid");
const aid = await clientFor("aid");
const s = await read<CampaignStatsV3>(aid, "stats", { campaign_id: SITE_CAMPAIGN });
const leaves = await leavesOf(aid);
const atOpening = leaves.slice(0, s.enrolled);
const registry = loadRegistry();
const site = registry.filter((f) => f.lote === "site");
const criteria = { municipios: s.municipios.map(Number), rendaMax: Number(s.renda_max) };

// Conferências antes de publicar qualquer coisa.
if (site.length === 0) throw new Error("o lote do site ainda não foi gerado (npm run orgao:setup -- --site)");
if (!isPrefixOf(registry.map((f) => f.leaf), leaves) || registry.length !== leaves.length) {
  throw new Error("as famílias salvas não são, na mesma ordem, o cadastro publicado no contrato");
}
if (!site.every((f) => atOpening.includes(f.leaf))) throw new Error(`há família do site fora da raiz da campanha ${SITE_CAMPAIGN}`);
if ((await buildTree(atOpening)).root !== BigInt(s.root)) throw new Error("a raiz gravada não é a das folhas publicadas na abertura");
if ((await criteriaHashOf(criteria)) !== BigInt(s.criteria_hash)) throw new Error("o hash dos critérios gravado não confere");
if (criteria.municipios.join() !== def.municipios.join() || criteria.rendaMax !== def.rendaMax) {
  throw new Error(`a campanha ${SITE_CAMPAIGN} on-chain não tem os critérios de scripts/lib/demo-v3.ts`);
}
// Nenhuma família do site pode estar nas campanhas 1 a 3 (os segredos dela ficam públicos).
for (let id = 1; id < SITE_CAMPAIGN; id++) {
  const other = await read<CampaignStatsV3>(aid, "stats", { campaign_id: id });
  if (site.some((f) => leaves.slice(0, other.enrolled).includes(f.leaf))) {
    throw new Error(`há família do site na raiz da campanha ${id}: os segredos dela não podem ser publicados`);
  }
}

const nome = (code: number) => Object.values(MUNICIPIOS).find((m) => m.code === code)?.nome ?? String(code);
const uf = (code: number) => Object.values(MUNICIPIOS).find((m) => m.code === code)?.uf ?? "";
const eligible = site.filter((f) => fitsCriteria(f, criteria)).length;

const file = {
  aviso:
    `CREDENCIAIS DE DEMONSTRAÇÃO, públicas de propósito. Valem só para a campanha ${SITE_CAMPAIGN} do aid ` +
    `${aidId} (v3) na testnet da Stellar, com dinheiro de teste. Município e renda são sintéticos. Numa ` +
    "campanha de verdade, os segredos de cada família ficam só com ela, e município e renda só com ela e o órgão.",
  notice:
    `DEMO CREDENTIALS, public on purpose. They only work for campaign ${SITE_CAMPAIGN} of aid ${aidId} (v3) on the ` +
    "Stellar testnet, with test money. Municipality and income are synthetic. In a real campaign, each family's " +
    "secrets stay with that family, and municipality and income stay with the family and the agency.",
  version: 3,
  network: NETWORK.name,
  rpc_url: NETWORK.rpcUrl,
  network_passphrase: NETWORK.networkPassphrase,
  contracts: { aid: aidId, verifier: contractId("verifier"), token: contractId("token") },
  formulas: {
    family_commit: "P2(nullifierKey, secret)",
    attrs: "P2(municipio, renda)",
    leaf: "P2(familyCommit, attrs)",
    criteria_hash: "P2(raiz da árvore de 8 folhas sobre os municípios, completada repetindo o último; rendaMax)",
    nullifier_hash: "P2(nullifierKey, scope)",
    scope: "aid.scope_of(campaign_id)",
    recipient_hash: "aid.recipient_hash_of(recipient)",
    public_signals: [...PUBLIC_SIGNAL_ORDER_V3],
    tree_depth: 16,
  },
  campaign: {
    campaign_id: SITE_CAMPAIGN,
    name: def.nome,
    amount_per_family: brl(BigInt(s.amount)),
    amount_stroops: BigInt(s.amount).toString(),
    claim_until: Number(s.claim_until),
    claim_until_iso: new Date(Number(s.claim_until) * 1000).toISOString(),
    max_claims: s.max_claims,
    municipios: criteria.municipios.map((code) => ({ code, nome: nome(code), uf: uf(code) })),
    renda_max_centavos: criteria.rendaMax,
    criteria_hash: BigInt(s.criteria_hash).toString(),
    root: BigInt(s.root).toString(),
    enrolled_at_opening: s.enrolled,
    scope: scopeOf(aidId, SITE_CAMPAIGN).toString(),
  },
  leaves_at_opening: atOpening.map(String),
  generated_by: "npm run orgao:setup -- --site (scripts/lib/demo-v3.ts) e npm run site:credentials:v3",
  eligible_families: eligible,
  credentials: site.map((f) => ({
    family: registry.indexOf(f) + 1,
    leaf_index: atOpening.indexOf(f.leaf),
    nullifierKey: f.nullifierKey.toString(),
    secret: f.secret.toString(),
    commitment: f.commitment.toString(),
    municipio: f.municipio,
    municipio_nome: `${nome(f.municipio)}/${uf(f.municipio)}`,
    renda_centavos: f.renda,
    attrs: f.attrs.toString(),
    leaf: f.leaf.toString(),
    eligible: fitsCriteria(f, criteria),
    why_not:
      fitsCriteria(f, criteria)
        ? undefined
        : criteria.municipios.includes(f.municipio)
          ? "renda acima do limite da campanha"
          : `município (${municipioName(f.municipio)}) fora da lista da campanha`,
  })),
};

const dir = join("web", "public", "demo", "v3");
mkdirSync(dir, { recursive: true });
const out = join(dir, `credenciais-campanha-${SITE_CAMPAIGN}.json`);
writeFileSync(out, JSON.stringify(file, null, 2) + "\n");
console.log(`✓ ${site.length} credenciais (${eligible} elegíveis) da campanha ${SITE_CAMPAIGN} em ${out}`);
console.log("  conferidos contra o contrato: cadastro na mesma ordem, raiz da abertura, critérios, e nenhuma família do site nas campanhas 1 a 3");

const spent = flag("spent");
if (spent) {
  const pkg = readClaimPackage(spent);
  if (pkg.campaign_id !== SITE_CAMPAIGN) throw new Error(`o pacote é da campanha ${pkg.campaign_id}, não da ${SITE_CAMPAIGN}`);
  const isSpent = await read<boolean>(aid, "is_spent", { campaign_id: SITE_CAMPAIGN, nullifier_hash: BigInt(pkg.nullifier_hash) });
  if (!isSpent) throw new Error("esse pacote ainda não foi sacado: publique só um saque já feito");
  const hash = flag("hash");
  const spentFile = {
    aviso: "Pacote de um saque já feito na campanha de demonstração da v3: o que foi na transação, sem segredo nenhum.",
    notice: "Package of a claim already made in the v3 demo campaign: what went in the transaction, no secret at all.",
    ...(hash ? { hash } : {}),
    recipient_hash: recipientHashOf(pkg.recipient).toString(),
    package: pkg,
  };
  const spentOut = join(dir, "saque-ja-feito.json");
  writeFileSync(spentOut, JSON.stringify(spentFile, null, 2) + "\n");
  console.log(`✓ pacote de um saque já feito em ${spentOut}`);
}
process.exit(0);

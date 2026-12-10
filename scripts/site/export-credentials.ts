// Publica as credenciais de demonstração da campanha 4 da v2 (o site até 10/12/2026) em
// web/public/demo/. As da v3, que o site usa agora, saem de export-credentials-v3.ts.
//
//   npm run site:credentials
//
// É a única exceção ao sigilo das famílias, e vale só para a campanha de demonstração
// da v2 (a 4 do aid v2), aberta com 100 famílias sintéticas por
// `npm run orgao:setup -- --campaign 4 --families 100 --days 60 --amount 10`.
// Qualquer outra campanha é recusada: as famílias das campanhas 1 a 3 nunca saem de .secrets/.
// Antes de gravar, confere que os compromissos salvos são, na mesma ordem, a lista
// publicada no contrato, e que a raiz gravada é a da árvore deles.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { CampaignStats } from "../lib/aid-types.ts";
import { intFlag } from "../lib/args.ts";
import { loadFamilies } from "../lib/family.ts";
import { rootMatchesCommitments, sameCommitments } from "../lib/open-campaign.ts";
import { readCommitments } from "../lib/shared/commitments.ts";
import { brl, clientAt, read } from "../lib/shared/stellar.ts";

/** O aid v2 da testnet (docs/DEMO_TXS.md, "Versão 2"), o da campanha 4 do site antigo. */
const CONTRACTS = { aid: "CCRAI5HHNRTMWBTL4WZIXAO7LAWXITYBCIBFAPUNJVNCEC47SIANDT6J" } as const;
const DEMO_CAMPAIGN = 4;
const DEMO_CREDENTIALS_FILE = `credenciais-campanha-${DEMO_CAMPAIGN}.json`;

/** O arquivo da v2: só os segredos e o compromisso de cada família. */
type DemoCredentialsFile = {
  aviso: string;
  notice: string;
  network: "testnet";
  aid: string;
  campaign_id: number;
  amount_per_family: string;
  generated_by: string;
  credentials: { family: number; nullifierKey: string; secret: string; commitment: string }[];
};

const campaign = intFlag("campaign", DEMO_CAMPAIGN);
if (campaign !== DEMO_CAMPAIGN) {
  throw new Error(
    `só a campanha ${DEMO_CAMPAIGN}, a de demonstração do site, pode ter as credenciais publicadas; ` +
      `as famílias da campanha ${campaign} ficam em .secrets/`,
  );
}

const families = loadFamilies(campaign);
const aid = await clientAt(CONTRACTS.aid);
const onChain = await readCommitments((page) => read<bigint[]>(aid, "commitments", { campaign_id: campaign, page }));
const stats = await read<CampaignStats>(aid, "stats", { campaign_id: campaign });
if (!sameCommitments(families.map((f) => f.commitment), onChain)) {
  throw new Error("as famílias salvas não são, na mesma ordem, a lista publicada no contrato");
}
if (!(await rootMatchesCommitments(BigInt(stats.root), onChain))) {
  throw new Error("a raiz gravada na campanha não é a da árvore dos compromissos publicados");
}

const file: DemoCredentialsFile = {
  aviso:
    `CREDENCIAIS DE DEMONSTRAÇÃO, públicas de propósito. Valem só para a campanha ${campaign} do aid ` +
    `${CONTRACTS.aid} na testnet da Stellar, com dinheiro de teste. Numa campanha de verdade, os segredos ` +
    "de cada família ficam só com ela.",
  notice:
    `DEMO CREDENTIALS, public on purpose. They only work for campaign ${campaign} of aid ${CONTRACTS.aid} ` +
    "on the Stellar testnet, with test money. In a real campaign, each family's secrets stay with that family.",
  network: "testnet",
  aid: CONTRACTS.aid,
  campaign_id: campaign,
  amount_per_family: brl(BigInt(stats.amount)),
  generated_by: `npm run orgao:setup -- --campaign ${campaign} --families ${families.length} --days 60 --amount 10 (scripts/lib/family.ts)`,
  credentials: families.map((f, i) => ({
    family: i + 1,
    nullifierKey: f.nullifierKey.toString(),
    secret: f.secret.toString(),
    commitment: f.commitment.toString(),
  })),
};

const dir = join("web", "public", "demo");
mkdirSync(dir, { recursive: true });
const out = join(dir, DEMO_CREDENTIALS_FILE);
writeFileSync(out, JSON.stringify(file, null, 2) + "\n");
console.log(`✓ ${families.length} credenciais de demonstração da campanha ${campaign} em ${out}`);
console.log(`  a lista publicada no contrato é a mesma, na mesma ordem, e a raiz gravada é a da árvore dela`);

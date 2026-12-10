// Ataque: família cadastrada depois da abertura tenta sacar na campanha antiga. Ela está
// no cadastro único e se encaixa nos critérios da campanha, mas a raiz gravada na
// abertura não tem a folha dela. O script da família (familia:prove) para antes de provar;
// aqui a prova é gerada à força com a raiz do cadastro de agora (que tem a folha dela),
// e o contrato, que confere a prova contra a raiz da campanha, recusa com InvalidProof (#8).
// Só simulação, nada é enviado.
//
//   npm run attack:late-family -- [--campaign 1] [--family N]
import { Keypair } from "@stellar/stellar-sdk";
import type { CampaignStatsV3 } from "../lib/aid-types.ts";
import { intFlag } from "../lib/args.ts";
import { refusedAsLateFamily } from "../lib/attack-verdicts.ts";
import { claimArgs } from "../lib/claim-package.ts";
import { municipioName, reais } from "../lib/demo-v3.ts";
import { recipientHashOf, scopeOf } from "../lib/field.ts";
import { makeClaim } from "../lib/make-claim.ts";
import { fitsCriteria, proveRegistryClaim } from "../lib/registry.ts";
import { leavesOf, loadRegistry } from "../lib/registry-store.ts";
import { claimPackage } from "../lib/shared/claim.ts";
import { clientFor, contractId, read } from "../lib/stellar.ts";
import { buildTree } from "../lib/tree.ts";
import { expectRejected } from "./common.ts";

const CAMPAIGN = intFlag("campaign", 1);
const aid = await clientFor("aid");
const s = await read<CampaignStatsV3>(aid, "stats", { campaign_id: CAMPAIGN });
const criteria = { municipios: s.municipios.map(Number), rendaMax: Number(s.renda_max) };
const leaves = await leavesOf(aid);
const atOpening = leaves.slice(0, s.enrolled);
const registry = loadRegistry();
const index =
  intFlag("family", 0) - 1 >= 0
    ? intFlag("family", 0) - 1
    : registry.findIndex((f) => leaves.includes(f.leaf) && !atOpening.includes(f.leaf) && fitsCriteria(f, criteria));
const family = registry[index];
if (!family || atOpening.includes(family.leaf) || !fitsCriteria(family, criteria)) {
  throw new Error(`nenhuma família elegível na campanha ${CAMPAIGN} cadastrada depois da abertura`);
}
console.log(
  `Campanha ${CAMPAIGN}: aberta com ${s.enrolled} famílias; o cadastro tem ${leaves.length} agora.\n` +
    `Família ${index + 1} (${municipioName(family.municipio)}, ${reais(family.renda)}): se encaixa nos critérios, ` +
    `cadastrada depois da abertura (folha ${leaves.indexOf(family.leaf)}).\n`,
);

try {
  await makeClaim({ campaignId: CAMPAIGN, family: index + 1 });
  console.error("✗ o script da família deveria parar antes de provar");
  process.exit(1);
} catch (e) {
  const message = e instanceof Error ? e.message : String(e);
  // Só vale a recusa pelo motivo certo; outro erro (RPC, raiz divergente) é falha do script.
  if (!refusedAsLateFamily(message)) {
    console.error(`✗ familia:prove parou, mas não por a família ter sido cadastrada depois da abertura: ${message}`);
    process.exit(1);
  }
  console.log(`✓ familia:prove para antes da prova: ${message}`);
}

const recipient = Keypair.random().publicKey();
const current = await buildTree(leaves);
const forced = await proveRegistryClaim({
  family,
  tree: current,
  criteria,
  scope: scopeOf(contractId("aid"), CAMPAIGN),
  recipientHash: recipientHashOf(recipient),
});
console.log("  prova gerada à força com a raiz do cadastro de agora, que tem a folha dela");
await expectRejected(
  "família cadastrada depois da abertura",
  claimArgs(claimPackage({ campaignId: CAMPAIGN, recipient, nullifierHash: forced.nullifierHash, proof: forced.bytes })),
  "InvalidProof",
);
process.exit(0);

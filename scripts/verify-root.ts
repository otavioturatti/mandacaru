// Auditoria pública (v3): qualquer um lê as folhas do cadastro único publicadas no
// contrato, recalcula a raiz do cadastro inteiro e, para cada campanha, a raiz das
// `enrolled` primeiras folhas (o cadastro na abertura) e o hash dos critérios a partir dos
// municípios e da renda máxima publicados, e confere que a lista não tem repetidos e que
// saques, teto e total pago batem. Não usa segredo nenhum. O contrato já garante isso;
// aqui se refaz de fora.
//
// Sem --campaign, audita todas as campanhas que existem (de 1 até a primeira que não
// existe: os números são sequenciais, ver existingCampaigns em lib/public-leaves.ts); com
// --campaign N, só a N. Sai com código 1 se qualquer conferência falhar.
//
//   npm run verify-root -- [--campaign N]
import type { CampaignStatsV3, RegistryStats } from "./lib/aid-types.ts";
import { flag, intFlag } from "./lib/args.ts";
import { leavesOf } from "./lib/registry-store.ts";
import { clientFor, ContractCallError, contractId, ledgerTime, read } from "./lib/stellar.ts";
import { verifyRoot } from "./lib/verify-root.ts";

const only = flag("campaign") === undefined ? undefined : intFlag("campaign", 0);
const aid = await clientFor("aid");
console.log(`Contrato aid ${contractId("aid")}`);
const report = await verifyRoot(
  {
    leaves: () => leavesOf(aid),
    registryStats: () => read<RegistryStats>(aid, "registry_stats"),
    stats: async (id) => {
      try {
        return await read<CampaignStatsV3>(aid, "stats", { campaign_id: id });
      } catch (e) {
        if (e instanceof ContractCallError && e.errorName === "CampaignNotFound") return undefined;
        throw e;
      }
    },
    ledgerTime,
  },
  only,
);

for (const p of report.registryProblems) console.error(`✗ cadastro: ${p}`);
for (const c of report.campaigns) for (const p of c.problems) console.error(`✗ campanha ${c.id}: ${p}`);
if (!report.ok) process.exit(1);
const ids = report.campaigns.map((c) => c.id).join(", ");
console.log(
  `\n✓ Campanhas ${ids}: as raízes são as das folhas publicadas, sem repetidos; os critérios, os publicados; ` +
    "saques, teto e total pago batem",
);
process.exit(0);

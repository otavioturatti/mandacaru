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
import { clientFor, contractId, ledgerTime, read } from "./lib/stellar.ts";
import { runVerifyRoot, statsOrUndefined } from "./lib/verify-root.ts";

const only = flag("campaign") === undefined ? undefined : intFlag("campaign", 0);
const aid = await clientFor("aid");
console.log(`Contrato aid ${contractId("aid")}`);
const code = await runVerifyRoot(
  {
    leaves: () => leavesOf(aid),
    registryStats: () => read<RegistryStats>(aid, "registry_stats"),
    stats: statsOrUndefined((id) => read<CampaignStatsV3>(aid, "stats", { campaign_id: id })),
    ledgerTime,
  },
  only,
);
process.exit(code);

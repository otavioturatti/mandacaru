import type { CampaignStats } from "./aid-types.ts";

/**
 * Quanto o pool ainda deve. O contrato aid guarda um saldo só para todas as
 * campanhas, então a conta soma as campanhas abertas: valor por família vezes
 * as famílias que ainda não sacaram. Campanha fechada não paga mais ninguém.
 * Mais saques que cadastros (só com prova forjada) não abate a dívida das outras.
 */
export function outstanding(campaigns: CampaignStats[]): bigint {
  return campaigns
    .filter((c) => c.open)
    .reduce(
      (sum, c) => sum + c.amount * BigInt(Math.max(0, c.enrolled - c.claimed)),
      0n,
    );
}

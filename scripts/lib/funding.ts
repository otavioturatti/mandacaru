import type { CampaignStats } from "./aid-types.ts";

/**
 * Quanto ainda falta doar para a campanha pagar todas as famílias que não sacaram:
 * valor por família vezes as que faltam, menos o saldo que ela já tem. Campanha
 * fechada ou com o prazo vencido não recebe doação.
 */
export function missingFunds(c: CampaignStats, now: bigint): bigint {
  if (!c.open || now > c.claim_until) return 0n;
  const owed = c.amount * BigInt(Math.max(0, c.enrolled - c.claimed));
  return owed > c.balance ? owed - c.balance : 0n;
}

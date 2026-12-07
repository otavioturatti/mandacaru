import type { CampaignStats } from "./aid-types.ts";

/**
 * A campanha aceita doação agora? As mesmas condições do `fund` do contrato: aberta
 * (senão CampaignClosed) e dentro do prazo, inclusive no instante do prazo (senão
 * ClaimWindowOver). `now` deve ser o horário do ledger, não o relógio local.
 */
export function acceptsDonations(c: CampaignStats, now: bigint): boolean {
  return c.open && now <= c.claim_until;
}

/**
 * Quanto ainda falta doar para a campanha pagar todas as famílias que não sacaram:
 * valor por família vezes as que faltam, menos o saldo que ela já tem. Campanha
 * fechada ou com o prazo vencido não recebe doação.
 */
export function missingFunds(c: CampaignStats, now: bigint): bigint {
  if (!acceptsDonations(c, now)) return 0n;
  const owed = c.amount * BigInt(Math.max(0, c.enrolled - c.claimed));
  return owed > c.balance ? owed - c.balance : 0n;
}

/**
 * Situação da campanha como o contrato a trata: o saque e a doação só valem se ela
 * estiver aberta e dentro do prazo (até o instante do prazo, inclusive). O campo
 * `open` só muda com `close_campaign`, por isso o prazo vencido é dito à parte.
 */
export function campaignState(c: CampaignStats, now: bigint): string {
  const late = now > c.claim_until;
  if (c.open) return late ? "encerrada pelo prazo" : "aberta";
  return late ? "fechada pelo órgão, prazo vencido" : "fechada pelo órgão";
}

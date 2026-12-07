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
 * Folga, em segundos, que o `doar` exige antes do prazo: ele confere a campanha pelo
 * último ledger fechado e depois envia duas transações (emissão e doação), que caem
 * em ledgers seguintes, cada um uns 5 segundos depois.
 */
export const DONATION_MARGIN_SECONDS = 60n;

/**
 * Quanto o `doar` envia. O contrato aceita qualquer valor numa campanha aberta, mas o
 * que passar do que falta pagar às famílias não paga ninguém e volta ao órgão no
 * `reclaim`, depois do prazo. Por isso o script doa só o que falta, recusa campanha
 * já coberta, e recusa também a menos de um minuto do prazo.
 */
export function donationPlan(
  c: CampaignStats,
  now: bigint,
  requested: bigint,
): { amount: bigint; note?: string } | { refused: string } {
  if (!acceptsDonations(c, now)) return { refused: `a campanha não aceita doação (${campaignState(c, now)})` };
  if (!acceptsDonations(c, now + DONATION_MARGIN_SECONDS)) {
    return { refused: "faltam menos de 1 minuto para o prazo; a doação poderia chegar depois dele" };
  }
  const missing = missingFunds(c, now);
  if (missing === 0n) {
    return {
      refused:
        "a campanha já tem saldo para todas as famílias que ainda não sacaram; " +
        "uma doação a mais não pagaria ninguém e voltaria ao órgão depois do prazo",
    };
  }
  if (requested > missing) {
    return {
      amount: missing,
      note: "a doação foi limitada ao que falta pagar às famílias; o excedente não pagaria ninguém e voltaria ao órgão",
    };
  }
  return { amount: requested };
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

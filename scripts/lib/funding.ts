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
 * Quantos saques a campanha ainda pode pagar: na v3, até o teto `max_claims` da
 * abertura; na v2 (sem teto), até o número de cadastrados.
 */
export function claimsLeft(c: CampaignStats & { max_claims?: number }): number {
  return Math.max(0, (c.max_claims ?? c.enrolled) - c.claimed);
}

/**
 * Quanto ainda falta doar para a campanha pagar todos os saques que ainda cabem nela
 * (`claimsLeft`): valor por família vezes os que faltam, menos o saldo que ela já tem.
 * Campanha fechada ou com o prazo vencido não recebe doação.
 */
export function missingFunds(c: CampaignStats & { max_claims?: number }, now: bigint): bigint {
  if (!acceptsDonations(c, now)) return 0n;
  const owed = c.amount * BigInt(claimsLeft(c));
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
 * já coberta, recusa a menos de um minuto do prazo e recusa valor zero.
 */
export function donationPlan(
  c: CampaignStats,
  now: bigint,
  requested: bigint,
): { amount: bigint; note?: string } | { refused: string } {
  if (requested <= 0n) return { refused: "o valor da doação precisa ser maior que zero" };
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

/** Os passos do `doar`, recebidos de fora para o teste não precisar da rede. */
export type DonationSteps = {
  stats: () => Promise<CampaignStats>;
  now: () => Promise<bigint>;
  mint: (amount: bigint) => Promise<string>;
  fund: (amount: bigint) => Promise<string>;
};

type Minted = { amount: bigint; hash: string };

export type DonationOutcome =
  | { refused: string; minted?: Minted }
  | { donated: bigint; note?: string; minted: Minted; hash: string };

/**
 * O `doar` inteiro: confere a campanha, emite os BRLt de teste, confere de novo pelo
 * estado e pelo horário de agora e só então doa, no máximo o que ainda falta. A segunda
 * leitura pega uma doação que tenha chegado entre as duas transações. Ainda assim o
 * teto é de melhor esforço: duas doações quase simultâneas podem ler o mesmo valor que
 * falta antes de qualquer uma chegar. O teto garantido precisa de um contrato novo.
 * Se o `fund` falhar depois da emissão, o erro sobe sem resultado; por isso quem chama
 * registra a emissão dentro do próprio `mint` (o `doar` a imprime na hora).
 */
export async function donateChecked(requested: bigint, steps: DonationSteps): Promise<DonationOutcome> {
  const plan = donationPlan(await steps.stats(), await steps.now(), requested);
  if ("refused" in plan) return plan;
  const minted = { amount: plan.amount, hash: await steps.mint(plan.amount) };
  const again = donationPlan(await steps.stats(), await steps.now(), plan.amount);
  if ("refused" in again) return { refused: again.refused, minted };
  return { donated: again.amount, note: again.note ?? plan.note, minted, hash: await steps.fund(again.amount) };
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

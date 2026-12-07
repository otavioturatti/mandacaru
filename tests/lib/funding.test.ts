import { describe, expect, it } from "vitest";
import type { CampaignStats } from "../../scripts/lib/aid-types.ts";
import { acceptsDonations, campaignState, DONATION_MARGIN_SECONDS, donationPlan, missingFunds } from "../../scripts/lib/funding.ts";

const NOW = 1_000n;
const c = (enrolled: number, claimed: number, amount: bigint, balance: bigint, open = true, claim_until = NOW + 1n): CampaignStats => ({
  enrolled,
  claimed,
  amount,
  balance,
  open,
  claim_until,
  paid: amount * BigInt(claimed),
  root: 1n,
});

describe("missingFunds (quanto falta no saldo da campanha)", () => {
  it("valor x famílias que ainda não sacaram, menos o saldo", () => {
    expect(missingFunds(c(64, 3, 500n, 1_000n), NOW)).toBe(61n * 500n - 1_000n);
  });

  it("nada falta quando o saldo já cobre", () => {
    expect(missingFunds(c(64, 3, 500n, 61n * 500n + 1n), NOW)).toBe(0n);
  });

  it("campanha fechada não recebe mais", () => {
    expect(missingFunds(c(64, 3, 500n, 0n, false), NOW)).toBe(0n);
  });

  it("campanha com o prazo vencido não recebe mais", () => {
    expect(missingFunds(c(64, 3, 500n, 0n, true, NOW), NOW + 1n)).toBe(0n);
  });
});

describe("campaignState (situação que os scripts mostram ao auditor)", () => {
  it("aberta até o prazo, inclusive no instante do prazo", () => {
    expect(campaignState(c(64, 3, 500n, 0n, true, NOW), NOW)).toBe("aberta");
  });

  it("encerrada pelo prazo depois dele, mesmo sem o órgão ter fechado", () => {
    expect(campaignState(c(64, 3, 500n, 0n, true, NOW), NOW + 1n)).toBe("encerrada pelo prazo");
  });

  it("fechada pelo órgão antes do prazo", () => {
    expect(campaignState(c(64, 3, 500n, 0n, false, NOW + 10n), NOW)).toBe("fechada pelo órgão");
  });

  it("fechada pelo órgão e com o prazo vencido", () => {
    expect(campaignState(c(64, 3, 500n, 0n, false, NOW), NOW + 1n)).toBe("fechada pelo órgão, prazo vencido");
  });
});

describe("acceptsDonations (o doar.ts confere antes de emitir os BRLt)", () => {
  it("aberta e dentro do prazo, inclusive no instante do prazo", () => {
    expect(acceptsDonations(c(64, 3, 500n, 0n, true, NOW), NOW)).toBe(true);
  });

  it("recusa depois do prazo, como o fund do contrato (ClaimWindowOver)", () => {
    expect(acceptsDonations(c(64, 3, 500n, 0n, true, NOW), NOW + 1n)).toBe(false);
  });

  it("recusa campanha fechada pelo órgão (CampaignClosed)", () => {
    expect(acceptsDonations(c(64, 3, 500n, 0n, false, NOW + 10n), NOW)).toBe(false);
  });
});

describe("donationPlan (o doar doa só o que falta pagar às famílias)", () => {
  const until = NOW + 3_600n;

  it("doa o pedido quando ele cabe no que falta", () => {
    expect(donationPlan(c(64, 3, 500n, 1_000n, true, until), NOW, 2_000n)).toEqual({ amount: 2_000n });
  });

  it("limita ao que falta e avisa: o excedente não pagaria ninguém e voltaria ao órgão", () => {
    const plan = donationPlan(c(4, 0, 500n, 1_500n, true, until), NOW, 1_000n);
    expect(plan).toMatchObject({ amount: 500n });
    expect("note" in plan && plan.note).toMatch(/voltaria ao órgão/);
  });

  it("recusa campanha que já tem saldo para todas as famílias que faltam", () => {
    expect(donationPlan(c(64, 3, 500n, 61n * 500n, true, until), NOW, 1_000n)).toEqual({
      refused: expect.stringMatching(/já tem saldo/),
    });
  });

  it("recusa a menos de um minuto do prazo: a emissão e a doação caem em ledgers seguintes", () => {
    expect(DONATION_MARGIN_SECONDS).toBe(60n);
    const closing = c(4, 0, 500n, 0n, true, NOW + DONATION_MARGIN_SECONDS - 1n);
    expect(donationPlan(closing, NOW, 100n)).toEqual({ refused: expect.stringMatching(/menos de 1 minuto/) });
    const lastMinute = c(4, 0, 500n, 0n, true, NOW + DONATION_MARGIN_SECONDS);
    expect(donationPlan(lastMinute, NOW, 100n)).toEqual({ amount: 100n });
  });

  it("recusa campanha fechada ou vencida, com a situação dela", () => {
    expect(donationPlan(c(4, 0, 500n, 0n, false, until), NOW, 100n)).toEqual({
      refused: expect.stringMatching(/fechada pelo órgão/),
    });
    expect(donationPlan(c(4, 0, 500n, 0n, true, NOW - 1n), NOW, 100n)).toEqual({
      refused: expect.stringMatching(/encerrada pelo prazo/),
    });
  });
});

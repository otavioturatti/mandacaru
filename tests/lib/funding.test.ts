import { describe, expect, it } from "vitest";
import type { CampaignStats } from "../../scripts/lib/aid-types.ts";
import {
  acceptsDonations,
  campaignState,
  donateChecked,
  DONATION_MARGIN_SECONDS,
  donationPlan,
  missingFunds,
} from "../../scripts/lib/funding.ts";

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

describe("donationPlan com valor inválido", () => {
  it("recusa zero ou negativo, mesmo com a campanha precisando de dinheiro", () => {
    const open = c(4, 0, 500n, 0n, true, NOW + 3_600n);
    expect(donationPlan(open, NOW, 0n)).toEqual({ refused: expect.stringMatching(/maior que zero/) });
    expect(donationPlan(open, NOW, -1n)).toEqual({ refused: expect.stringMatching(/maior que zero/) });
  });
});

describe("donateChecked (o doar confere de novo logo antes de doar)", () => {
  const until = NOW + 3_600n;
  const fake = (reads: CampaignStats[]) => {
    const calls: string[] = [];
    const steps = {
      stats: async () => {
        calls.push("stats");
        const s = reads.shift();
        if (!s) throw new Error("leitura a mais");
        return s;
      },
      now: async () => NOW,
      mint: async (amount: bigint) => {
        calls.push(`mint ${amount}`);
        return "m";
      },
      fund: async (amount: bigint) => {
        calls.push(`fund ${amount}`);
        return "f";
      },
    };
    return { calls, steps };
  };

  it("emite e doa só o que falta, com uma conferência entre as duas transações", async () => {
    const s = c(4, 0, 500n, 1_500n, true, until);
    const { calls, steps } = fake([s, s]);
    const out = await donateChecked(1_000n, steps);
    expect(out).toMatchObject({ donated: 500n, minted: { amount: 500n, hash: "m" }, hash: "f" });
    expect("note" in out && out.note).toMatch(/voltaria ao órgão/);
    expect(calls).toEqual(["stats", "mint 500", "stats", "fund 500"]);
  });

  it("não emite nada para campanha já coberta nem para valor zero", async () => {
    const covered = fake([c(4, 0, 500n, 2_000n, true, until)]);
    expect(await donateChecked(1_000n, covered.steps)).toEqual({ refused: expect.stringMatching(/já tem saldo/) });
    expect(covered.calls).toEqual(["stats"]);
    const zero = fake([c(4, 0, 500n, 0n, true, until)]);
    expect(await donateChecked(0n, zero.steps)).toEqual({ refused: expect.stringMatching(/maior que zero/) });
    expect(zero.calls).toEqual(["stats"]);
  });

  it("não doa se outra doação cobriu a campanha depois da emissão", async () => {
    const { calls, steps } = fake([c(4, 0, 500n, 1_500n, true, until), c(4, 0, 500n, 2_000n, true, until)]);
    expect(await donateChecked(1_000n, steps)).toEqual({
      refused: expect.stringMatching(/já tem saldo/),
      minted: { amount: 500n, hash: "m" },
    });
    expect(calls).toEqual(["stats", "mint 500", "stats"]);
  });

  it("se o fund falhar depois da emissão, o erro sobe com a emissão já feita", async () => {
    const s = c(4, 0, 500n, 1_500n, true, until);
    const { calls, steps } = fake([s, s]);
    steps.fund = async (amount: bigint) => {
      calls.push(`fund ${amount}`);
      throw new Error("CampaignClosed");
    };
    await expect(donateChecked(1_000n, steps)).rejects.toThrow("CampaignClosed");
    expect(calls).toEqual(["stats", "mint 500", "stats", "fund 500"]);
  });

  it("doa menos se outra doação cobriu parte do que faltava", async () => {
    const { calls, steps } = fake([c(4, 0, 500n, 1_000n, true, until), c(4, 0, 500n, 1_700n, true, until)]);
    expect(await donateChecked(1_000n, steps)).toMatchObject({ donated: 300n, minted: { amount: 1_000n } });
    expect(calls).toEqual(["stats", "mint 1000", "stats", "fund 300"]);
  });
});

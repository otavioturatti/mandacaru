import { describe, expect, it } from "vitest";
import type { CampaignStats } from "../../scripts/lib/aid-types.ts";
import { outstanding } from "../../scripts/lib/funding.ts";

const c = (
  enrolled: number,
  claimed: number,
  amount: bigint,
  open = true,
): CampaignStats => ({
  enrolled,
  claimed,
  amount,
  open,
  paid: amount * BigInt(claimed),
  root: 1n,
});

describe("outstanding (quanto o pool único ainda deve)", () => {
  it("numa campanha aberta: valor x famílias que ainda não sacaram", () => {
    expect(outstanding([c(64, 3, 500n)])).toBe(61n * 500n);
  });

  it("soma todas as campanhas abertas, porque o pool é um só", () => {
    expect(outstanding([c(64, 3, 500n), c(10, 0, 200n)])).toBe(
      61n * 500n + 10n * 200n,
    );
  });

  it("campanha fechada não entra na conta", () => {
    expect(outstanding([c(64, 3, 500n), c(10, 0, 200n, false)])).toBe(
      61n * 500n,
    );
  });

  it("campanha com mais saques que cadastros (só com prova forjada) não abate a dívida das outras", () => {
    expect(outstanding([c(64, 3, 500n), c(10, 12, 200n)])).toBe(61n * 500n);
  });
});

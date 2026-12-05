import { describe, expect, it } from "vitest";
import { proofBytes } from "../../scripts/lib/proof.ts";

describe("proofBytes", () => {
  it("G1 vira x||y (48 bytes cada) e G2 vira x.c1||x.c0||y.c1||y.c0, a ordem do host Soroban", () => {
    const p = proofBytes({
      pi_a: ["1", "2", "1"],
      pi_b: [
        ["3", "4"],
        ["5", "6"],
      ],
      pi_c: ["7", "8", "1"],
      protocol: "groth16",
      curve: "bls12381",
    });
    expect([p.a.length, p.b.length, p.c.length]).toEqual([96, 192, 96]);
    expect([p.a[47], p.a[95]]).toEqual([1, 2]);
    expect([p.b[47], p.b[95], p.b[143], p.b[191]]).toEqual([4, 3, 6, 5]);
    expect([p.c[47], p.c[95]]).toEqual([7, 8]);
  });
});

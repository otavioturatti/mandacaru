// O script da família não pergunta à rede se o próprio nullifier já foi gasto:
// quem opera o RPC veria o nullifier e o IP, e depois o mesmo nullifier no saque.
// Ela só lê o que é igual para todas as famílias (a lista e os totais).
import { Keypair } from "@stellar/stellar-sdk";
import { describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ calls: [] as string[], family: undefined as unknown, commitment: 0n }));

vi.mock("../../scripts/lib/stellar.ts", () => ({
  contractId: () => "CCJXDVSJ3IV2H5JAFEIB3QEPV3NWIDWBP2R5R7FEWXMTOUHKAR7LI4PL",
  clientFor: async () => ({}),
  read: async (_client: unknown, method: string) => {
    state.calls.push(method);
    if (method === "commitments") return [state.commitment];
    if (method === "stats") {
      const { buildTree } = await import("../../scripts/lib/tree.ts");
      return { root: (await buildTree([state.commitment])).root, enrolled: 1, claimed: 0 };
    }
    throw new Error(`leitura inesperada: ${method}`);
  },
}));
vi.mock("../../scripts/lib/family.ts", () => ({ loadFamilies: () => [state.family] }));
vi.mock("../../scripts/lib/proof.ts", () => ({
  proveClaim: async () => {
    throw new Error("parou antes da prova");
  },
  proofBytes: () => ({}),
}));

describe("makeClaim (o lado da família)", () => {
  it("lê só a lista e os totais da campanha, nunca o is_spent do próprio nullifier", async () => {
    const { newFamily } = await vi.importActual<typeof import("../../scripts/lib/family.ts")>("../../scripts/lib/family.ts");
    const family = await newFamily();
    state.family = family;
    state.commitment = family.commitment;
    const { makeClaim } = await import("../../scripts/lib/make-claim.ts");
    await expect(makeClaim({ campaignId: 1, family: 1, recipient: Keypair.random().publicKey() })).rejects.toThrow(
      "parou antes da prova",
    );
    expect(state.calls).toEqual(["commitments", "stats"]);
  });
});

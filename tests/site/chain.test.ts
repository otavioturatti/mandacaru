// Montagem das chamadas do site, com a rede simulada: o envio do saque é o mesmo do
// `npm run relayer:submit` (invoke("claim", claimArgs(pacote)) num cliente do aid
// assinado só pelo relayer), e as fraudes simulam exatamente o pacote adulterado,
// sem conta e sem assinatura, como scripts/attack/common.ts.
import { Keypair } from "@stellar/stellar-sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Call = { kind: string; contract?: string; signer?: string; method?: string; args?: Record<string, unknown> };
const calls = vi.hoisted(() => [] as Call[]);

vi.mock("../../scripts/lib/shared/stellar.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../scripts/lib/shared/stellar.ts")>();
  return {
    ...actual,
    clientAt: async (contract: string, signer?: Keypair) => {
      calls.push({ kind: "client", contract, signer: signer?.publicKey() });
      return { contract, signer: signer?.publicKey() };
    },
    invoke: async (client: { contract: string; signer?: string }, method: string, args: Record<string, unknown>) => {
      calls.push({ kind: "invoke", contract: client.contract, signer: client.signer, method, args });
      return { result: undefined, hash: "ab".repeat(32) };
    },
    read: async (client: { contract: string; signer?: string }, method: string, args: Record<string, unknown>) => {
      calls.push({ kind: "read", contract: client.contract, signer: client.signer, method, args });
      if (method === "claim") {
        const proof = args.proof as { a: Buffer; c: Buffer };
        if (proof.c.equals(proof.a)) throw new actual.ContractCallError("claim", 8, "InvalidProof");
        return undefined;
      }
      if (method === "is_spent") return false;
      if (method === "balance") return 0n;
      throw new Error(`leitura inesperada: ${method}`);
    },
  };
});

const { CONTRACTS } = await import("../../web/src/config.ts");
const { simulateClaim, submitClaim } = await import("../../web/src/lib/chain.ts");
const { crossCampaign, swapRecipient, tamperedProof } = await import("../../web/src/lib/attacks.ts");
const { claimArgs, claimPackage } = await import("../../scripts/lib/shared/claim.ts");

const pkg = claimPackage({
  campaignId: 4,
  recipient: Keypair.random().publicKey(),
  nullifierHash: 123456789n,
  proof: { a: Buffer.alloc(96, 1), b: Buffer.alloc(192, 2), c: Buffer.alloc(96, 3) },
});

beforeEach(() => {
  calls.length = 0;
});

describe("envio do saque pelo site", () => {
  it("é o invoke do relayer:submit: claim com claimArgs(pacote), no aid, assinado só pela conta do relayer", async () => {
    const relayer = Keypair.random();
    expect(await submitClaim(pkg, relayer)).toBe("ab".repeat(32));
    const invoke = calls.find((c) => c.kind === "invoke")!;
    expect(invoke).toMatchObject({ contract: CONTRACTS.aid, signer: relayer.publicKey(), method: "claim" });
    expect(invoke.args).toEqual(claimArgs(pkg));
    expect(calls.filter((c) => c.kind === "invoke")).toHaveLength(1);
  });
});

describe("fraudes simuladas pelo site", () => {
  it("simulação sem conta e sem assinatura, devolvendo o erro do contrato", async () => {
    expect(await simulateClaim(claimArgs(pkg))).toEqual({ accepted: true });
    const read = calls.find((c) => c.kind === "read" && c.method === "claim")!;
    expect(read).toMatchObject({ contract: CONTRACTS.aid, signer: undefined });
    expect(calls.some((c) => c.kind === "invoke")).toBe(false);
  });

  it("trocar o destinatário muda só o destinatário; o controle é o pacote original", async () => {
    const thief = Keypair.random().publicKey();
    await swapRecipient(pkg, thief);
    const claims = calls.filter((c) => c.kind === "read" && c.method === "claim").map((c) => c.args);
    expect(claims).toEqual([claimArgs(pkg), { ...claimArgs(pkg), recipient: thief }]);
    expect(calls.some((c) => c.kind === "invoke")).toBe(false);
  });

  it("prova em outra campanha muda só a campanha; o controle é o pacote original", async () => {
    await crossCampaign(pkg, 1);
    const claims = calls.filter((c) => c.kind === "read" && c.method === "claim").map((c) => c.args);
    expect(claims).toEqual([claimArgs(pkg), { ...claimArgs(pkg), campaign_id: 1 }]);
    const spent = calls.find((c) => c.kind === "read" && c.method === "is_spent")!;
    expect(spent.args).toMatchObject({ campaign_id: 1 });
    expect(calls.some((c) => c.kind === "invoke")).toBe(false);
  });

  it("prova adulterada: C vira A, recusada com InvalidProof (#8), e o controle é aceito", async () => {
    const o = await tamperedProof(pkg);
    expect(o.control).toEqual({ accepted: true });
    expect(o.attack).toEqual({ accepted: false, code: 8, name: "InvalidProof" });
    const [, attacked] = calls.filter((c) => c.kind === "read" && c.method === "claim").map((c) => c.args!);
    const proof = attacked.proof as { a: Buffer; b: Buffer; c: Buffer };
    expect(proof.c.equals(proof.a) && proof.b.equals(Buffer.alloc(192, 2))).toBe(true);
  });
});

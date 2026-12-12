// A conferência da raiz e do criteria_hash numa segunda RPC, de outro provedor, antes de
// provar (web/src/lib/chain.ts, secondOpinion). A rede é trocada por um dublê: a principal
// e a segunda respondem o que cada teste mandar.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CodedError } from "../../scripts/lib/shared/coded-error.ts";

const answers: { second: { root: bigint; criteria_hash: bigint } | Error } = { second: new Error("não configurado") };
const asked: string[] = [];

vi.mock("../../scripts/lib/shared/stellar.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../scripts/lib/shared/stellar.ts")>();
  return {
    ...actual,
    clientAt: async (_id: string, _signer?: unknown, rpcUrl?: string) => {
      asked.push(rpcUrl ?? actual.NETWORK.rpcUrl);
      if (answers.second instanceof Error) throw answers.second;
      return { rpcUrl } as unknown;
    },
    read: async () => answers.second,
  };
});

const { SECOND_RPC } = await import("../../web/src/config.ts");
const { secondOpinion } = await import("../../web/src/lib/chain.ts");
const main = { root: 11n, criteriaHash: 22n };

describe("segunda RPC antes de provar", () => {
  beforeEach(() => {
    asked.length = 0;
  });

  it("é de outro provedor, não a RPC principal", async () => {
    const { NETWORK } = await import("../../scripts/lib/shared/stellar.ts");
    expect(new URL(SECOND_RPC.url).host).not.toBe(new URL(NETWORK.rpcUrl).host);
    answers.second = { root: 11n, criteria_hash: 22n };
    await secondOpinion(4, main);
    expect(asked).toEqual([SECOND_RPC.url]);
  });

  it("mesma raiz e mesmo criteria_hash: ok", async () => {
    answers.second = { root: 11n, criteria_hash: 22n };
    expect(await secondOpinion(4, main)).toEqual({ status: "ok" });
  });

  it.each([
    ["raiz", { root: 12n, criteria_hash: 22n }],
    ["criteria_hash", { root: 11n, criteria_hash: 23n }],
  ])("%s diferente: para com secondRpcMismatch e nada é provado", async (_what, other) => {
    answers.second = other;
    const err = await secondOpinion(4, main).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(CodedError);
    expect((err as CodedError).code).toBe("secondRpcMismatch");
    expect((err as CodedError).params).toEqual({ name: SECOND_RPC.name, campaign: 4 });
  });

  it("a segunda RPC fora do ar: segue só com a principal e diz que ela não respondeu", async () => {
    answers.second = new Error("Failed to fetch");
    expect(await secondOpinion(4, main)).toEqual({ status: "unreachable", detail: "Failed to fetch" });
  });
});

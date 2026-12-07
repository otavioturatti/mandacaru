import { describe, expect, it } from "vitest";
import { PAGE_SIZE } from "../../scripts/lib/aid-types.ts";
import { readCommitments } from "../../scripts/lib/commitments.ts";

const range = (n: number) => Array.from({ length: n }, (_, i) => BigInt(i + 1));
const pagesOf = (all: bigint[]) => async (p: number) => all.slice(p * PAGE_SIZE, (p + 1) * PAGE_SIZE);

describe("readCommitments (lista publicada em páginas de 256)", () => {
  it("junta as páginas até a primeira incompleta", async () => {
    const all = range(300);
    const asked: number[] = [];
    const fetch = async (p: number) => {
      asked.push(p);
      return pagesOf(all)(p);
    };
    expect(await readCommitments(fetch)).toEqual(all);
    expect(asked).toEqual([0, 1]);
  });

  it("com páginas cheias, pede a seguinte e para na vazia", async () => {
    expect(await readCommitments(pagesOf(range(512)))).toEqual(range(512));
  });

  it("campanha sem cadastro devolve lista vazia", async () => {
    expect(await readCommitments(pagesOf([]))).toEqual([]);
  });

  it("converte o que o RPC devolve para bigint", async () => {
    expect(await readCommitments(async () => [1, "2", 3n] as unknown as bigint[])).toEqual([1n, 2n, 3n]);
  });
});

import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { MAX_ENROLLED, PAGE_SIZE } from "../../scripts/lib/aid-types.ts";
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

describe("readCommitments tem limite", () => {
  it("PAGE_SIZE e MAX_ENROLLED são os do contrato", () => {
    const lib = readFileSync("contracts/aid/src/lib.rs", "utf8");
    const tree = readFileSync("contracts/aid/src/tree.rs", "utf8");
    expect(lib).toContain(`pub const PAGE_SIZE: u32 = ${PAGE_SIZE};`);
    expect(lib).toContain("pub const MAX_ENROLLED: u32 = 1 << DEPTH;");
    expect(MAX_ENROLLED).toBe(2 ** Number(/pub const DEPTH: u32 = (\d+);/.exec(tree)![1]));
  });

  it("árvore cheia: lê as 256 páginas e para sem pedir a 257ª", async () => {
    const asked: number[] = [];
    const all = await readCommitments(async (p) => {
      asked.push(p);
      return Array.from({ length: PAGE_SIZE }, (_, i) => BigInt(p * PAGE_SIZE + i + 1));
    });
    expect(all.length).toBe(MAX_ENROLLED);
    expect(asked.length).toBe(MAX_ENROLLED / PAGE_SIZE);
  });

  it("recusa página com mais compromissos do que cabe", async () => {
    await expect(readCommitments(async () => Array.from({ length: PAGE_SIZE + 1 }, () => 1n))).rejects.toThrow(/página 0/);
  });
});

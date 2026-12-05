import { describe, expect, it } from "vitest";
import { poseidon2 } from "../../scripts/lib/poseidon.ts";
import { buildTree } from "../../scripts/lib/tree.ts";

async function rootFromPath(leaf: bigint, siblings: bigint[], index: number): Promise<bigint> {
  let cur = leaf;
  for (let level = 0; level < siblings.length; level++) {
    const right = (index >> level) & 1;
    cur = right ? await poseidon2(siblings[level], cur) : await poseidon2(cur, siblings[level]);
  }
  return cur;
}

describe("tree", () => {
  it("com 3 folhas, a raiz recalculada a partir de path(i) é a mesma para i = 0, 1, 2", async () => {
    const leaves = [11n, 22n, 33n];
    const tree = await buildTree(leaves);
    for (const i of [0, 1, 2]) {
      const p = tree.path(i);
      expect(p.index).toBe(i);
      expect(p.siblings).toHaveLength(16);
      expect(await rootFromPath(leaves[i], p.siblings, i)).toBe(tree.root);
    }
  });

  it("folha vazia vale 0 e os nós são poseidon2(esquerda, direita)", async () => {
    const z1 = await poseidon2(0n, 0n);
    expect((await buildTree([], 2)).root).toBe(await poseidon2(z1, z1));
    const a = await poseidon2(5n, 0n);
    expect((await buildTree([5n], 2)).root).toBe(await poseidon2(a, z1));
  });

  it("recusa mais folhas do que cabem e índices fora da árvore", async () => {
    await expect(buildTree([1n, 2n, 3n, 4n, 5n], 2)).rejects.toThrow();
    const tree = await buildTree([1n, 2n], 2);
    expect(() => tree.path(2)).toThrow();
    expect(() => tree.path(-1)).toThrow();
  });
});

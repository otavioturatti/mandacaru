import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TREE_VECTORS_PATH, treeVectorsSource } from "../../scripts/export-tree-vectors.ts";

describe("vetores da árvore do contrato aid", () => {
  it("contracts/aid/src/tree_vectors.rs está em dia com scripts/lib/tree.ts", async () => {
    expect(readFileSync(TREE_VECTORS_PATH, "utf8")).toBe(await treeVectorsSource());
  });
});

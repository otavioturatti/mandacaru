// Gera contracts/aid/src/tree_vectors.rs: folhas e raízes calculadas por
// scripts/lib/tree.ts (o mesmo código que a família usa para montar a prova),
// para o contrato conferir que a árvore dele dá exatamente as mesmas raízes.
// Determinístico: rodar de novo produz o mesmo arquivo (tests/lib/tree-vectors.test.ts confere).
//
//   npm run fixtures:tree
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { poseidon1 } from "./lib/poseidon.ts";
import { buildTree } from "./lib/tree.ts";

export const TREE_VECTORS_PATH = "contracts/aid/src/tree_vectors.rs";
const LEAF_COUNT = 300;
const ROOT_COUNTS = [1, 2, 3, 4, 5, 8, 33, 64, 65, 128, 255, 256, 257, 300];

const be32 = (x: bigint) => x.toString(16).padStart(64, "0").match(/../g)!.map((b) => `0x${b}`);
const rsBytes = (x: bigint, indent: string) => {
  const b = be32(x);
  return `[\n${indent}    ${b.slice(0, 16).join(", ")},\n${indent}    ${b.slice(16).join(", ")},\n${indent}]`;
};

export async function treeVectorsSource(): Promise<string> {
  const leaves: bigint[] = [];
  for (let i = 0; i < LEAF_COUNT; i++) leaves.push(await poseidon1(BigInt(i)));
  const roots: string[] = [];
  for (const n of ROOT_COUNTS) {
    const { root } = await buildTree(leaves.slice(0, n));
    roots.push(`    (${n}, ${rsBytes(root, "    ")}),`);
  }
  return `// @generated por scripts/export-tree-vectors.ts; não editar à mão.
// Folha i = poseidon1(i). ROOTS: (n, raiz das n primeiras folhas), calculadas
// por scripts/lib/tree.ts, a mesma árvore que a família usa na prova.

pub const LEAVES: [[u8; 32]; ${LEAF_COUNT}] = [
${leaves.map((l) => `    ${rsBytes(l, "    ")},`).join("\n")}
];

pub const ROOTS: [(u32, [u8; 32]); ${ROOT_COUNTS.length}] = [
${roots.join("\n")}
];
`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  writeFileSync(TREE_VECTORS_PATH, await treeVectorsSource());
  console.log(`${TREE_VECTORS_PATH} gravado`);
}

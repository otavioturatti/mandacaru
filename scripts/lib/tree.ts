import { poseidon2 } from "./poseidon.ts";
import { buildTreeWith, type MerklePath, type MerkleTree } from "./shared/tree.ts";

export type { MerklePath, MerkleTree };

/**
 * Árvore Merkle esparsa: folha vazia = 0, nó = poseidon2(esquerda, direita).
 * A construção vive em shared/tree.ts, que o site (web/) também usa com o Poseidon
 * calculado no navegador; aqui ela usa o Poseidon dos scripts.
 */
export async function buildTree(leaves: bigint[], depth = 16): Promise<MerkleTree> {
  return buildTreeWith(poseidon2, leaves, depth);
}

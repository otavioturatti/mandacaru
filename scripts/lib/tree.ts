import { poseidon2 } from "./poseidon.ts";

export type MerklePath = { siblings: bigint[]; index: number };
export type MerkleTree = { root: bigint; depth: number; leaves: readonly bigint[]; path(index: number): MerklePath };

/**
 * Árvore Merkle esparsa: folha vazia = 0, nó = poseidon2(esquerda, direita).
 * Só calcula os nós com alguma folha embaixo; o resto vem dos "zeros" de cada nível.
 * Convenção do caminho (igual ao circuito): bit i de `index` = 0 quer dizer que o
 * nó atual está à esquerda no nível i.
 */
export async function buildTree(leaves: bigint[], depth = 16): Promise<MerkleTree> {
  if (leaves.length > 2 ** depth) {
    throw new RangeError(`${leaves.length} folhas não cabem numa árvore de profundidade ${depth}`);
  }
  const zeros = [0n];
  for (let i = 0; i < depth; i++) zeros.push(await poseidon2(zeros[i], zeros[i]));

  const levels: bigint[][] = [leaves.slice()];
  for (let i = 0; i < depth; i++) {
    const cur = levels[i];
    const next: bigint[] = [];
    for (let j = 0; j < cur.length; j += 2) next.push(await poseidon2(cur[j], cur[j + 1] ?? zeros[i]));
    levels.push(next);
  }

  return {
    root: levels[depth][0] ?? zeros[depth],
    depth,
    leaves: levels[0],
    path(index: number): MerklePath {
      if (!Number.isInteger(index) || index < 0 || index >= leaves.length) {
        throw new RangeError(`índice ${index} fora das ${leaves.length} folhas cadastradas`);
      }
      const siblings: bigint[] = [];
      for (let i = 0; i < depth; i++) siblings.push(levels[i][(index >> i) ^ 1] ?? zeros[i]);
      return { siblings, index };
    },
  };
}

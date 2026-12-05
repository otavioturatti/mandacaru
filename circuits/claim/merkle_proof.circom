pragma circom 2.1.9;

include "poseidon255.circom";
include "bits.circom";

// Recalcula a raiz de uma árvore Merkle de profundidade fixa a partir de uma
// folha, do índice dela e dos irmãos de cada nível. Nó = Poseidon255(esq, dir).
// Bit i do índice = 0: o nó atual fica à esquerda no nível i.
// A profundidade fixa impede apresentar um nó interno como se fosse folha.
template MerkleProof(depth) {
    signal input leaf;
    signal input leafIndex;
    signal input siblings[depth];
    signal output root;

    component bits = Num2Bits(depth);
    bits.in <== leafIndex;

    component hashers[depth];
    signal cur[depth + 1];
    signal swap[depth];
    cur[0] <== leaf;
    for (var i = 0; i < depth; i++) {
        // swap = bit * (irmão - atual): esquerda = atual + swap, direita = irmão - swap
        swap[i] <== bits.out[i] * (siblings[i] - cur[i]);
        hashers[i] = Poseidon255(2);
        hashers[i].in[0] <== cur[i] + swap[i];
        hashers[i].in[1] <== siblings[i] - swap[i];
        cur[i + 1] <== hashers[i].out;
    }
    root <== cur[depth];
}

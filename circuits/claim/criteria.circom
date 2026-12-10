pragma circom 2.1.9;

include "poseidon255.circom";
include "bits.circom";

// Critérios de uma campanha (v3): lista de municípios e renda máxima por pessoa.

// Prova que `value` é um dos n valores de `list`: o produto das diferenças é zero.
// No campo primo um produto só é zero se algum fator for zero, ou seja, se
// value == list[i] para algum i. São n - 1 multiplicações.
template AssertInList(n) {
    signal input value;
    signal input list[n];

    signal prod[n];
    prod[0] <== value - list[0];
    for (var i = 1; i < n; i++) {
        prod[i] <== prod[i - 1] * (value - list[i]);
    }
    prod[n - 1] === 0;
}

// Prova que in[0] <= in[1] para entradas que o chamador já provou estarem em [0, 2^n)
// (com Num2Bits(n)): a diferença in[1] - in[0] cabe em n bits.
// Por que basta: com as duas entradas em [0, 2^n), se in[0] > in[1] a diferença no campo
// vale R - (in[0] - in[1]) >= R - 2^n + 1, que não cabe em n bits (R > 2^(n+1) para
// n <= 252). Sem a faixa das entradas a conclusão não vale: com in[0] = R - 1 ("-1") e
// in[1] = 10, a diferença é 11. Por isso o nome tem "Assert" e o comentário fica aqui.
template AssertLessEqThan(n) {
    assert(n <= 252);
    signal input in[2];

    component diff = Num2Bits(n);
    diff.in <== in[1] - in[0];
}

// Raiz da árvore Merkle completa de 2^levels folhas (nó = Poseidon255(esq, dir)).
// h[0 .. n/2 - 1] juntam pares de folhas; h[n/2 + j] junta h[2j] e h[2j + 1]; a raiz é h[n - 2].
template ListRoot(levels) {
    var n = 1 << levels;
    signal input leaves[n];
    signal output root;

    component h[n - 1];
    for (var i = 0; i < n / 2; i++) {
        h[i] = Poseidon255(2);
        h[i].in[0] <== leaves[2 * i];
        h[i].in[1] <== leaves[2 * i + 1];
    }
    for (var i = n / 2; i < n - 1; i++) {
        h[i] = Poseidon255(2);
        h[i].in[0] <== h[2 * (i - n / 2)].out;
        h[i].in[1] <== h[2 * (i - n / 2) + 1].out;
    }
    root <== h[n - 2].out;
}

// criteriaHash = Poseidon255(raiz da árvore de 8 folhas sobre municipios, rendaMax),
// o mesmo valor que o contrato aid calcula ao abrir a campanha.
template CriteriaHash() {
    signal input municipios[8];
    signal input rendaMax;
    signal output out;

    component municipiosRoot = ListRoot(3);
    for (var i = 0; i < 8; i++) {
        municipiosRoot.leaves[i] <== municipios[i];
    }
    component h = Poseidon255(2);
    h.in[0] <== municipiosRoot.root;
    h.in[1] <== rendaMax;
    out <== h.out;
}

pragma circom 2.1.9;

// Circuito auxiliar, fora da cadeia: os scripts TypeScript usam o witness dele
// como oráculo do Poseidon255, para calcular commitments, folhas e a raiz da
// árvore com exatamente o mesmo código que o circuito do saque usa.
// Não é um circuito Caatinga e não gera prova nem verificador.
include "../claim/poseidon255.circom";

template Hash2() {
    signal input a;
    signal input b;
    signal output h1;
    signal output h2;

    component p1 = Poseidon255(1);
    p1.in[0] <== a;
    h1 <== p1.out;

    component p2 = Poseidon255(2);
    p2.in[0] <== a;
    p2.in[1] <== b;
    h2 <== p2.out;
}

component main = Hash2();

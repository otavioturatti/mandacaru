pragma circom 2.1.9;

// Decompõe `in` em n bits (o bit 0 é o menos significativo) e prova que
// in < 2^n: cada saída é 0 ou 1 e a soma ponderada reconstrói a entrada.
template Num2Bits(n) {
    signal input in;
    signal output out[n];

    var acc = 0;
    var weight = 1;
    for (var i = 0; i < n; i++) {
        out[i] <-- (in >> i) & 1;
        out[i] * (out[i] - 1) === 0;
        acc += out[i] * weight;
        weight += weight;
    }
    acc === in;
}

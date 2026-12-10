pragma circom 2.1.9;

// Controle negativo: o Num2Bits de bits.circom sem a restrição booleana. Os bits deixam
// de ser únicos (a soma ponderada aceita, por exemplo, out[0] = in e os outros zero), e o
// Picus tem de dizer que o circuito é sub-restrito. Se disser outra coisa, a ferramenta
// não está lendo este R1CS direito e as provas dos outros alvos não valem.
template Num2BitsSemBooleana(n) {
    signal input in;
    signal output out[n];

    var acc = 0;
    var weight = 1;
    for (var i = 0; i < n; i++) {
        out[i] <-- (in >> i) & 1;
        acc += out[i] * weight;
        weight += weight;
    }
    acc === in;
}

component main = Num2BitsSemBooleana(4);

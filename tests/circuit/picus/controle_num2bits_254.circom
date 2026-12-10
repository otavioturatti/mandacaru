pragma circom 2.1.9;

// Controle do primo: 2^254 < r (BLS12-381), então 254 bits são únicos; no BN254 (p < 2^254) não seriam.

include "../../../circuits/claim/bits.circom";

component main = Num2Bits(254);

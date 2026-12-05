pragma circom 2.1.9;

include "poseidon255.circom";
include "merkle_proof.circom";

// Saque do auxílio: prova, sem revelar qual, que quem saca conhece os segredos
// de uma família cadastrada na árvore da campanha, e produz um nullifier que só
// essa família pode produzir naquela campanha.
//
//   commitment    = Poseidon255(nullifierKey, secret)        folha da árvore
//   nullifierHash = Poseidon255(nullifierKey, scope)         impede saque duplo
//   scope         = hash(contrato aid, campaign_id)          um nullifier por campanha
//   recipientHash = hash(endereço que recebe)                amarrado na prova
template AidClaim(depth) {
    // privadas
    signal input nullifierKey;
    signal input secret;
    signal input pathSiblings[depth];
    signal input leafIndex;
    // públicas
    signal input root;
    signal input scope;
    signal input recipientHash;
    signal output nullifierHash;

    component commitment = Poseidon255(2);
    commitment.in[0] <== nullifierKey;
    commitment.in[1] <== secret;

    component merkle = MerkleProof(depth);
    merkle.leaf <== commitment.out;
    merkle.leafIndex <== leafIndex;
    for (var i = 0; i < depth; i++) {
        merkle.siblings[i] <== pathSiblings[i];
    }
    root === merkle.root;

    component nullifier = Poseidon255(2);
    nullifier.in[0] <== nullifierKey;
    nullifier.in[1] <== scope;
    nullifierHash <== nullifier.out;

    // O destinatário é sinal público, então trocá-lo invalida a prova. Defesa em
    // profundidade: um sinal público que não aparece em nenhuma restrição teria
    // ponto IC nulo na chave de verificação e poderia ser trocado à vontade. O
    // setup do snarkjs já acrescenta uma restrição por sinal público, e esta
    // garante o mesmo sem depender disso.
    signal recipientSq;
    recipientSq <== recipientHash * recipientHash;
}

component main {public [root, scope, recipientHash]} = AidClaim(16);

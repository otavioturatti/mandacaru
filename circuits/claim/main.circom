pragma circom 2.1.9;

include "poseidon255.circom";
include "merkle_proof.circom";
include "bits.circom";
include "criteria.circom";

// Saque do auxílio, v3 (cadastro único com critérios por campanha): prova, sem revelar
// qual, que quem saca conhece os segredos de uma família do cadastro, que o município
// dela está na lista da campanha e que a renda por pessoa dela não passa do limite da
// campanha; e produz um nullifier que só essa família pode produzir naquela campanha.
// Nem a família, nem o município, nem a renda aparecem nos sinais públicos.
//
//   familyCommit  = Poseidon255(nullifierKey, secret)          a família entrega só isto ao órgão
//   attrs         = Poseidon255(municipio, renda)              município IBGE; renda em centavos
//   leaf          = Poseidon255(familyCommit, attrs)           folha do cadastro (o órgão calcula)
//   criteriaHash  = Poseidon255(árvore8(municipios), rendaMax) o contrato calcula na abertura
//   nullifierHash = Poseidon255(nullifierKey, scope)           impede saque duplo
//   scope         = hash(contrato aid, campaign_id)            um nullifier por campanha
//   recipientHash = hash(endereço que recebe)                  amarrado na prova
//
// Sinais públicos, nesta ordem: nullifierHash (saída), root, scope, recipientHash,
// criteriaHash (as entradas públicas saem na ordem em que são declaradas abaixo).
template AidClaim(depth, nMunicipios) {
    assert(nMunicipios == 8); // CriteriaHash é a árvore de 8 folhas do desenho
    // privadas
    signal input nullifierKey;
    signal input secret;
    signal input municipio;
    signal input renda;
    signal input pathSiblings[depth];
    signal input leafIndex;
    signal input municipios[nMunicipios];
    signal input rendaMax;
    // públicas
    signal input root;
    signal input scope;
    signal input recipientHash;
    signal input criteriaHash;
    signal output nullifierHash;

    // A família está no cadastro: a folha dela, com o município e a renda que o órgão
    // registrou, está na árvore de raiz `root`.
    component familyCommit = Poseidon255(2);
    familyCommit.in[0] <== nullifierKey;
    familyCommit.in[1] <== secret;

    component attrs = Poseidon255(2);
    attrs.in[0] <== municipio;
    attrs.in[1] <== renda;

    component leaf = Poseidon255(2);
    leaf.in[0] <== familyCommit.out;
    leaf.in[1] <== attrs.out;

    component merkle = MerkleProof(depth);
    merkle.leaf <== leaf.out;
    merkle.leafIndex <== leafIndex;
    for (var i = 0; i < depth; i++) {
        merkle.siblings[i] <== pathSiblings[i];
    }
    root === merkle.root;

    component nullifier = Poseidon255(2);
    nullifier.in[0] <== nullifierKey;
    nullifier.in[1] <== scope;
    nullifierHash <== nullifier.out;

    // Os critérios privados são os da campanha: o hash deles é o sinal público que o
    // contrato calculou. Sem isto, a família poria o próprio município na lista.
    component criteria = CriteriaHash();
    for (var i = 0; i < nMunicipios; i++) {
        criteria.municipios[i] <== municipios[i];
    }
    criteria.rendaMax <== rendaMax;
    criteriaHash === criteria.out;

    // O município da família é um dos da lista.
    component inList = AssertInList(nMunicipios);
    inList.value <== municipio;
    for (var i = 0; i < nMunicipios; i++) {
        inList.list[i] <== municipios[i];
    }

    // renda e rendaMax em [0, 2^32) e renda <= rendaMax. As faixas são necessárias para a
    // comparação valer (ver AssertLessEqThan em criteria.circom).
    component rendaBits = Num2Bits(32);
    rendaBits.in <== renda;
    component rendaMaxBits = Num2Bits(32);
    rendaMaxBits.in <== rendaMax;
    component rendaLeq = AssertLessEqThan(32);
    rendaLeq.in[0] <== renda;
    rendaLeq.in[1] <== rendaMax;

    // O destinatário é sinal público, então trocá-lo invalida a prova. Defesa em
    // profundidade: um sinal público que não aparece em nenhuma restrição teria
    // ponto IC nulo na chave de verificação e poderia ser trocado à vontade. O
    // setup do snarkjs já acrescenta uma restrição por sinal público, e esta
    // garante o mesmo sem depender disso.
    signal recipientSq;
    recipientSq <== recipientHash * recipientHash;
}

component main {public [root, scope, recipientHash, criteriaHash]} = AidClaim(16, 8);

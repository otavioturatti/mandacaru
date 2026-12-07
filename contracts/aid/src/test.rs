#![cfg(test)]
extern crate std;

use crate::test_fixtures as fx;
use crate::{Aid, AidClient, AidError, CampaignStats, Proof, MAX_ENROLLED, R_BYTES};
use soroban_sdk::{
    crypto::bls12_381::{Bls12381Fr as Fr, Bls12381G1Affine as G1Affine, Bls12381G2Affine as G2Affine},
    testutils::Address as _,
    vec, Address, Bytes, Env, Vec, U256,
};

// Os contratos de verdade, compilados para WASM: o verifier com a VK embutida
// pelo `ctg zk build claim --embed-vk` e o token BRLt.
mod verifier_wasm {
    soroban_sdk::contractimport!(file = "../verifier/target/wasm32v1-none/release/verifier.wasm");
}
mod token_wasm {
    soroban_sdk::contractimport!(file = "../token/target/wasm32v1-none/release/token.wasm");
}

const AMOUNT: i128 = 5_000_000_000; // 500 BRLt com 7 casas
const ID: u32 = fx::CAMPAIGN_ID;

fn u256(env: &Env, b: &[u8; 32]) -> U256 {
    U256::from_be_bytes(env, &Bytes::from_array(env, b))
}

struct Ctx {
    env: Env,
    aid: Address,
    token: Address,
    verifier: Address,
    admin: Address,
}

fn setup() -> Ctx {
    let env = Env::default();
    env.mock_all_auths();
    let admin = Address::generate(&env);
    let verifier = env.register(verifier_wasm::WASM, (admin.clone(),));
    let token = env.register(token_wasm::WASM, (admin.clone(),));
    // Endereço fixo: o scope da prova do fixture foi calculado para ele.
    let aid = Address::from_str(&env, fx::AID_ID);
    env.register_at(&aid, Aid, (admin.clone(), verifier.clone(), token.clone()));
    Ctx { env, aid, token, verifier, admin }
}

impl Ctx {
    fn aid(&self) -> AidClient<'_> {
        AidClient::new(&self.env, &self.aid)
    }
    fn token(&self) -> token_wasm::Client<'_> {
        token_wasm::Client::new(&self.env, &self.token)
    }
    fn commitments(&self) -> Vec<U256> {
        let mut v = Vec::new(&self.env);
        for c in fx::COMMITMENTS.iter() {
            v.push_back(u256(&self.env, c));
        }
        v
    }
    fn root(&self) -> U256 {
        u256(&self.env, &fx::ROOT)
    }
    fn nullifier(&self) -> U256 {
        u256(&self.env, &fx::NULLIFIER)
    }
    fn r(&self) -> U256 {
        u256(&self.env, &R_BYTES)
    }
    fn recipient(&self) -> Address {
        Address::from_str(&self.env, fx::RECIPIENT)
    }
    fn proof(&self) -> Proof {
        Proof {
            a: G1Affine::from_array(&self.env, &fx::PROOF_A),
            b: G2Affine::from_array(&self.env, &fx::PROOF_B),
            c: G1Affine::from_array(&self.env, &fx::PROOF_C),
        }
    }
    /// Cadastra as 4 famílias do fixture e abre a campanha com a raiz certa.
    fn open(&self) {
        self.aid().enroll(&ID, &self.commitments());
        self.aid().open_campaign(&ID, &self.root(), &AMOUNT);
    }
    /// Abre a campanha e financia o pool para as 4 famílias.
    fn open_funded(&self) {
        self.open();
        self.token().mint(&self.aid, &(AMOUNT * 4));
    }
    fn try_claim_with(&self, recipient: &Address, nullifier: &U256, proof: &Proof) -> Result<(), AidError> {
        try_claim_on(&self.aid(), ID, recipient, nullifier, proof)
    }
}

fn try_claim_on(aid: &AidClient, id: u32, recipient: &Address, nullifier: &U256, proof: &Proof) -> Result<(), AidError> {
    match aid.try_claim(&id, recipient, nullifier, proof) {
        Ok(_) => Ok(()),
        Err(Ok(e)) => Err(e),
        Err(Err(e)) => panic!("erro inesperado fora do AidError: {e:?}"),
    }
}

#[test]
fn claim_valid_pays_recipient_and_marks_spent() {
    let t = setup();
    t.open_funded();
    assert!(!t.aid().is_spent(&ID, &t.nullifier()));
    t.aid().claim(&ID, &t.recipient(), &t.nullifier(), &t.proof());
    assert_eq!(t.token().balance(&t.recipient()), AMOUNT);
    assert_eq!(t.token().balance(&t.aid), AMOUNT * 3);
    assert!(t.aid().is_spent(&ID, &t.nullifier()));
    assert_eq!(
        t.aid().stats(&ID),
        CampaignStats { enrolled: 4, claimed: 1, paid: AMOUNT, amount: AMOUNT, root: t.root(), open: true }
    );
}

#[test]
fn claim_needs_no_signature_from_anyone() {
    // O relayer só envia a transação: nem a família nem o destinatário assinam nada.
    let t = setup();
    t.open_funded();
    t.env.set_auths(&[]);
    t.aid().claim(&ID, &t.recipient(), &t.nullifier(), &t.proof());
    assert_eq!(t.token().balance(&t.recipient()), AMOUNT);
}

#[test]
fn claim_rejects_tampered_proof() {
    let t = setup();
    t.open_funded();
    let mut p = t.proof();
    p.c = p.a.clone(); // ponto válido da curva, prova errada
    assert_eq!(t.try_claim_with(&t.recipient(), &t.nullifier(), &p), Err(AidError::InvalidProof));
    assert!(!t.aid().is_spent(&ID, &t.nullifier()));
    assert_eq!(t.token().balance(&t.recipient()), 0);
}

#[test]
fn claim_rejects_corrupted_proof_bytes() {
    let t = setup();
    t.open_funded();
    let mut a = fx::PROOF_A;
    a[95] ^= 1; // deixa de ser ponto da curva
    let mut p = t.proof();
    p.a = G1Affine::from_array(&t.env, &a);
    assert_eq!(t.try_claim_with(&t.recipient(), &t.nullifier(), &p), Err(AidError::InvalidProof));
    assert!(!t.aid().is_spent(&ID, &t.nullifier()));
}

#[test]
fn claim_rejects_swapped_recipient() {
    let t = setup();
    t.open_funded();
    let thief = Address::generate(&t.env);
    assert_eq!(t.try_claim_with(&thief, &t.nullifier(), &t.proof()), Err(AidError::InvalidProof));
    assert_eq!(t.token().balance(&thief), 0);
    assert!(!t.aid().is_spent(&ID, &t.nullifier()));
}

#[test]
fn claim_rejects_replay() {
    let t = setup();
    t.open_funded();
    t.aid().claim(&ID, &t.recipient(), &t.nullifier(), &t.proof());
    assert_eq!(t.try_claim_with(&t.recipient(), &t.nullifier(), &t.proof()), Err(AidError::AlreadyClaimed));
    assert_eq!(t.token().balance(&t.recipient()), AMOUNT);
    assert_eq!(t.aid().stats(&ID).claimed, 1);
}

#[test]
fn claim_rejects_aliased_nullifier() {
    // n + R vira o mesmo sinal para o verificador (Fr reduz módulo R), mas seria
    // outra chave de gasto: sem esta checagem a mesma família sacaria duas vezes.
    let t = setup();
    t.open_funded();
    let aliased = t.nullifier().add(&t.r());
    assert_eq!(t.try_claim_with(&t.recipient(), &aliased, &t.proof()), Err(AidError::NonCanonicalNullifier));
    t.aid().claim(&ID, &t.recipient(), &t.nullifier(), &t.proof());
    assert_eq!(t.try_claim_with(&t.recipient(), &aliased, &t.proof()), Err(AidError::NonCanonicalNullifier));
    assert_eq!(t.token().balance(&t.recipient()), AMOUNT);
}

#[test]
fn verifier_accepts_nullifier_plus_r_so_the_aid_check_is_needed() {
    // Por que a checagem #5 é necessária, com a prova real e o WASM real do verifier:
    // n e n + R viram o mesmo Fr, o verifier aceita a prova para os dois, mas como
    // U256 eles são chaves de gasto diferentes. Sem a checagem, n + R seria um
    // segundo saque da mesma família (issue #339 do Caatinga).
    let t = setup();
    let env = &t.env;
    let n = t.nullifier();
    let aliased = n.add(&t.r());
    assert_ne!(aliased, n);
    assert_eq!(Fr::from_u256(aliased.clone()).to_u256(), n);
    let signals = |nullifier: &U256| -> Vec<Fr> {
        vec![
            env,
            Fr::from_u256(nullifier.clone()),
            Fr::from_u256(t.root()),
            Fr::from_u256(u256(env, &fx::SCOPE)),
            Fr::from_u256(u256(env, &fx::RECIPIENT_HASH)),
        ]
    };
    let verifier = crate::VerifierClient::new(env, &t.verifier);
    assert!(verifier.verify_proof_embedded(&t.proof(), &signals(&n)));
    assert!(verifier.verify_proof_embedded(&t.proof(), &signals(&aliased)));
}

#[test]
fn claim_rejects_other_nullifier_with_the_same_proof() {
    // O nullifier é sinal público: trocá-lo por outro valor do campo invalida a prova.
    let t = setup();
    t.open_funded();
    let other = t.nullifier().add(&U256::from_u32(&t.env, 1));
    assert_eq!(t.try_claim_with(&t.recipient(), &other, &t.proof()), Err(AidError::InvalidProof));
    assert!(!t.aid().is_spent(&ID, &other));
    assert!(!t.aid().is_spent(&ID, &t.nullifier()));
    assert_eq!(t.token().balance(&t.recipient()), 0);
}

#[test]
fn proof_for_one_campaign_fails_in_another_with_the_same_list() {
    // O escopo (endereço do aid e campanha) é sinal público e vem do contrato:
    // a mesma lista e a mesma raiz na campanha 2 não aceitam a prova da campanha 1.
    let t = setup();
    t.open_funded();
    let id2 = ID + 1;
    t.aid().enroll(&id2, &t.commitments());
    t.aid().open_campaign(&id2, &t.root(), &AMOUNT);
    t.token().mint(&t.aid, &(AMOUNT * 4));
    assert_eq!(try_claim_on(&t.aid(), id2, &t.recipient(), &t.nullifier(), &t.proof()), Err(AidError::InvalidProof));
    assert!(!t.aid().is_spent(&id2, &t.nullifier()));
    t.aid().claim(&ID, &t.recipient(), &t.nullifier(), &t.proof());
    assert_eq!(t.token().balance(&t.recipient()), AMOUNT);
}

#[test]
fn proof_for_one_aid_fails_in_another_deployment() {
    // Outro aid, com o mesmo verifier, o mesmo token, a mesma lista e a mesma raiz,
    // tem outro endereço, logo outro escopo: a prova feita para o primeiro não vale.
    let t = setup();
    let other = t.env.register(Aid, (t.admin.clone(), t.verifier.clone(), t.token.clone()));
    let aid2 = AidClient::new(&t.env, &other);
    aid2.enroll(&ID, &t.commitments());
    aid2.open_campaign(&ID, &t.root(), &AMOUNT);
    t.token().mint(&other, &(AMOUNT * 4));
    assert_eq!(try_claim_on(&aid2, ID, &t.recipient(), &t.nullifier(), &t.proof()), Err(AidError::InvalidProof));
    assert!(!aid2.is_spent(&ID, &t.nullifier()));
    assert_eq!(t.token().balance(&t.recipient()), 0);
    // Controle positivo: no aid para o qual a prova foi feita, ela paga.
    t.open_funded();
    t.aid().claim(&ID, &t.recipient(), &t.nullifier(), &t.proof());
    assert_eq!(t.token().balance(&t.recipient()), AMOUNT);
}

#[test]
fn claim_rejects_unknown_campaign() {
    let t = setup();
    assert_eq!(t.try_claim_with(&t.recipient(), &t.nullifier(), &t.proof()), Err(AidError::CampaignNotFound));
}

#[test]
fn claim_rejects_closed_campaign() {
    let t = setup();
    t.open_funded();
    t.aid().close_campaign(&ID);
    assert_eq!(t.try_claim_with(&t.recipient(), &t.nullifier(), &t.proof()), Err(AidError::CampaignClosed));
    assert!(!t.aid().stats(&ID).open);
}

#[test]
fn claim_with_other_root_fails() {
    let t = setup();
    t.aid().enroll(&ID, &t.commitments());
    let other_root = t.root().add(&U256::from_u32(&t.env, 1));
    t.aid().open_campaign(&ID, &other_root, &AMOUNT);
    t.token().mint(&t.aid, &(AMOUNT * 4));
    assert_eq!(t.try_claim_with(&t.recipient(), &t.nullifier(), &t.proof()), Err(AidError::InvalidProof));
}

#[test]
fn claim_without_funds_reverts_and_keeps_nullifier_unspent() {
    let t = setup();
    t.open(); // sem financiar o pool
    assert!(t.aid().try_claim(&ID, &t.recipient(), &t.nullifier(), &t.proof()).is_err());
    assert!(!t.aid().is_spent(&ID, &t.nullifier()));
    assert_eq!(t.aid().stats(&ID).claimed, 0);
    // Depois de financiado, a mesma prova funciona.
    t.token().mint(&t.aid, &AMOUNT);
    t.aid().claim(&ID, &t.recipient(), &t.nullifier(), &t.proof());
    assert_eq!(t.token().balance(&t.recipient()), AMOUNT);
}

#[test]
fn enroll_after_open_is_frozen() {
    let t = setup();
    t.open_funded();
    assert_eq!(t.aid().try_enroll(&ID, &t.commitments()), Err(Ok(AidError::EnrollmentFrozen)));
}

#[test]
fn enroll_accumulates_batches_and_publishes_commitments() {
    let t = setup();
    let all = t.commitments();
    assert_eq!(t.aid().enroll(&ID, &all.slice(0..1)), 1);
    assert_eq!(t.aid().enroll(&ID, &all.slice(1..4)), 4);
    assert_eq!(t.aid().commitments(&ID), all);
    assert_eq!(t.aid().commitments(&99), Vec::new(&t.env));
}

#[test]
fn enroll_rejects_noncanonical_commitment() {
    let t = setup();
    let mut v = Vec::new(&t.env);
    v.push_back(t.r());
    assert_eq!(t.aid().try_enroll(&ID, &v), Err(Ok(AidError::NonCanonicalCommitment)));
}

#[test]
fn open_rejects_noncanonical_root() {
    let t = setup();
    assert_eq!(t.aid().try_open_campaign(&ID, &t.r(), &AMOUNT), Err(Ok(AidError::NonCanonicalRoot)));
}

#[test]
fn open_rejects_non_positive_amount() {
    let t = setup();
    assert_eq!(t.aid().try_open_campaign(&ID, &t.root(), &0), Err(Ok(AidError::InvalidAmount)));
}

#[test]
fn open_twice_fails() {
    let t = setup();
    t.open();
    assert_eq!(t.aid().try_open_campaign(&ID, &t.root(), &AMOUNT), Err(Ok(AidError::CampaignExists)));
}

#[test]
fn close_twice_fails_and_unknown_campaign_has_no_stats() {
    let t = setup();
    assert_eq!(t.aid().try_close_campaign(&ID), Err(Ok(AidError::CampaignNotFound)));
    assert_eq!(t.aid().try_stats(&ID), Err(Ok(AidError::CampaignNotFound)));
    t.open();
    t.aid().close_campaign(&ID);
    assert_eq!(t.aid().try_close_campaign(&ID), Err(Ok(AidError::CampaignClosed)));
}

#[test]
fn only_admin_manages_campaigns() {
    let t = setup();
    t.open(); // com a assinatura simulada: cadastra e abre a campanha ID
    t.env.set_auths(&[]);
    // Sem a assinatura da admin, cada chamada cai na autorização do host (Err(Err(_))),
    // e não numa regra do contrato (Err(Ok(AidError))): a campanha existe e está aberta.
    let other = ID + 1;
    assert!(matches!(t.aid().try_enroll(&other, &t.commitments()), Err(Err(_))));
    assert!(matches!(t.aid().try_open_campaign(&other, &t.root(), &AMOUNT), Err(Err(_))));
    assert!(matches!(t.aid().try_close_campaign(&ID), Err(Err(_))));
    assert!(t.aid().stats(&ID).open);
}

/// Endereços cuja assinatura o host exigiu na última chamada (com mock_all_auths, ele registra todas).
fn signers(t: &Ctx) -> std::vec::Vec<Address> {
    t.env.auths().into_iter().map(|(who, _)| who).collect()
}

#[test]
fn campaign_calls_require_exactly_the_admin_signature() {
    let t = setup();
    // Não basta "alguma assinatura": tem de ser a da admin gravada no construtor, e só ela.
    t.aid().enroll(&ID, &t.commitments());
    assert_eq!(signers(&t), std::vec![t.admin.clone()]);
    t.aid().open_campaign(&ID, &t.root(), &AMOUNT);
    assert_eq!(signers(&t), std::vec![t.admin.clone()]);
    t.aid().close_campaign(&ID);
    assert_eq!(signers(&t), std::vec![t.admin.clone()]);
}

#[test]
fn enroll_caps_at_max_enrolled() {
    let t = setup();
    t.env.cost_estimate().budget().reset_unlimited();
    let batch = |start: u32, n: u32| {
        let mut v = Vec::new(&t.env);
        for i in start..start + n {
            v.push_back(U256::from_u32(&t.env, i + 1));
        }
        v
    };
    for k in 0..(MAX_ENROLLED / 64) {
        t.aid().enroll(&ID, &batch(k * 64, 64));
    }
    assert_eq!(t.aid().commitments(&ID).len(), MAX_ENROLLED);
    assert_eq!(t.aid().try_enroll(&ID, &batch(MAX_ENROLLED, 1)), Err(Ok(AidError::EnrollmentFull)));
    assert_eq!(t.aid().commitments(&ID).len(), MAX_ENROLLED);
}

#[test]
fn scope_and_recipient_hash_match_ts_vectors() {
    let t = setup();
    assert_eq!(t.aid().scope_of(&ID), u256(&t.env, &fx::SCOPE));
    assert_eq!(t.aid().recipient_hash_of(&t.recipient()), u256(&t.env, &fx::RECIPIENT_HASH));
    assert_ne!(t.aid().scope_of(&(ID + 1)), u256(&t.env, &fx::SCOPE));
}

#[test]
fn spent_nullifier_is_persistent_with_a_120_day_ttl() {
    // A defesa contra replay depende disto: uma entrada temporária seria apagada no
    // fim do prazo e reabriria o saque; a persistente arquivada volta como gasta.
    use soroban_sdk::testutils::storage::Persistent as _;
    let t = setup();
    t.open_funded();
    t.aid().claim(&ID, &t.recipient(), &t.nullifier(), &t.proof());
    let key = crate::DataKey::Spent(ID, t.nullifier());
    t.env.as_contract(&t.aid, || {
        assert!(t.env.storage().persistent().has(&key));
        assert!(!t.env.storage().temporary().has(&key));
        assert_eq!(t.env.storage().persistent().get_ttl(&key), 120 * 17_280);
    });
}

#[test]
fn valid_claim_publishes_the_claimed_event() {
    use soroban_sdk::{testutils::Events as _, Event as _};
    let t = setup();
    t.open_funded();
    t.aid().claim(&ID, &t.recipient(), &t.nullifier(), &t.proof());
    let expected = crate::Claimed { campaign_id: ID, nullifier_hash: t.nullifier() }.to_xdr(&t.env, &t.aid);
    assert!(t.env.events().all().events().contains(&expected));
}

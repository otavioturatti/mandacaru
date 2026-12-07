#![cfg(test)]
extern crate std;

use crate::test_fixtures as fx;
use crate::{Aid, AidClient, AidError, CampaignStats, Proof, MAX_ENROLLED, PAGE_SIZE, R_BYTES};
use soroban_sdk::{
    contracttype,
    crypto::bls12_381::{Bls12381Fr as Fr, Bls12381G1Affine as G1Affine, Bls12381G2Affine as G2Affine},
    testutils::{Address as _, Ledger as _},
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
// O próprio aid compilado (o mesmo WASM da testnet, conferido pelo check:wasm), para os
// testes que precisam do erro exato do host: no aid nativo, qualquer erro que não seja
// do AidError chega como Error(Context, InvalidAction).
mod aid_wasm {
    soroban_sdk::contractimport!(file = "target/wasm32v1-none/release/aid.wasm");
}

const AMOUNT: i128 = 5_000_000_000; // 500 BRLt com 7 casas
const ID: u32 = fx::CAMPAIGN_ID;
const DAY: u64 = 86_400;
const T0: u64 = 1_765_000_000; // "agora" nos testes
const UNTIL: u64 = T0 + 30 * DAY; // prazo de saque das campanhas dos testes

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
    setup_on(Aid)
}

/// Igual ao setup(), com o aid em WASM.
fn setup_wasm() -> Ctx {
    setup_on(aid_wasm::WASM)
}

fn setup_on<C: soroban_sdk::testutils::Register>(contract: C) -> Ctx {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(T0);
    let admin = Address::generate(&env);
    let verifier = env.register(verifier_wasm::WASM, ());
    let token = env.register(token_wasm::WASM, (admin.clone(),));
    // Endereço fixo: o scope da prova do fixture foi calculado para ele.
    let aid = Address::from_str(&env, fx::AID_ID);
    env.register_at(&aid, contract, (admin.clone(), verifier.clone(), token.clone()));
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
    /// Cadastra as 4 famílias do fixture e abre a campanha: o contrato calcula a raiz.
    fn open(&self) {
        self.aid().enroll(&ID, &self.commitments());
        self.aid().open_campaign(&ID, &AMOUNT, &UNTIL);
    }
    /// Um doador qualquer põe `amount` na campanha `id`.
    fn fund(&self, id: u32, amount: i128) -> Address {
        let donor = Address::generate(&self.env);
        self.token().mint(&donor, &amount);
        self.aid().fund(&id, &donor, &amount);
        donor
    }
    /// Abre a campanha e financia o saque das 4 famílias.
    fn open_funded(&self) {
        self.open();
        self.fund(ID, AMOUNT * 4);
    }
    fn try_claim_with(&self, recipient: &Address, nullifier: &U256, proof: &Proof) -> Result<(), AidError> {
        try_claim_on(&self.aid(), ID, recipient, nullifier, proof)
    }
    fn claim(&self) {
        self.aid().claim(&ID, &self.recipient(), &self.nullifier(), &self.proof());
    }
    fn small(&self, from: u32, n: u32) -> Vec<U256> {
        let mut v = Vec::new(&self.env);
        for i in from..from + n {
            v.push_back(U256::from_u32(&self.env, i + 1));
        }
        v
    }
}

fn try_claim_on(aid: &AidClient, id: u32, recipient: &Address, nullifier: &U256, proof: &Proof) -> Result<(), AidError> {
    match aid.try_claim(&id, recipient, nullifier, proof) {
        Ok(_) => Ok(()),
        Err(Ok(e)) => Err(e),
        Err(Err(e)) => panic!("erro inesperado fora do AidError: {e:?}"),
    }
}

/// Endereços cuja assinatura o host exigiu na última chamada (com mock_all_auths, ele registra todas).
fn signers(t: &Ctx) -> std::vec::Vec<Address> {
    t.env.auths().into_iter().map(|(who, _)| who).collect()
}

/// Chama `func` no aid em WASM esperando que o host derrube a chamada, e devolve o erro
/// que a derrubou. Para erros de fora do AidError, a chamada só devolve
/// Error(Context, InvalidAction); o erro de verdade fica no evento de diagnóstico do trap.
fn trap_error(t: &Ctx, func: &str, args: Vec<soroban_sdk::Val>) -> std::string::String {
    use soroban_sdk::testutils::Logs as _;
    let symbol = soroban_sdk::Symbol::new(&t.env, func);
    let r = t.env.try_invoke_contract::<soroban_sdk::Val, soroban_sdk::Error>(&t.aid, &symbol, args);
    assert!(matches!(r, Err(Ok(_))), "esperava um erro do host, veio {r:?}");
    let marker = std::format!("\"VM call trapped with HostError\", {func}, ");
    let logs = t.env.logs().all();
    let found = logs.iter().rev().find_map(|l| l.split_once(marker.as_str()));
    match found {
        Some((_, rest)) => rest.trim_end_matches(']').into(),
        None => panic!("nenhum trap de {func} nos diagnósticos: {logs:?}"),
    }
}

/// Os eventos de diagnóstico da última chamada, em texto.
fn diagnostics(t: &Ctx) -> std::vec::Vec<std::string::String> {
    t.env.host().get_diagnostic_events().unwrap().0.iter().map(|d| std::format!("{d}")).collect()
}

/// Endereço em texto (C... ou G...), como os diagnósticos o mostram.
fn strkey(a: &Address) -> std::string::String {
    let s = a.to_string();
    let mut buf = std::vec![0u8; s.len() as usize];
    s.copy_into_slice(&mut buf);
    std::string::String::from_utf8(buf).unwrap()
}

// ------------------------------------------------------------------ saque

#[test]
fn claim_valid_pays_recipient_and_marks_spent() {
    let t = setup();
    t.open_funded();
    assert!(!t.aid().is_spent(&ID, &t.nullifier()));
    t.claim();
    assert_eq!(t.token().balance(&t.recipient()), AMOUNT);
    assert_eq!(t.token().balance(&t.aid), AMOUNT * 3);
    assert!(t.aid().is_spent(&ID, &t.nullifier()));
    assert_eq!(
        t.aid().stats(&ID),
        CampaignStats {
            enrolled: 4,
            claimed: 1,
            paid: AMOUNT,
            amount: AMOUNT,
            balance: AMOUNT * 3,
            claim_until: UNTIL,
            root: t.root(),
            open: true,
        }
    );
}

#[test]
fn claim_needs_no_signature_from_anyone() {
    // O relayer só envia a transação: nem a família nem o destinatário assinam nada.
    let t = setup();
    t.open_funded();
    t.env.set_auths(&[]);
    t.claim();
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
    t.claim();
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
    t.claim();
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
    assert_eq!(t.aid().open_campaign(&id2, &AMOUNT, &UNTIL), t.root());
    t.fund(id2, AMOUNT * 4);
    assert_eq!(try_claim_on(&t.aid(), id2, &t.recipient(), &t.nullifier(), &t.proof()), Err(AidError::InvalidProof));
    assert!(!t.aid().is_spent(&id2, &t.nullifier()));
    t.claim();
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
    assert_eq!(aid2.open_campaign(&ID, &AMOUNT, &UNTIL), t.root());
    let donor = Address::generate(&t.env);
    t.token().mint(&donor, &(AMOUNT * 4));
    aid2.fund(&ID, &donor, &(AMOUNT * 4));
    assert_eq!(try_claim_on(&aid2, ID, &t.recipient(), &t.nullifier(), &t.proof()), Err(AidError::InvalidProof));
    assert!(!aid2.is_spent(&ID, &t.nullifier()));
    assert_eq!(t.token().balance(&t.recipient()), 0);
    // Controle positivo: no aid para o qual a prova foi feita, ela paga.
    t.open_funded();
    t.claim();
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
fn proof_for_another_list_fails() {
    // A raiz é calculada pelo contrato a partir da lista cadastrada: com uma
    // família a mais, a raiz muda e a prova feita para a lista de 4 não passa.
    let t = setup();
    let mut list = t.commitments();
    list.push_back(U256::from_u32(&t.env, 7));
    t.aid().enroll(&ID, &list);
    let root = t.aid().open_campaign(&ID, &AMOUNT, &UNTIL);
    assert_ne!(root, t.root());
    t.fund(ID, AMOUNT * 5);
    assert_eq!(t.try_claim_with(&t.recipient(), &t.nullifier(), &t.proof()), Err(AidError::InvalidProof));
}

#[test]
fn claim_without_funds_is_refused_and_keeps_nullifier_unspent() {
    let t = setup();
    t.open(); // ninguém doou ainda
    assert_eq!(t.try_claim_with(&t.recipient(), &t.nullifier(), &t.proof()), Err(AidError::InsufficientFunds));
    assert!(!t.aid().is_spent(&ID, &t.nullifier()));
    assert_eq!(t.aid().stats(&ID).claimed, 0);
    // Depois de financiada, a mesma prova funciona.
    t.fund(ID, AMOUNT);
    t.claim();
    assert_eq!(t.token().balance(&t.recipient()), AMOUNT);
    assert_eq!(t.aid().stats(&ID).balance, 0);
}

#[test]
fn replay_without_funds_gets_insufficient_funds_and_then_already_claimed() {
    // Família que já sacou, numa campanha sem saldo para mais um saque: recebe
    // InsufficientFunds (#17), porque o saldo é conferido antes do nullifier. Depois de
    // uma nova doação, recebe AlreadyClaimed (#7). Nos dois casos, nada é pago.
    let t = setup();
    t.open();
    t.fund(ID, AMOUNT); // saldo para um saque só
    t.claim();
    assert_eq!(t.aid().stats(&ID).balance, 0);
    assert_eq!(t.try_claim_with(&t.recipient(), &t.nullifier(), &t.proof()), Err(AidError::InsufficientFunds));
    t.fund(ID, AMOUNT);
    assert_eq!(t.try_claim_with(&t.recipient(), &t.nullifier(), &t.proof()), Err(AidError::AlreadyClaimed));
    assert_eq!(t.token().balance(&t.recipient()), AMOUNT);
    let s = t.aid().stats(&ID);
    assert_eq!((s.claimed, s.balance), (1, AMOUNT));
}

#[test]
fn campaigns_have_separate_balances() {
    // O contrato guarda o dinheiro da campanha 1, mas a campanha 2 não tem saldo:
    // o saque nela é recusado por falta de saldo, antes até de olhar a prova.
    let t = setup();
    t.open_funded();
    let id2 = ID + 1;
    t.aid().enroll(&id2, &t.commitments());
    t.aid().open_campaign(&id2, &AMOUNT, &UNTIL);
    assert_eq!(t.token().balance(&t.aid), AMOUNT * 4);
    assert_eq!(try_claim_on(&t.aid(), id2, &t.recipient(), &t.nullifier(), &t.proof()), Err(AidError::InsufficientFunds));
    assert_eq!(t.aid().stats(&ID).balance, AMOUNT * 4);
    assert_eq!(t.aid().stats(&id2).balance, 0);
}

#[test]
fn claim_until_the_deadline_and_not_after() {
    let t = setup();
    t.open_funded();
    t.env.ledger().set_timestamp(UNTIL + 1);
    assert_eq!(t.try_claim_with(&t.recipient(), &t.nullifier(), &t.proof()), Err(AidError::ClaimWindowOver));
    assert!(!t.aid().is_spent(&ID, &t.nullifier()));
    t.env.ledger().set_timestamp(UNTIL);
    t.claim();
    assert_eq!(t.token().balance(&t.recipient()), AMOUNT);
}

#[test]
fn closed_campaign_after_the_deadline_refuses_claim_and_fund_as_closed() {
    // Fechada e vencida ao mesmo tempo: o saque e a doação recebem CampaignClosed (#2),
    // e não ClaimWindowOver (#15), porque a campanha fechada é conferida primeiro.
    let t = setup();
    t.open_funded();
    t.aid().close_campaign(&ID);
    t.env.ledger().set_timestamp(UNTIL + 1);
    assert_eq!(t.try_claim_with(&t.recipient(), &t.nullifier(), &t.proof()), Err(AidError::CampaignClosed));
    assert!(!t.aid().is_spent(&ID, &t.nullifier()));
    let donor = Address::generate(&t.env);
    t.token().mint(&donor, &AMOUNT);
    assert_eq!(t.aid().try_fund(&ID, &donor, &AMOUNT), Err(Ok(AidError::CampaignClosed)));
    assert_eq!(t.token().balance(&donor), AMOUNT);
}

#[test]
fn claim_is_refused_once_every_enrolled_family_was_paid() {
    // Só com prova forjada haveria mais saques que cadastros; o contrato não deixa.
    // O estado "todas sacaram" é montado direto no armazenamento, porque o
    // fixture tem a prova de uma família só.
    let t = setup();
    t.open_funded();
    t.env.as_contract(&t.aid, || {
        let key = crate::DataKey::Campaign(ID);
        let mut s: CampaignStats = t.env.storage().persistent().get(&key).unwrap();
        s.claimed = s.enrolled;
        t.env.storage().persistent().set(&key, &s);
    });
    assert_eq!(t.try_claim_with(&t.recipient(), &t.nullifier(), &t.proof()), Err(AidError::AllClaimed));
    // A recusa vem antes de olhar a prova: com a prova adulterada, o erro continua #16.
    let mut forged = t.proof();
    forged.c = forged.a.clone();
    assert_eq!(t.try_claim_with(&t.recipient(), &t.nullifier(), &forged), Err(AidError::AllClaimed));
    assert!(!t.aid().is_spent(&ID, &t.nullifier()));
    assert_eq!(t.token().balance(&t.recipient()), 0);
}

// ------------------------------------------------------------------ cadastro

#[test]
fn enroll_after_open_is_frozen() {
    let t = setup();
    t.open_funded();
    assert_eq!(t.aid().try_enroll(&(ID), &t.small(100, 1)), Err(Ok(AidError::EnrollmentFrozen)));
}

#[test]
fn root_is_the_same_however_the_list_is_batched() {
    let t = setup();
    let all = t.commitments();
    assert_eq!(t.aid().enroll(&ID, &all.slice(0..1)), 1);
    assert_eq!(t.aid().enroll(&ID, &all.slice(1..4)), 4);
    assert_eq!(t.aid().commitments(&ID, &0), all);
    assert_eq!(t.aid().commitments(&99, &0), Vec::new(&t.env));
    // A raiz que o contrato calcula é a que a família usou na prova (scripts/lib/tree.ts).
    assert_eq!(t.aid().open_campaign(&ID, &AMOUNT, &UNTIL), t.root());
    assert_eq!(t.aid().stats(&ID).root, t.root());
    t.fund(ID, AMOUNT);
    t.claim();
    assert_eq!(t.token().balance(&t.recipient()), AMOUNT);
}

#[test]
fn enroll_rejects_noncanonical_commitment() {
    let t = setup();
    let mut v = Vec::new(&t.env);
    v.push_back(t.r());
    assert_eq!(t.aid().try_enroll(&ID, &v), Err(Ok(AidError::NonCanonicalCommitment)));
}

#[test]
fn enroll_rejects_a_repeated_commitment() {
    use soroban_sdk::{testutils::Events as _, Event as _};
    let t = setup();
    t.aid().enroll(&ID, &t.small(0, 3));
    let enrolled = crate::Enrolled { campaign_id: ID, total: 3 }.to_xdr(&t.env, &t.aid);
    assert!(t.env.events().all().events().contains(&enrolled));
    // Repetido em outro lote...
    assert_eq!(t.aid().try_enroll(&ID, &t.small(2, 2)), Err(Ok(AidError::DuplicateCommitment)));
    // ...e dentro do mesmo lote.
    let mut v = t.small(10, 2);
    v.push_back(U256::from_u32(&t.env, 11));
    assert_eq!(t.aid().try_enroll(&ID, &v), Err(Ok(AidError::DuplicateCommitment)));
    // Lote recusado não grava nada: nem a lista, nem a marca de cadastrado dos
    // compromissos que vieram antes do repetido (11 e 12 entram depois, num lote válido).
    assert_eq!(t.aid().commitments(&ID, &0), t.small(0, 3));
    assert_eq!(t.aid().enroll(&ID, &t.small(10, 2)), 5);
    // Outra campanha pode ter o mesmo compromisso.
    assert_eq!(t.aid().enroll(&(ID + 1), &t.small(0, 3)), 3);
}

#[test]
fn commitments_are_published_in_pages() {
    let t = setup();
    t.env.cost_estimate().budget().reset_unlimited();
    for k in 0..10 {
        t.aid().enroll(&ID, &t.small(k * 30, 30));
    }
    assert_eq!(t.aid().commitments(&ID, &0), t.small(0, PAGE_SIZE));
    assert_eq!(t.aid().commitments(&ID, &1), t.small(PAGE_SIZE, 300 - PAGE_SIZE));
    assert_eq!(t.aid().commitments(&ID, &2), Vec::new(&t.env));
}

/// Nós de uma árvore em que todas as folhas valem `leaf`: z(0) = leaf e
/// z(i + 1) = H(z(i), z(i)). Em qualquer quantidade de folhas, a fronteira dessa
/// árvore tem z(i) no nível i, e a raiz da árvore cheia é z(16).
fn uniform_levels(env: &Env, leaf: &U256) -> std::vec::Vec<U256> {
    let mut h = crate::tree::Hasher::new(env);
    let mut z = std::vec![leaf.clone()];
    for i in 0..crate::tree::DEPTH as usize {
        let up = h.hash(z[i].clone(), z[i].clone());
        z.push(up);
    }
    z
}

/// Monta direto no armazenamento a árvore de `count` folhas iguais (cadastrar
/// 65.536 compromissos um a um seria lento demais no teste).
fn inject_uniform_tree(t: &Ctx, count: u32, z: &[U256]) {
    t.env.as_contract(&t.aid, || {
        let mut tree = crate::tree::Tree::empty(&t.env);
        for i in 0..crate::tree::DEPTH {
            tree.frontier.set(i, z[i as usize].clone());
        }
        tree.count = count;
        t.env.storage().persistent().set(&crate::DataKey::Tree(ID), &tree);
    });
}

#[test]
fn enroll_caps_at_the_tree_capacity() {
    // Árvore coerente com 65.535 folhas iguais a L: só cabe mais uma. Cadastrar L na
    // última vaga fecha todos os pares, e a raiz da árvore cheia, que o contrato
    // devolve ao abrir a campanha, tem de ser z(16).
    let t = setup();
    t.env.cost_estimate().budget().reset_unlimited();
    let leaf = U256::from_u32(&t.env, 7);
    let z = uniform_levels(&t.env, &leaf);
    inject_uniform_tree(&t, MAX_ENROLLED - 1, &z);
    assert_eq!(t.aid().try_enroll(&ID, &t.small(1000, 2)), Err(Ok(AidError::EnrollmentFull)));
    assert_eq!(t.aid().enroll(&ID, &vec![&t.env, leaf.clone()]), MAX_ENROLLED);
    assert_eq!(t.aid().try_enroll(&ID, &t.small(1000, 1)), Err(Ok(AidError::EnrollmentFull)));
    assert_eq!(t.aid().open_campaign(&ID, &AMOUNT, &UNTIL), z[crate::tree::DEPTH as usize]);
}

#[test]
fn the_most_expensive_enroll_of_32_fits_the_network_limit() {
    // O lote de 32 mais caro é o último da árvore (folhas 65.504 a 65.535): 42 hashes,
    // e a página 255, que já tem 224 compromissos, é regravada com os 32 novos.
    // Exige menos de 100 milhões de instruções, um quarto do limite da testnet.
    let t = setup();
    t.env.cost_estimate().budget().reset_unlimited();
    let leaf = U256::from_u32(&t.env, 7);
    let z = uniform_levels(&t.env, &leaf);
    inject_uniform_tree(&t, MAX_ENROLLED - 32, &z);
    t.env.as_contract(&t.aid, || {
        let mut page = Vec::new(&t.env);
        for _ in 0..PAGE_SIZE - 32 {
            page.push_back(leaf.clone());
        }
        let last_page = MAX_ENROLLED / PAGE_SIZE - 1;
        t.env.storage().persistent().set(&crate::DataKey::Page(ID, last_page), &page);
    });
    t.env.cost_estimate().budget().reset_default();
    assert_eq!(t.aid().enroll(&ID, &t.small(1000, 32)), MAX_ENROLLED);
    let cpu = t.env.cost_estimate().budget().cpu_instruction_cost();
    std::println!("enroll do último lote de 32: {cpu} instruções");
    assert!(cpu < 100_000_000, "{cpu}");
}

#[test]
fn enroll_of_32_families_fits_the_network_limit() {
    // Exige menos de 60 milhões de instruções, bem abaixo do limite por transação
    // da testnet (400 milhões). O número é o consumo medido aqui, com o código nativo.
    // As transações da rede declaram o que a simulação do WASM estimou (40,2 e 41,4
    // milhões nos dois lotes de 32 da campanha 1): os dois não se comparam direto.
    let t = setup();
    t.env.cost_estimate().budget().reset_default();
    t.aid().enroll(&ID, &t.small(0, 32));
    let cpu = t.env.cost_estimate().budget().cpu_instruction_cost();
    std::println!("enroll de 32: {cpu} instruções");
    assert!(cpu < 60_000_000, "{cpu}");
    t.env.cost_estimate().budget().reset_default();
    t.aid().open_campaign(&ID, &AMOUNT, &UNTIL);
    let cpu = t.env.cost_estimate().budget().cpu_instruction_cost();
    std::println!("open_campaign: {cpu} instruções");
    assert!(cpu < 30_000_000, "{cpu}");
}

#[test]
fn nobody_can_fund_a_campaign_in_the_name_of_the_aid() {
    // Doar com `from` = o próprio aid criaria saldo de campanha sem dinheiro novo,
    // tirado das outras campanhas. O `from.require_auth()` do fund impede, nos dois
    // jeitos de tentar: sem autorização nenhuma para o aid, e com uma autorização em
    // nome do aid (credencial de endereço, como a de uma conta comum). No segundo, o
    // host só aceitaria a autorização se o `__check_auth` do aid a aprovasse, e o aid
    // não tem essa função: nenhuma assinatura fala por ele. O aid roda em WASM para o
    // erro real aparecer nos diagnósticos.
    use soroban_sdk::xdr::{
        InvokeContractArgs, ScAddress, ScVal, SorobanAddressCredentials, SorobanAuthorizationEntry,
        SorobanAuthorizedFunction, SorobanAuthorizedInvocation, SorobanCredentials,
    };
    use soroban_sdk::{IntoVal, TryFromVal};
    let t = setup_wasm();
    t.open_funded();
    let args: Vec<soroban_sdk::Val> = (ID, t.aid.clone(), AMOUNT).into_val(&t.env);

    t.env.set_auths(&[]);
    assert_eq!(trap_error(&t, "fund", args.clone()), "Error(Auth, InvalidAction)");

    let sc_args: std::vec::Vec<ScVal> = args.iter().map(|v| ScVal::try_from_val(&t.env, &v).unwrap()).collect();
    let in_the_name_of_the_aid = SorobanAuthorizationEntry {
        credentials: SorobanCredentials::Address(SorobanAddressCredentials {
            address: ScAddress::from(&t.aid),
            nonce: 1,
            signature_expiration_ledger: t.env.ledger().sequence() + 100,
            signature: ScVal::Void,
        }),
        root_invocation: SorobanAuthorizedInvocation {
            function: SorobanAuthorizedFunction::ContractFn(InvokeContractArgs {
                contract_address: ScAddress::from(&t.aid),
                function_name: "fund".try_into().unwrap(),
                args: sc_args.try_into().unwrap(),
            }),
            sub_invocations: Default::default(),
        },
    };
    t.env.set_auths(&[in_the_name_of_the_aid]);
    assert_eq!(trap_error(&t, "fund", args), "Error(Auth, InvalidAction)");
    let diagnostics = diagnostics(&t);
    let said = |text: &str| diagnostics.iter().any(|d| d.contains(text));
    assert!(said("\"trying to invoke non-existent contract function\", __check_auth]"));
    assert!(said("\"failed account authentication with error\""));
    assert_eq!(t.aid().stats(&ID).balance, AMOUNT * 4);
    assert_eq!(t.token().balance(&t.aid), AMOUNT * 4);
}

#[test]
fn a_failed_transfer_undoes_the_whole_claim() {
    // Se a transferência do token falhar, nada do saque fica gravado: o nullifier
    // continua livre e os totais não mudam. Para forçar a falha, o saldo da campanha
    // no armazenamento passa a ser maior do que o aid tem de fato no token (zero), e o
    // token derruba a chamada no saldo insuficiente. No WASM esse pânico vira um trap
    // sem mensagem, com o mesmo código de qualquer outro trap; por isso o teste confere
    // nos diagnósticos que a prova passou e que o trap foi no `transfer` do token.
    use soroban_sdk::IntoVal;
    let t = setup_wasm();
    t.open();
    t.env.as_contract(&t.aid, || {
        let key = crate::DataKey::Campaign(ID);
        let mut c: CampaignStats = t.env.storage().persistent().get(&key).unwrap();
        c.balance = AMOUNT * 4;
        t.env.storage().persistent().set(&key, &c);
    });
    let args = (ID, t.recipient(), t.nullifier(), t.proof()).into_val(&t.env);
    assert_eq!(trap_error(&t, "claim", args), "Error(WasmVm, InvalidAction)");
    let diagnostics = diagnostics(&t);
    let said = |text: &str| diagnostics.iter().any(|d| d.contains(text));
    let (aid, token) = (strkey(&t.aid), strkey(&t.token));
    assert!(said("topics:[fn_return, verify_proof_embedded], data:true"));
    assert!(said(&std::format!(
        "contract:{token}, topics:[error, Error(WasmVm, InvalidAction)], data:[\"VM call trapped: UnreachableCodeReached\", transfer]"
    )));
    assert!(said(&std::format!(
        "contract:{aid}, topics:[error, Error(WasmVm, InvalidAction)], data:[\"contract call failed\", transfer, [{aid}, {}, {AMOUNT}]]",
        fx::RECIPIENT
    )));
    assert!(!t.aid().is_spent(&ID, &t.nullifier()));
    let s = t.aid().stats(&ID);
    assert_eq!((s.claimed, s.paid, s.balance), (0, 0, AMOUNT * 4));
    assert_eq!(t.token().balance(&t.recipient()), 0);
}

#[test]
fn enroll_of_an_empty_list_keeps_the_list_and_the_root() {
    // Uma lista vazia passa sem erro e não insere nada: a lista e a raiz continuam as
    // mesmas. O contrato ainda regrava a árvore e a página corrente e publica `Enrolled`
    // com o mesmo total. Só a admin chama o enroll; recusar a lista vazia fica para a
    // próxima versão do contrato.
    use soroban_sdk::{testutils::Events as _, Event as _};
    let t = setup();
    t.aid().enroll(&ID, &t.commitments());
    assert_eq!(t.aid().enroll(&ID, &Vec::new(&t.env)), 4);
    let enrolled = crate::Enrolled { campaign_id: ID, total: 4 }.to_xdr(&t.env, &t.aid);
    assert!(t.env.events().all().events().contains(&enrolled));
    assert_eq!(t.aid().commitments(&ID, &0), t.commitments());
    assert_eq!(t.aid().open_campaign(&ID, &AMOUNT, &UNTIL), t.root());
}

// ------------------------------------------------------------------ abertura

#[test]
fn open_rejects_an_empty_list() {
    let t = setup();
    assert_eq!(t.aid().try_open_campaign(&ID, &AMOUNT, &UNTIL), Err(Ok(AidError::NothingEnrolled)));
}

#[test]
fn open_rejects_non_positive_amount() {
    let t = setup();
    t.aid().enroll(&ID, &t.commitments());
    assert_eq!(t.aid().try_open_campaign(&ID, &0, &UNTIL), Err(Ok(AidError::InvalidAmount)));
    assert_eq!(t.aid().try_open_campaign(&ID, &-1, &UNTIL), Err(Ok(AidError::InvalidAmount)));
}

#[test]
fn open_rejects_a_deadline_that_is_not_in_the_future() {
    let t = setup();
    t.aid().enroll(&ID, &t.commitments());
    assert_eq!(t.aid().try_open_campaign(&ID, &AMOUNT, &T0), Err(Ok(AidError::InvalidDeadline)));
    assert_eq!(t.aid().try_open_campaign(&ID, &AMOUNT, &(T0 - 1)), Err(Ok(AidError::InvalidDeadline)));
}

#[test]
fn open_twice_fails() {
    let t = setup();
    t.open();
    assert_eq!(t.aid().try_open_campaign(&ID, &AMOUNT, &UNTIL), Err(Ok(AidError::CampaignExists)));
}

#[test]
fn open_publishes_the_root_and_the_deadline() {
    use soroban_sdk::{testutils::Events as _, Event as _};
    let t = setup();
    t.open();
    let expected = crate::Opened { campaign_id: ID, root: t.root(), amount: AMOUNT, claim_until: UNTIL }.to_xdr(&t.env, &t.aid);
    assert!(t.env.events().all().events().contains(&expected));
}

#[test]
fn close_twice_fails_and_unknown_campaign_has_no_stats() {
    use soroban_sdk::{testutils::Events as _, Event as _};
    let t = setup();
    assert_eq!(t.aid().try_close_campaign(&ID), Err(Ok(AidError::CampaignNotFound)));
    assert_eq!(t.aid().try_stats(&ID), Err(Ok(AidError::CampaignNotFound)));
    t.open();
    t.aid().close_campaign(&ID);
    let closed = crate::Closed { campaign_id: ID }.to_xdr(&t.env, &t.aid);
    assert!(t.env.events().all().events().contains(&closed));
    assert_eq!(t.aid().try_close_campaign(&ID), Err(Ok(AidError::CampaignClosed)));
}

// ------------------------------------------------------------------ doação e devolução

#[test]
fn anyone_can_fund_an_open_campaign_with_their_own_signature() {
    use soroban_sdk::{testutils::Events as _, Event as _};
    let t = setup();
    t.open();
    let donor = Address::generate(&t.env);
    t.token().mint(&donor, &(AMOUNT * 2));
    t.aid().fund(&ID, &donor, &(AMOUNT * 2));
    let expected = crate::Funded { campaign_id: ID, from: donor.clone(), amount: AMOUNT * 2 }.to_xdr(&t.env, &t.aid);
    assert!(t.env.events().all().events().contains(&expected));
    assert_eq!(signers(&t), std::vec![donor.clone()]);
    assert_eq!(t.token().balance(&donor), 0);
    assert_eq!(t.token().balance(&t.aid), AMOUNT * 2);
    assert_eq!(t.aid().stats(&ID).balance, AMOUNT * 2);
}

#[test]
fn fund_is_accepted_up_to_the_deadline_instant() {
    // Mesmo limite do saque: no instante do prazo ainda vale; um segundo depois, não.
    let t = setup();
    t.open();
    t.env.ledger().set_timestamp(UNTIL);
    t.fund(ID, AMOUNT);
    assert_eq!(t.aid().stats(&ID).balance, AMOUNT);
    t.env.ledger().set_timestamp(UNTIL + 1);
    let donor = Address::generate(&t.env);
    t.token().mint(&donor, &AMOUNT);
    assert_eq!(t.aid().try_fund(&ID, &donor, &AMOUNT), Err(Ok(AidError::ClaimWindowOver)));
}

#[test]
fn fund_rejects_bad_amounts_and_campaigns_that_take_no_money() {
    let t = setup();
    let donor = Address::generate(&t.env);
    t.token().mint(&donor, &AMOUNT);
    assert_eq!(t.aid().try_fund(&ID, &donor, &AMOUNT), Err(Ok(AidError::CampaignNotFound)));
    t.open();
    assert_eq!(t.aid().try_fund(&ID, &donor, &0), Err(Ok(AidError::InvalidAmount)));
    assert_eq!(t.aid().try_fund(&ID, &donor, &-1), Err(Ok(AidError::InvalidAmount)));
    t.env.ledger().set_timestamp(UNTIL + 1);
    assert_eq!(t.aid().try_fund(&ID, &donor, &AMOUNT), Err(Ok(AidError::ClaimWindowOver)));
    t.env.ledger().set_timestamp(T0);
    t.aid().close_campaign(&ID);
    assert_eq!(t.aid().try_fund(&ID, &donor, &AMOUNT), Err(Ok(AidError::CampaignClosed)));
    assert_eq!(t.token().balance(&donor), AMOUNT);
}

#[test]
fn reclaim_only_after_the_deadline_and_only_the_leftover() {
    use soroban_sdk::{testutils::Events as _, Event as _};
    let t = setup();
    t.open_funded();
    t.claim();
    let to = Address::generate(&t.env);
    // Nem fechando a campanha o órgão pega o dinheiro antes do prazo.
    t.aid().close_campaign(&ID);
    assert_eq!(t.aid().try_reclaim(&ID, &to), Err(Ok(AidError::ClaimWindowOpen)));
    t.env.ledger().set_timestamp(UNTIL);
    assert_eq!(t.aid().try_reclaim(&ID, &to), Err(Ok(AidError::ClaimWindowOpen)));
    t.env.ledger().set_timestamp(UNTIL + 1);
    assert_eq!(t.aid().reclaim(&ID, &to), AMOUNT * 3);
    let expected = crate::Reclaimed { campaign_id: ID, to: to.clone(), amount: AMOUNT * 3 }.to_xdr(&t.env, &t.aid);
    assert!(t.env.events().all().events().contains(&expected));
    assert_eq!(t.token().balance(&to), AMOUNT * 3);
    assert_eq!(t.aid().stats(&ID).balance, 0);
    // Uma segunda vez não há o que devolver.
    assert_eq!(t.aid().reclaim(&ID, &to), 0);
    assert_eq!(t.token().balance(&to), AMOUNT * 3);
    assert_eq!(t.token().balance(&t.aid), 0);
}

#[test]
fn reclaim_of_a_campaign_that_does_not_exist() {
    let t = setup();
    t.env.ledger().set_timestamp(UNTIL + 1);
    assert_eq!(t.aid().try_reclaim(&(ID + 9), &t.admin), Err(Ok(AidError::CampaignNotFound)));
}

#[test]
fn reclaim_to_the_aid_itself_leaves_the_money_stuck() {
    // O modelo de ameaças avisa: dinheiro mandado para o próprio aid fora do `fund`
    // não entra em campanha nenhuma e fica preso. Aqui pelo `reclaim`: a campanha zera,
    // o aid continua com os BRLt no token, e nenhuma chamada os tira de lá.
    let t = setup();
    t.open_funded();
    t.env.ledger().set_timestamp(UNTIL + 1);
    assert_eq!(t.aid().reclaim(&ID, &t.aid), AMOUNT * 4);
    assert_eq!(t.aid().stats(&ID).balance, 0);
    assert_eq!(t.token().balance(&t.aid), AMOUNT * 4);
    assert_eq!(t.aid().reclaim(&ID, &t.admin), 0);
    assert_eq!(t.token().balance(&t.admin), 0);
}

#[test]
fn reclaim_of_one_campaign_does_not_touch_another() {
    let t = setup();
    t.open_funded();
    let id2 = ID + 1;
    t.aid().enroll(&id2, &t.commitments());
    t.aid().open_campaign(&id2, &AMOUNT, &(UNTIL + 10 * DAY));
    t.fund(id2, AMOUNT * 4);
    t.env.ledger().set_timestamp(UNTIL + 1);
    let to = Address::generate(&t.env);
    assert_eq!(t.aid().reclaim(&ID, &to), AMOUNT * 4);
    assert_eq!(t.aid().try_reclaim(&id2, &to), Err(Ok(AidError::ClaimWindowOpen)));
    assert_eq!(t.aid().stats(&id2).balance, AMOUNT * 4);
    assert_eq!(t.token().balance(&t.aid), AMOUNT * 4);
}

// ------------------------------------------------------------------ admin

#[test]
fn only_admin_manages_campaigns() {
    // Sem a assinatura da admin, cada chamada é recusada pela autorização do host, e não
    // por uma regra do contrato: as campanhas existem e estão prontas para a chamada. O
    // aid roda em WASM para o erro exato aparecer nos diagnósticos.
    use soroban_sdk::IntoVal;
    let t = setup_wasm();
    t.open_funded(); // com a assinatura simulada: cadastra, abre e financia a campanha ID
    let ready = ID + 2; // cadastrada e ainda fechada: só falta abrir
    t.aid().enroll(&ready, &t.commitments());
    t.env.set_auths(&[]);
    let auth = "Error(Auth, InvalidAction)";
    let other = ID + 1;
    assert_eq!(trap_error(&t, "enroll", (other, t.commitments()).into_val(&t.env)), auth);
    assert_eq!(trap_error(&t, "open_campaign", (ready, AMOUNT, UNTIL).into_val(&t.env)), auth);
    assert_eq!(t.aid().try_stats(&ready), Err(Ok(AidError::CampaignNotFound)));
    assert_eq!(trap_error(&t, "close_campaign", (ID,).into_val(&t.env)), auth);
    t.env.ledger().set_timestamp(UNTIL + 1);
    assert_eq!(trap_error(&t, "reclaim", (ID, t.admin.clone()).into_val(&t.env)), auth);
    assert!(t.aid().stats(&ID).open);
    assert_eq!(t.aid().stats(&ID).balance, AMOUNT * 4);
}

#[test]
fn campaign_calls_require_exactly_the_admin_signature() {
    let t = setup();
    // Não basta "alguma assinatura": tem de ser a da admin gravada no construtor, e só ela.
    t.aid().enroll(&ID, &t.commitments());
    assert_eq!(signers(&t), std::vec![t.admin.clone()]);
    t.aid().open_campaign(&ID, &AMOUNT, &UNTIL);
    assert_eq!(signers(&t), std::vec![t.admin.clone()]);
    t.aid().close_campaign(&ID);
    assert_eq!(signers(&t), std::vec![t.admin.clone()]);
    t.env.ledger().set_timestamp(UNTIL + 1);
    t.aid().reclaim(&ID, &t.admin);
    assert_eq!(signers(&t), std::vec![t.admin.clone()]);
}

// ------------------------------------------------------------------ codificação, armazenamento e eventos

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
    t.claim();
    let key = crate::DataKey::Spent(ID, t.nullifier());
    t.env.as_contract(&t.aid, || {
        assert!(t.env.storage().persistent().has(&key));
        assert!(!t.env.storage().temporary().has(&key));
        assert_eq!(t.env.storage().persistent().get_ttl(&key), 120 * 17_280);
    });
}

/// Chave de saldo do token BRLt (contracts/token/src/storage_types.rs): mesma codificação.
#[contracttype]
enum TokenKey {
    Balance(Address),
}

#[test]
fn archived_spent_nullifier_still_blocks_the_claim() {
    // Tudo o que o saque usa fica vivo por mais tempo, menos o nullifier gasto, que
    // passa do prazo de 120 dias e é arquivado. O segundo saque tem de falhar: uma
    // entrada arquivada não some (teria de ser restaurada, e volta como gasta).
    let t = setup();
    t.open_funded();
    t.claim();
    let long = 200 * 17_280;
    let d = t.env.deployer();
    for c in [&t.aid, &t.verifier, &t.token] {
        d.extend_ttl_for_contract_instance(c.clone(), long, long);
        d.extend_ttl_for_code(c.clone(), long, long);
    }
    t.env.as_contract(&t.aid, || {
        t.env.storage().persistent().extend_ttl(&crate::DataKey::Campaign(ID), long, long);
    });
    t.env.as_contract(&t.token, || {
        for who in [&t.aid, &t.recipient()] {
            t.env.storage().persistent().extend_ttl(&TokenKey::Balance(who.clone()), long, long);
        }
    });
    t.env.ledger().with_mut(|l| l.sequence_number += 120 * 17_280 + 1);

    assert_eq!(t.try_claim_with(&t.recipient(), &t.nullifier(), &t.proof()), Err(AidError::AlreadyClaimed));
    assert_eq!(t.token().balance(&t.recipient()), AMOUNT);
    // Controle: o resto do que o saque usa continua acessível.
    assert_eq!(t.aid().stats(&ID).claimed, 1);
    assert_eq!(t.token().balance(&t.aid), AMOUNT * 3);
}

#[test]
fn valid_claim_publishes_the_claimed_event() {
    use soroban_sdk::{testutils::Events as _, Event as _};
    let t = setup();
    t.open_funded();
    t.claim();
    let expected = crate::Claimed { campaign_id: ID, nullifier_hash: t.nullifier() }.to_xdr(&t.env, &t.aid);
    assert!(t.env.events().all().events().contains(&expected));
}

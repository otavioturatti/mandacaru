#![cfg(test)]
extern crate std;

use crate::test_fixtures as fx;
use crate::tree::DEPTH;
use crate::tree_vectors::{LEAVES, ROOTS};
use crate::{
    Aid, AidClient, AidError, CampaignStats, Proof, RegistryStats, MAX_ENROLLED, MAX_MUNICIPIO, MAX_MUNICIPIOS,
    MIN_MUNICIPIO, PAGE_SIZE, R_BYTES,
};
use core::cell::{Cell, RefCell};
use soroban_poseidon::poseidon_hash;
use soroban_sdk::{
    contracttype,
    crypto::bls12_381::{Bls12381Fr as Fr, Bls12381G1Affine as G1Affine, Bls12381G2Affine as G2Affine},
    testutils::{Address as _, Ledger as _},
    vec, Address, Bytes, Env, Vec, U256,
};
use std::collections::BTreeMap;

// Os contratos de verdade, compilados para WASM: o verifier com a VK v3 (5 sinais
// públicos) embutida pelo `ctg zk build claim --embed-vk` e o token BRLt.
mod verifier_wasm {
    soroban_sdk::contractimport!(file = "../verifier/target/wasm32v1-none/release/verifier.wasm");
}
mod token_wasm {
    soroban_sdk::contractimport!(file = "../token/target/wasm32v1-none/release/token.wasm");
}
// O próprio aid compilado (o mesmo WASM que vai para a testnet), para os testes que
// precisam do erro exato do host: no aid nativo, qualquer erro que não seja do
// AidError chega como Error(Context, InvalidAction).
mod aid_wasm {
    soroban_sdk::contractimport!(file = "target/wasm32v1-none/release/aid.wasm");
}

/// Verifier de teste, para a lógica que as provas reais não alcançam (critérios
/// trocados, falha do verifier, famílias sintéticas). Uma "prova" aqui é só um
/// identificador: `accept` a torna válida para exatamente uma lista de sinais públicos, e
/// `verify_proof_embedded` devolve true só se receber essa prova com essa lista, inteira e
/// na mesma ordem (como o verifier de verdade, ele vê os sinais já como `Fr`, reduzidos
/// módulo R).
mod mock {
    use crate::Proof;
    use soroban_sdk::{contract, contractimpl, contracttype, crypto::bls12_381::Bls12381Fr as Fr, Env, Vec, U256};

    #[contracttype]
    #[derive(Clone)]
    enum Key {
        Accepts(Proof),
        Traps(Proof),
        Last,
        Calls,
    }

    #[contract]
    pub struct MockVerifier;

    #[contractimpl]
    impl MockVerifier {
        /// Torna `proof` válida para exatamente estes sinais públicos, nesta ordem.
        pub fn accept(env: Env, proof: Proof, signals: Vec<U256>) {
            env.storage().instance().set(&Key::Accepts(proof), &signals);
        }

        /// Faz o verifier falhar ao receber `proof` (em vez de devolver false).
        pub fn trap_on(env: Env, proof: Proof) {
            env.storage().instance().set(&Key::Traps(proof), &true);
        }

        pub fn verify_proof_embedded(env: Env, proof: Proof, pub_signals: Vec<Fr>) -> bool {
            let storage = env.storage().instance();
            if storage.has(&Key::Traps(proof.clone())) {
                panic!("prova malformada");
            }
            let mut got: Vec<U256> = Vec::new(&env);
            for s in pub_signals.iter() {
                got.push_back(s.to_u256());
            }
            let calls: u32 = storage.get(&Key::Calls).unwrap_or(0);
            storage.set(&Key::Calls, &(calls + 1));
            storage.set(&Key::Last, &got);
            storage.get::<_, Vec<U256>>(&Key::Accepts(proof)) == Some(got)
        }

        /// Quantas verificações (que não falharam) o aid pediu.
        pub fn calls(env: Env) -> u32 {
            env.storage().instance().get(&Key::Calls).unwrap_or(0)
        }

        /// Os sinais públicos da última verificação, como o verifier os recebeu.
        pub fn last_signals(env: Env) -> Vec<U256> {
            env.storage().instance().get(&Key::Last).unwrap_or(Vec::new(&env))
        }
    }
}

const AMOUNT: i128 = 5_000_000_000; // 500 BRLt com 7 casas
const DAY: u64 = 86_400;
const T0: u64 = 1_765_000_000; // "agora" nos testes
const UNTIL: u64 = T0 + 30 * DAY; // prazo de saque das campanhas dos testes

// As duas campanhas das provas reais (test_fixtures.rs, gerado por scripts/export-fixtures.ts).
const A: u32 = fx::CAMPAIGN_A;
const B: u32 = fx::CAMPAIGN_B;
/// As provas reais que valem na campanha delas (a CLAIM_A_FAMILY_5_LATE não vale).
const VALID_CLAIMS: [&fx::ClaimFixture; 4] =
    [&fx::CLAIM_A_FAMILY_0, &fx::CLAIM_B_FAMILY_0, &fx::CLAIM_A_FAMILY_1, &fx::CLAIM_B_FAMILY_4];

/// Campanha dos testes com o verifier de teste.
const ID: u32 = 1;

// Códigos IBGE de 7 dígitos, conferidos na API de localidades do IBGE
// (servicodados.ibge.gov.br/api/v1/localidades/municipios/{id}) em 10/12/2026.
const CANOAS: u32 = 4_304_606;
const ELDORADO_DO_SUL: u32 = 4_306_767;
const SAO_LEOPOLDO: u32 = 4_318_705;
const PORTO_ALEGRE: u32 = 4_314_902;
const PETROLINA: u32 = 2_611_101;
const JUAZEIRO: u32 = 2_918_407;
const CAMPINA_GRANDE: u32 = 2_504_009;
const MOSSORO: u32 = 2_408_003;
const CAICO: u32 = 2_402_006;
const QUIXADA: u32 = 2_311_306;
const PATOS: u32 = 2_510_808;
const SERRA_TALHADA: u32 = 2_613_909;
const FORTALEZA: u32 = 2_304_400;

/// Critérios de uma campanha: municípios e renda mensal máxima por pessoa, em centavos.
struct Criteria {
    municipios: &'static [u32],
    renda_max: u32,
}

const ENCHENTE: Criteria = Criteria {
    municipios: &[CANOAS, ELDORADO_DO_SUL, SAO_LEOPOLDO, PORTO_ALEGRE],
    renda_max: 80_000,
};
const SECA: Criteria = Criteria {
    municipios: &[PETROLINA, JUAZEIRO, CAMPINA_GRANDE, MOSSORO, CAICO, QUIXADA, PATOS, SERRA_TALHADA],
    renda_max: 60_000,
};
const SO_CANOAS: Criteria = Criteria { municipios: &[CANOAS], renda_max: 150_000 };

/// Família sintética dos testes com o verifier de teste: os dois segredos dela e os
/// atributos que o órgão cadastra.
struct Family {
    nullifier_key: u32,
    secret: u32,
    municipio: u32,
    renda: u32,
}

const FAMILIES: [Family; 6] = [
    // Enchente e Só Canoas.
    Family { nullifier_key: 1_001, secret: 2_001, municipio: CANOAS, renda: 50_000 },
    // Enchente (renda no limite).
    Family { nullifier_key: 1_002, secret: 2_002, municipio: PORTO_ALEGRE, renda: 80_000 },
    // Seca.
    Family { nullifier_key: 1_003, secret: 2_003, municipio: PETROLINA, renda: 30_000 },
    // Só Canoas (renda acima da Enchente).
    Family { nullifier_key: 1_004, secret: 2_004, municipio: CANOAS, renda: 120_000 },
    // Nenhuma.
    Family { nullifier_key: 1_005, secret: 2_005, municipio: FORTALEZA, renda: 10_000 },
    // Seca (renda no limite).
    Family { nullifier_key: 1_006, secret: 2_006, municipio: MOSSORO, renda: 60_000 },
];

fn fits(f: &Family, c: &Criteria) -> bool {
    c.municipios.contains(&f.municipio) && f.renda <= c.renda_max
}

fn u256(env: &Env, b: &[u8; 32]) -> U256 {
    U256::from_be_bytes(env, &Bytes::from_array(env, b))
}

fn u256s(env: &Env, xs: &[[u8; 32]]) -> Vec<U256> {
    let mut v = Vec::new(env);
    for x in xs {
        v.push_back(u256(env, x));
    }
    v
}

/// P2(a, b), direto do soroban_poseidon (sem o Hasher do contrato).
fn p2(env: &Env, a: U256, b: U256) -> U256 {
    poseidon_hash::<3, Fr>(env, &vec![env, a, b])
}

fn n(env: &Env, x: u32) -> U256 {
    U256::from_u32(env, x)
}

/// Folha do cadastro: P2(P2(nullifierKey, secret), P2(municipio, renda)).
fn leaf_of(env: &Env, f: &Family) -> U256 {
    let family_commit = p2(env, n(env, f.nullifier_key), n(env, f.secret));
    let attrs = p2(env, n(env, f.municipio), n(env, f.renda));
    p2(env, family_commit, attrs)
}

/// Hash dos critérios refeito nó a nó: lista completada até 8 repetindo o último,
/// árvore de 8 folhas (4 + 2 + 1 hashes) e, por fim, P2(hm, rendaMax).
fn criteria_hash_by_nodes(env: &Env, ms: &[u32], renda_max: u32) -> U256 {
    let last = *ms.last().unwrap();
    let m = |i: usize| n(env, *ms.get(i).unwrap_or(&last));
    let a0 = p2(env, m(0), m(1));
    let a1 = p2(env, m(2), m(3));
    let a2 = p2(env, m(4), m(5));
    let a3 = p2(env, m(6), m(7));
    let b0 = p2(env, a0, a1);
    let b1 = p2(env, a2, a3);
    let hm = p2(env, b0, b1);
    p2(env, hm, n(env, renda_max))
}

/// Raiz pela definição da árvore de profundidade 16 (folha vazia = 0), nível a nível,
/// sem o código incremental do contrato.
fn naive_root(env: &Env, leaves: &[U256]) -> U256 {
    let mut level: std::vec::Vec<U256> = leaves.to_vec();
    let mut zero = n(env, 0);
    for _ in 0..DEPTH {
        if level.len() % 2 == 1 {
            level.push(zero.clone());
        }
        level = level.chunks(2).map(|p| p2(env, p[0].clone(), p[1].clone())).collect();
        zero = p2(env, zero.clone(), zero);
    }
    level.pop().unwrap_or(zero)
}

fn municipios(env: &Env, ms: &[u32]) -> Vec<u32> {
    let mut v = Vec::new(env);
    for m in ms {
        v.push_back(*m);
    }
    v
}

/// Prova real da fixture, no formato do contrato.
fn proof_of(env: &Env, c: &fx::ClaimFixture) -> Proof {
    Proof {
        a: G1Affine::from_array(env, &c.proof_a),
        b: G2Affine::from_array(env, &c.proof_b),
        c: G1Affine::from_array(env, &c.proof_c),
    }
}

/// Os 5 sinais públicos da prova real, como o verifier os recebe.
fn signals_of(env: &Env, c: &fx::ClaimFixture) -> Vec<Fr> {
    let mut v = Vec::new(env);
    for s in c.pub_signals.iter() {
        v.push_back(Fr::from_u256(u256(env, s)));
    }
    v
}

struct Ctx {
    env: Env,
    aid: Address,
    token: Address,
    verifier: Address,
    admin: Address,
    /// Folhas cadastradas pelos testes com o verifier de teste, na ordem.
    leaves: RefCell<std::vec::Vec<U256>>,
    /// Campanhas abertas por esses testes: quantas folhas havia na abertura e os critérios.
    campaigns: RefCell<BTreeMap<u32, (usize, &'static Criteria)>>,
    proofs: Cell<u32>,
}

/// Aid nativo com o verifier real (WASM, VK v3): para as provas reais.
fn setup_real() -> Ctx {
    setup_on(Aid, true)
}

/// Igual ao setup_real(), com o aid em WASM.
fn setup_real_wasm() -> Ctx {
    setup_on(aid_wasm::WASM, true)
}

/// Aid nativo com o verifier de teste.
fn setup() -> Ctx {
    setup_on(Aid, false)
}

fn setup_on<C: soroban_sdk::testutils::Register>(contract: C, real_verifier: bool) -> Ctx {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(T0);
    let admin = Address::generate(&env);
    let verifier = if real_verifier {
        env.register(verifier_wasm::WASM, ())
    } else {
        env.register(mock::MockVerifier, ())
    };
    let token = env.register(token_wasm::WASM, (admin.clone(),));
    // Endereço fixo: o escopo das provas da fixture é o deste endereço.
    let aid = Address::from_str(&env, fx::AID_ID);
    env.register_at(&aid, contract, (admin.clone(), verifier.clone(), token.clone()));
    Ctx {
        env,
        aid,
        token,
        verifier,
        admin,
        leaves: RefCell::new(std::vec::Vec::new()),
        campaigns: RefCell::new(BTreeMap::new()),
        proofs: Cell::new(0),
    }
}

/// Verifier de teste, cadastro com as 6 famílias sintéticas e a campanha ID ("Enchente
/// RS", teto 2) aberta e financiada.
fn ready() -> Ctx {
    let t = setup();
    t.enroll_all();
    t.open_funded(ID, &ENCHENTE, 2);
    t
}

impl Ctx {
    fn aid(&self) -> AidClient<'_> {
        AidClient::new(&self.env, &self.aid)
    }
    fn token(&self) -> token_wasm::Client<'_> {
        token_wasm::Client::new(&self.env, &self.token)
    }
    /// Só nos testes com o verifier de teste.
    fn verifier(&self) -> mock::MockVerifierClient<'_> {
        mock::MockVerifierClient::new(&self.env, &self.verifier)
    }
    fn r(&self) -> U256 {
        u256(&self.env, &R_BYTES)
    }

    // ---------------------------------------------- provas reais (test_fixtures.rs)

    /// Cenário das provas reais, sem doações: enroll(LEAVES_1), abre A, enroll(LEAVES_2),
    /// abre B. Cada campanha tem teto igual ao cadastro na abertura.
    fn open_fixture(&self) -> (CampaignStats, CampaignStats) {
        let env = &self.env;
        self.aid().enroll(&u256s(env, &fx::LEAVES_1));
        let a = self.open_a(fx::ENROLLED_AT_A);
        self.aid().enroll(&u256s(env, &fx::LEAVES_2));
        let b = self.aid().open_campaign(
            &B,
            &AMOUNT,
            &UNTIL,
            &fx::ENROLLED_AT_B,
            &municipios(env, &fx::MUNICIPIOS_B),
            &fx::RENDA_MAX_B,
        );
        (a, b)
    }
    fn open_a(&self, max_claims: u32) -> CampaignStats {
        let ms = municipios(&self.env, &fx::MUNICIPIOS_A);
        self.aid().open_campaign(&A, &AMOUNT, &UNTIL, &max_claims, &ms, &fx::RENDA_MAX_A)
    }
    /// O cenário das provas reais com saldo para todos os saques das duas campanhas.
    fn open_fixture_funded(&self) {
        self.open_fixture();
        self.fund(A, AMOUNT * fx::ENROLLED_AT_A as i128);
        self.fund(B, AMOUNT * fx::ENROLLED_AT_B as i128);
    }
    fn recipient_of(&self, c: &fx::ClaimFixture) -> Address {
        Address::from_str(&self.env, c.recipient)
    }
    fn nullifier_of(&self, c: &fx::ClaimFixture) -> U256 {
        u256(&self.env, &c.nullifier)
    }
    /// Envia a prova real `c`, com o destinatário e o nullifier dela, à campanha `id`.
    fn try_send(&self, id: u32, c: &fx::ClaimFixture) -> Result<(), AidError> {
        self.try_claim(id, &self.recipient_of(c), &self.nullifier_of(c), &proof_of(&self.env, c))
    }
    /// Saque com a prova real `c`, na campanha dela.
    fn send(&self, c: &fx::ClaimFixture) {
        self.aid().claim(&c.campaign_id, &self.recipient_of(c), &self.nullifier_of(c), &proof_of(&self.env, c));
    }

    // ---------------------------------------------- famílias sintéticas (verifier de teste)

    fn leaves_of(&self, families: &[usize]) -> Vec<U256> {
        let mut v = Vec::new(&self.env);
        for &f in families {
            v.push_back(leaf_of(&self.env, &FAMILIES[f]));
        }
        v
    }
    /// Cadastra as famílias num lote só; devolve o total do cadastro.
    fn enroll(&self, families: &[usize]) -> u32 {
        let leaves = self.leaves_of(families);
        let total = self.aid().enroll(&leaves);
        self.leaves.borrow_mut().extend(leaves.iter());
        total
    }
    fn enroll_all(&self) -> u32 {
        self.enroll(&[0, 1, 2, 3, 4, 5])
    }
    /// Abre a campanha `id` com os critérios `c` e o teto `max_claims`.
    fn open(&self, id: u32, c: &'static Criteria, max_claims: u32) -> CampaignStats {
        let ms = municipios(&self.env, c.municipios);
        let stats = self.aid().open_campaign(&id, &AMOUNT, &UNTIL, &max_claims, &ms, &c.renda_max);
        self.campaigns.borrow_mut().insert(id, (self.leaves.borrow().len(), c));
        stats
    }
    /// Abre e financia o saque de `max_claims` famílias.
    fn open_funded(&self, id: u32, c: &'static Criteria, max_claims: u32) -> CampaignStats {
        let stats = self.open(id, c, max_claims);
        self.fund(id, AMOUNT * max_claims as i128);
        stats
    }
    fn try_open(&self, id: u32, amount: i128, until: u64, max_claims: u32, ms: &[u32], renda_max: u32) -> Result<CampaignStats, AidError> {
        match self.aid().try_open_campaign(&id, &amount, &until, &max_claims, &municipios(&self.env, ms), &renda_max) {
            Ok(stats) => Ok(stats.unwrap()),
            Err(Ok(e)) => Err(e),
            Err(Err(e)) => panic!("erro inesperado fora do AidError: {e:?}"),
        }
    }
    /// Raiz que a família usa na prova da campanha `id`: a do cadastro na abertura,
    /// calculada aqui pela definição da árvore.
    fn root_at_open(&self, id: u32) -> U256 {
        let (count, _) = self.campaigns.borrow()[&id];
        naive_root(&self.env, &self.leaves.borrow()[..count])
    }
    /// O que a família sintética `f` faria para sacar na campanha `id` para `recipient`:
    /// os sinais públicos calculados por conta própria e uma prova que o verifier de teste
    /// aceita para exatamente esses sinais. Só uma família cadastrada antes da abertura e
    /// dentro dos critérios consegue (no circuito, as outras não têm witness).
    fn prove(&self, f: usize, id: u32, recipient: &Address) -> (U256, Proof) {
        let (count, c) = self.campaigns.borrow()[&id];
        let leaf = leaf_of(&self.env, &FAMILIES[f]);
        assert!(self.leaves.borrow()[..count].contains(&leaf), "família {f} fora do cadastro da campanha {id}");
        assert!(fits(&FAMILIES[f], c), "família {f} fora dos critérios da campanha {id}");
        let criteria_hash = criteria_hash_by_nodes(&self.env, c.municipios, c.renda_max);
        self.prove_with(f, id, recipient, &self.root_at_open(id), &criteria_hash)
    }
    /// Prova com a raiz e o hash dos critérios escolhidos por quem prova.
    fn prove_with(&self, f: usize, id: u32, recipient: &Address, root: &U256, criteria_hash: &U256) -> (U256, Proof) {
        let env = &self.env;
        let scope = self.aid().scope_of(&id);
        let nullifier = p2(env, n(env, FAMILIES[f].nullifier_key), scope.clone());
        let signals = vec![
            env,
            nullifier.clone(),
            root.clone(),
            scope,
            self.aid().recipient_hash_of(recipient),
            criteria_hash.clone(),
        ];
        let proof = self.new_proof();
        self.verifier().accept(&proof, &signals);
        (nullifier, proof)
    }
    fn new_proof(&self) -> Proof {
        let k = self.proofs.get() + 1;
        self.proofs.set(k);
        let mut a = [0u8; 96];
        a[..4].copy_from_slice(&k.to_be_bytes());
        Proof {
            a: G1Affine::from_array(&self.env, &a),
            b: G2Affine::from_array(&self.env, &[0u8; 192]),
            c: G1Affine::from_array(&self.env, &[0u8; 96]),
        }
    }

    // ---------------------------------------------- comuns

    /// Um doador qualquer põe `amount` na campanha `id`.
    fn fund(&self, id: u32, amount: i128) -> Address {
        let donor = Address::generate(&self.env);
        self.token().mint(&donor, &amount);
        self.aid().fund(&id, &donor, &amount);
        donor
    }
    fn try_claim(&self, id: u32, recipient: &Address, nullifier: &U256, proof: &Proof) -> Result<(), AidError> {
        try_claim_on(&self.aid(), id, recipient, nullifier, proof)
    }
    /// Folhas 1, 2, 3...: valores pequenos, distintos e canônicos.
    fn small(&self, from: u32, count: u32) -> Vec<U256> {
        let mut v = Vec::new(&self.env);
        for i in from..from + count {
            v.push_back(n(&self.env, i + 1));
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

// ------------------------------------------------------------------ provas reais: o cenário

#[test]
fn the_contract_reproduces_the_public_signals_of_the_real_proofs() {
    // Raiz, escopo, hash do destinatário e hash dos critérios de cada prova real vêm do
    // contrato. Cada um tem de bater com o sinal público da prova, na ordem do circuito v3
    // (nullifierHash, root, scope, recipientHash, criteriaHash). O nullifierHash (sinal 0)
    // não entra na conta: o contrato não o calcula (depende da nullifierKey), só o recebe
    // de quem envia; por isso a comparação é dos sinais 1 a 4.
    let t = setup_real();
    let env = &t.env;
    t.aid().enroll(&u256s(env, &fx::LEAVES_1));
    let registry_a = RegistryStats { enrolled: fx::ENROLLED_AT_A, root: u256(env, &fx::ROOT_A) };
    assert_eq!(t.aid().registry_stats(), registry_a);
    let a = t.open_a(fx::ENROLLED_AT_A);
    t.aid().enroll(&u256s(env, &fx::LEAVES_2));
    let registry_b = RegistryStats { enrolled: fx::ENROLLED_AT_B, root: u256(env, &fx::ROOT_B) };
    assert_eq!(t.aid().registry_stats(), registry_b);
    assert_eq!(t.aid().leaves(&0), u256s(env, &fx::LEAVES));
    let b = t.aid().open_campaign(&B, &AMOUNT, &UNTIL, &1, &municipios(env, &fx::MUNICIPIOS_B), &fx::RENDA_MAX_B);

    assert_eq!((a.enrolled, a.root.clone()), (fx::ENROLLED_AT_A, u256(env, &fx::ROOT_A)));
    assert_eq!((a.municipios.clone(), a.renda_max), (municipios(env, &fx::MUNICIPIOS_A), fx::RENDA_MAX_A));
    assert_eq!(a.criteria_hash, u256(env, &fx::CRITERIA_HASH_A));
    assert_eq!((b.enrolled, b.root.clone()), (fx::ENROLLED_AT_B, u256(env, &fx::ROOT_B)));
    assert_eq!((b.municipios.clone(), b.renda_max), (municipios(env, &fx::MUNICIPIOS_B), fx::RENDA_MAX_B));
    assert_eq!(b.criteria_hash, u256(env, &fx::CRITERIA_HASH_B));
    // O segundo lote não mudou a campanha A.
    assert_eq!(t.aid().stats(&A), a);

    assert_eq!(t.aid().scope_of(&A), u256(env, &fx::SCOPE_A));
    assert_eq!(t.aid().scope_of(&B), u256(env, &fx::SCOPE_B));
    let r1 = Address::from_str(env, fx::RECIPIENT_1);
    let r2 = Address::from_str(env, fx::RECIPIENT_2);
    assert_eq!(t.aid().recipient_hash_of(&r1), u256(env, &fx::RECIPIENT_HASH_1));
    assert_eq!(t.aid().recipient_hash_of(&r2), u256(env, &fx::RECIPIENT_HASH_2));

    for c in VALID_CLAIMS.iter() {
        let s = t.aid().stats(&c.campaign_id);
        // Os sinais 1 a 4, na ordem do circuito.
        let from_contract = [
            s.root,
            t.aid().scope_of(&c.campaign_id),
            t.aid().recipient_hash_of(&t.recipient_of(c)),
            s.criteria_hash,
        ];
        for (k, expected) in from_contract.iter().enumerate() {
            let i = k + 1;
            assert_eq!(&u256(env, &c.pub_signals[i]), expected, "família {}, campanha {}, sinal {i}", c.family, c.campaign_id);
        }
    }
    // A prova atrasada foi feita com a raiz do cadastro inteiro, não com a gravada em A.
    let late = &fx::CLAIM_A_FAMILY_5_LATE;
    assert_eq!(late.campaign_id, A);
    assert_eq!(u256(env, &late.pub_signals[1]), u256(env, &fx::ROOT_B));
    assert_ne!(u256(env, &late.pub_signals[1]), t.aid().stats(&A).root);
    assert_eq!(u256(env, &late.pub_signals[4]), t.aid().stats(&A).criteria_hash);
}

// ------------------------------------------------------------------ provas reais: saque

#[test]
fn claim_valid_pays_recipient_and_marks_spent() {
    let t = setup_real();
    t.open_fixture_funded();
    let c = &fx::CLAIM_A_FAMILY_0;
    let (recipient, nullifier) = (t.recipient_of(c), t.nullifier_of(c));
    assert!(!t.aid().is_spent(&A, &nullifier));
    t.send(c);
    assert_eq!(t.token().balance(&recipient), AMOUNT);
    let funded = AMOUNT * (fx::ENROLLED_AT_A + fx::ENROLLED_AT_B) as i128;
    assert_eq!(t.token().balance(&t.aid), funded - AMOUNT);
    assert!(t.aid().is_spent(&A, &nullifier));
    assert_eq!(
        t.aid().stats(&A),
        CampaignStats {
            enrolled: fx::ENROLLED_AT_A,
            max_claims: fx::ENROLLED_AT_A,
            claimed: 1,
            paid: AMOUNT,
            amount: AMOUNT,
            balance: AMOUNT * (fx::ENROLLED_AT_A as i128 - 1),
            claim_until: UNTIL,
            root: u256(&t.env, &fx::ROOT_A),
            municipios: municipios(&t.env, &fx::MUNICIPIOS_A),
            renda_max: fx::RENDA_MAX_A,
            criteria_hash: u256(&t.env, &fx::CRITERIA_HASH_A),
            open: true,
        }
    );
}

#[test]
fn every_valid_real_proof_pays_in_its_campaign() {
    let t = setup_real();
    t.open_fixture_funded();
    for c in VALID_CLAIMS.iter() {
        let before = t.token().balance(&t.recipient_of(c));
        t.send(c);
        assert_eq!(t.token().balance(&t.recipient_of(c)), before + AMOUNT, "família {}", c.family);
        assert!(t.aid().is_spent(&c.campaign_id, &t.nullifier_of(c)));
    }
    assert_eq!(t.aid().stats(&A).claimed, 2);
    assert_eq!(t.aid().stats(&B).claimed, 2);
}

#[test]
fn claim_needs_no_signature_from_anyone() {
    // O relayer só envia a transação: nem a família nem o destinatário assinam nada.
    let t = setup_real();
    t.open_fixture_funded();
    t.env.set_auths(&[]);
    t.send(&fx::CLAIM_A_FAMILY_0);
    assert_eq!(t.token().balance(&t.recipient_of(&fx::CLAIM_A_FAMILY_0)), AMOUNT);
}

#[test]
fn the_same_family_claims_once_in_each_campaign() {
    // A família 0 se encaixa nas duas campanhas e tem uma prova para cada. O nullifier
    // depende do escopo: são dois números diferentes, um saque em cada campanha, e um
    // segundo saque em qualquer uma delas é recusado.
    let t = setup_real();
    t.open_fixture_funded();
    let (ca, cb) = (&fx::CLAIM_A_FAMILY_0, &fx::CLAIM_B_FAMILY_0);
    assert_eq!((ca.family, ca.campaign_id, cb.campaign_id), (cb.family, A, B));
    let (na, nb) = (t.nullifier_of(ca), t.nullifier_of(cb));
    assert_ne!(na, nb);
    t.send(ca);
    t.send(cb);
    assert!(t.aid().is_spent(&A, &na) && t.aid().is_spent(&B, &nb));
    assert!(!t.aid().is_spent(&A, &nb) && !t.aid().is_spent(&B, &na));
    let same_wallet = t.recipient_of(ca) == t.recipient_of(cb);
    let paid_to_a = if same_wallet { 2 * AMOUNT } else { AMOUNT };
    assert_eq!(t.token().balance(&t.recipient_of(ca)), paid_to_a);
    assert_eq!(t.try_send(A, ca), Err(AidError::AlreadyClaimed));
    assert_eq!(t.try_send(B, cb), Err(AidError::AlreadyClaimed));
    assert_eq!((t.aid().stats(&A).claimed, t.aid().stats(&B).claimed), (1, 1));
}

#[test]
fn a_family_enrolled_after_opening_claims_only_in_the_later_campaign() {
    // A família 5 entrou no cadastro depois da abertura de A. A prova dela com os critérios
    // de A só pode usar a raiz do cadastro inteiro, e A guardou a raiz da abertura:
    // recusada. A família 4, cadastrada no mesmo lote, saca na campanha B, aberta depois.
    let t = setup_real();
    t.open_fixture_funded();
    let late = &fx::CLAIM_A_FAMILY_5_LATE;
    assert_eq!(t.try_send(A, late), Err(AidError::InvalidProof));
    assert!(!t.aid().is_spent(&A, &t.nullifier_of(late)));
    let c4 = &fx::CLAIM_B_FAMILY_4;
    assert_eq!(c4.campaign_id, B);
    t.send(c4);
    assert_eq!(t.token().balance(&t.recipient_of(c4)), AMOUNT);
    assert_eq!(t.aid().stats(&B).claimed, 1);
    // A prova de B da família 4 não vale em A.
    assert_eq!(t.try_send(A, c4), Err(AidError::InvalidProof));
    assert_eq!(t.aid().stats(&A).claimed, 0);
}

#[test]
fn proof_for_one_campaign_fails_in_another() {
    // A prova de A enviada a B é recusada: o escopo, a raiz e os critérios vêm de B. Vale
    // para a família 1 (fora dos critérios de B) e para a família 0, que se encaixa em B,
    // mas precisa de uma prova feita para B.
    let t = setup_real();
    t.open_fixture_funded();
    for c in [&fx::CLAIM_A_FAMILY_1, &fx::CLAIM_A_FAMILY_0] {
        assert_eq!(c.campaign_id, A);
        assert_eq!(t.try_send(B, c), Err(AidError::InvalidProof), "família {}", c.family);
        assert!(!t.aid().is_spent(&B, &t.nullifier_of(c)));
    }
    assert_eq!(t.aid().stats(&B).claimed, 0);
    // Controle: na campanha para a qual foi feita, a prova paga.
    t.send(&fx::CLAIM_A_FAMILY_1);
    assert_eq!(t.token().balance(&t.recipient_of(&fx::CLAIM_A_FAMILY_1)), AMOUNT);
}

#[test]
fn claim_rejects_tampered_proof() {
    let t = setup_real();
    t.open_fixture_funded();
    let c = &fx::CLAIM_A_FAMILY_0;
    let mut p = proof_of(&t.env, c);
    p.c = p.a.clone(); // ponto válido da curva, prova errada
    assert_eq!(t.try_claim(A, &t.recipient_of(c), &t.nullifier_of(c), &p), Err(AidError::InvalidProof));
    assert!(!t.aid().is_spent(&A, &t.nullifier_of(c)));
    assert_eq!(t.token().balance(&t.recipient_of(c)), 0);
}

#[test]
fn claim_rejects_corrupted_proof_bytes() {
    // O verifier falha com um ponto fora da curva; o aid trata a falha como prova inválida.
    let t = setup_real();
    t.open_fixture_funded();
    let c = &fx::CLAIM_A_FAMILY_0;
    let mut a = c.proof_a;
    a[95] ^= 1; // deixa de ser ponto da curva
    let mut p = proof_of(&t.env, c);
    p.a = G1Affine::from_array(&t.env, &a);
    assert_eq!(t.try_claim(A, &t.recipient_of(c), &t.nullifier_of(c), &p), Err(AidError::InvalidProof));
    assert!(!t.aid().is_spent(&A, &t.nullifier_of(c)));
}

#[test]
fn claim_rejects_swapped_recipient() {
    let t = setup_real();
    t.open_fixture_funded();
    let c = &fx::CLAIM_A_FAMILY_0;
    let thief = Address::generate(&t.env);
    assert_eq!(t.try_claim(A, &thief, &t.nullifier_of(c), &proof_of(&t.env, c)), Err(AidError::InvalidProof));
    assert_eq!(t.token().balance(&thief), 0);
    assert!(!t.aid().is_spent(&A, &t.nullifier_of(c)));
    // Controle: para o destinatário da prova, ela paga.
    t.send(c);
    assert_eq!(t.token().balance(&t.recipient_of(c)), AMOUNT);
}

#[test]
fn claim_rejects_replay() {
    let t = setup_real();
    t.open_fixture_funded();
    let c = &fx::CLAIM_A_FAMILY_0;
    t.send(c);
    assert_eq!(t.try_send(A, c), Err(AidError::AlreadyClaimed));
    assert_eq!(t.token().balance(&t.recipient_of(c)), AMOUNT);
    assert_eq!(t.aid().stats(&A).claimed, 1);
}

#[test]
fn claim_rejects_aliased_nullifier() {
    // n + R vira o mesmo sinal para o verifier (Fr reduz módulo R), mas seria outra chave
    // de gasto: sem esta checagem a mesma família sacaria duas vezes.
    let t = setup_real();
    t.open_fixture_funded();
    let c = &fx::CLAIM_A_FAMILY_0;
    let (recipient, p) = (t.recipient_of(c), proof_of(&t.env, c));
    let aliased = t.nullifier_of(c).add(&t.r());
    assert_eq!(t.try_claim(A, &recipient, &aliased, &p), Err(AidError::NonCanonicalNullifier));
    t.send(c);
    assert_eq!(t.try_claim(A, &recipient, &aliased, &p), Err(AidError::NonCanonicalNullifier));
    assert_eq!(t.token().balance(&recipient), AMOUNT);
}

#[test]
fn verifier_accepts_nullifier_plus_r_so_the_aid_check_is_needed() {
    // Por que a checagem do nullifier canônico é necessária, com a prova real e o WASM
    // real do verifier: n e n + R viram o mesmo Fr, o verifier aceita a prova para os
    // dois, mas como U256 eles são chaves de gasto diferentes. Sem a checagem, n + R seria
    // um segundo saque da mesma família (issue #339 do Caatinga).
    let t = setup_real();
    let env = &t.env;
    let c = &fx::CLAIM_A_FAMILY_0;
    let nullifier = t.nullifier_of(c);
    let aliased = nullifier.add(&t.r());
    assert_ne!(aliased, nullifier);
    assert_eq!(Fr::from_u256(aliased.clone()).to_u256(), nullifier);
    let verifier = crate::VerifierClient::new(env, &t.verifier);
    let p = proof_of(env, c);
    let mut signals = signals_of(env, c);
    assert!(verifier.verify_proof_embedded(&p, &signals));
    signals.set(0, Fr::from_u256(aliased));
    assert!(verifier.verify_proof_embedded(&p, &signals));
    // Controle: o verifier não aceita qualquer coisa; com o destinatário trocado, false.
    let mut other = signals_of(env, c);
    other.set(3, Fr::from_u256(u256(env, &c.pub_signals[3]).add(&n(env, 1))));
    assert!(!verifier.verify_proof_embedded(&p, &other));
}

#[test]
fn claim_rejects_other_nullifier_with_the_same_proof() {
    // O nullifier é sinal público: trocá-lo por outro valor do campo invalida a prova.
    let t = setup_real();
    t.open_fixture_funded();
    let c = &fx::CLAIM_A_FAMILY_0;
    let other = t.nullifier_of(c).add(&n(&t.env, 1));
    assert_eq!(t.try_claim(A, &t.recipient_of(c), &other, &proof_of(&t.env, c)), Err(AidError::InvalidProof));
    assert!(!t.aid().is_spent(&A, &other));
    assert!(!t.aid().is_spent(&A, &t.nullifier_of(c)));
    assert_eq!(t.token().balance(&t.recipient_of(c)), 0);
}

#[test]
fn proof_for_one_aid_fails_in_another_deployment() {
    // Outro aid, com o mesmo verifier, o mesmo token, o mesmo cadastro e os mesmos
    // critérios, tem outro endereço, logo outro escopo: a prova feita para o primeiro não vale.
    let t = setup_real();
    t.open_fixture_funded();
    let other = t.env.register(Aid, (t.admin.clone(), t.verifier.clone(), t.token.clone()));
    let aid2 = AidClient::new(&t.env, &other);
    aid2.enroll(&u256s(&t.env, &fx::LEAVES_1));
    let s = aid2.open_campaign(&A, &AMOUNT, &UNTIL, &1, &municipios(&t.env, &fx::MUNICIPIOS_A), &fx::RENDA_MAX_A);
    assert_eq!((s.root, s.criteria_hash), (u256(&t.env, &fx::ROOT_A), u256(&t.env, &fx::CRITERIA_HASH_A)));
    let donor = Address::generate(&t.env);
    t.token().mint(&donor, &AMOUNT);
    aid2.fund(&A, &donor, &AMOUNT);
    let c = &fx::CLAIM_A_FAMILY_0;
    let (recipient, nullifier, p) = (t.recipient_of(c), t.nullifier_of(c), proof_of(&t.env, c));
    assert_eq!(try_claim_on(&aid2, A, &recipient, &nullifier, &p), Err(AidError::InvalidProof));
    assert!(!aid2.is_spent(&A, &nullifier));
    assert_eq!(t.token().balance(&recipient), 0);
    // Controle positivo: no aid para o qual a prova foi feita, ela paga.
    t.send(c);
    assert_eq!(t.token().balance(&recipient), AMOUNT);
}

#[test]
fn claim_rejects_unknown_campaign() {
    let t = setup_real();
    t.open_fixture_funded();
    assert_eq!(t.try_send(B + 7, &fx::CLAIM_A_FAMILY_0), Err(AidError::CampaignNotFound));
}

#[test]
fn claim_rejects_closed_campaign() {
    let t = setup_real();
    t.open_fixture_funded();
    t.aid().close_campaign(&A);
    assert_eq!(t.try_send(A, &fx::CLAIM_A_FAMILY_0), Err(AidError::CampaignClosed));
    assert!(!t.aid().stats(&A).open);
}

#[test]
fn claim_without_funds_is_refused_and_keeps_nullifier_unspent() {
    let t = setup_real();
    t.open_fixture(); // ninguém doou ainda
    let c = &fx::CLAIM_A_FAMILY_0;
    assert_eq!(t.try_send(A, c), Err(AidError::InsufficientFunds));
    assert!(!t.aid().is_spent(&A, &t.nullifier_of(c)));
    assert_eq!(t.aid().stats(&A).claimed, 0);
    // Depois de financiada, a mesma prova funciona.
    t.fund(A, AMOUNT);
    t.send(c);
    assert_eq!(t.token().balance(&t.recipient_of(c)), AMOUNT);
    assert_eq!(t.aid().stats(&A).balance, 0);
}

#[test]
fn replay_without_funds_gets_insufficient_funds_and_then_already_claimed() {
    // Família que já sacou, numa campanha sem saldo para mais um saque: recebe
    // InsufficientFunds (#17), porque o saldo é conferido antes do nullifier. Depois de
    // uma nova doação, recebe AlreadyClaimed (#7). Nos dois casos, nada é pago.
    let t = setup_real();
    t.open_fixture();
    t.fund(A, AMOUNT); // saldo para um saque só
    let c = &fx::CLAIM_A_FAMILY_0;
    t.send(c);
    assert_eq!(t.aid().stats(&A).balance, 0);
    assert_eq!(t.try_send(A, c), Err(AidError::InsufficientFunds));
    t.fund(A, AMOUNT);
    assert_eq!(t.try_send(A, c), Err(AidError::AlreadyClaimed));
    assert_eq!(t.token().balance(&t.recipient_of(c)), AMOUNT);
    let s = t.aid().stats(&A);
    assert_eq!((s.claimed, s.balance), (1, AMOUNT));
}

#[test]
fn campaigns_have_separate_balances() {
    // O contrato guarda o dinheiro da campanha A, mas a B não tem saldo: o saque nela é
    // recusado por falta de saldo (que o claim confere antes da prova, como mostra
    // insufficient_funds_is_checked_before_the_proof).
    let t = setup_real();
    t.open_fixture();
    t.fund(A, AMOUNT * 2);
    assert_eq!(t.try_send(B, &fx::CLAIM_B_FAMILY_0), Err(AidError::InsufficientFunds));
    assert_eq!(t.token().balance(&t.aid), AMOUNT * 2);
    assert_eq!((t.aid().stats(&A).balance, t.aid().stats(&B).balance), (AMOUNT * 2, 0));
}

#[test]
fn claim_until_the_deadline_and_not_after() {
    let t = setup_real();
    t.open_fixture_funded();
    let c = &fx::CLAIM_A_FAMILY_0;
    t.env.ledger().set_timestamp(UNTIL + 1);
    assert_eq!(t.try_send(A, c), Err(AidError::ClaimWindowOver));
    assert!(!t.aid().is_spent(&A, &t.nullifier_of(c)));
    t.env.ledger().set_timestamp(UNTIL);
    t.send(c);
    assert_eq!(t.token().balance(&t.recipient_of(c)), AMOUNT);
}

#[test]
fn closed_campaign_after_the_deadline_refuses_claim_and_fund_as_closed() {
    // Fechada e vencida ao mesmo tempo: o saque e a doação recebem CampaignClosed (#2),
    // e não ClaimWindowOver (#15), porque a campanha fechada é conferida primeiro.
    let t = setup_real();
    t.open_fixture_funded();
    t.aid().close_campaign(&A);
    t.env.ledger().set_timestamp(UNTIL + 1);
    assert_eq!(t.try_send(A, &fx::CLAIM_A_FAMILY_0), Err(AidError::CampaignClosed));
    let donor = Address::generate(&t.env);
    t.token().mint(&donor, &AMOUNT);
    assert_eq!(t.aid().try_fund(&A, &donor, &AMOUNT), Err(Ok(AidError::CampaignClosed)));
    assert_eq!(t.token().balance(&donor), AMOUNT);
}

#[test]
fn claim_is_refused_once_max_claims_were_paid() {
    // O teto é o max_claims da abertura, não o tamanho do cadastro: com teto 1, o segundo
    // saque é recusado (#16) antes de olhar a prova, com uma prova válida e com saldo para
    // pagar, e também com uma prova adulterada (#16, e não #8).
    let t = setup_real();
    t.aid().enroll(&u256s(&t.env, &fx::LEAVES_1));
    assert_eq!(t.open_a(1).max_claims, 1);
    t.fund(A, AMOUNT * 2);
    t.send(&fx::CLAIM_A_FAMILY_0);
    let c = &fx::CLAIM_A_FAMILY_1;
    assert_eq!(t.try_send(A, c), Err(AidError::AllClaimed));
    let mut forged = proof_of(&t.env, c);
    forged.c = forged.a.clone();
    assert_eq!(t.try_claim(A, &t.recipient_of(c), &t.nullifier_of(c), &forged), Err(AidError::AllClaimed));
    assert!(!t.aid().is_spent(&A, &t.nullifier_of(c)));
    assert_eq!(t.token().balance(&t.recipient_of(c)), 0);
    let s = t.aid().stats(&A);
    assert_eq!((s.claimed, s.balance), (1, AMOUNT));
}

// ------------------------------------------------------------------ verifier de teste

#[test]
fn the_test_verifier_accepts_only_the_exact_signals_in_order() {
    // O verifier de teste não aceita "qualquer coisa": a prova vale só para a lista exata
    // de sinais, na ordem; trocar a ordem, tirar ou acrescentar um sinal, ou mudar a
    // prova, dá false.
    let t = setup();
    let env = &t.env;
    let p = t.new_proof();
    let s = vec![env, n(env, 1), n(env, 2), n(env, 3), n(env, 4), n(env, 5)];
    t.verifier().accept(&p, &s);
    let fr = |v: &Vec<U256>| -> Vec<Fr> {
        let mut out = Vec::new(env);
        for x in v.iter() {
            out.push_back(Fr::from_u256(x));
        }
        out
    };
    let v = t.verifier();
    assert!(v.verify_proof_embedded(&p, &fr(&s)));
    assert!(!v.verify_proof_embedded(&p, &fr(&vec![env, n(env, 1), n(env, 2), n(env, 3), n(env, 5), n(env, 4)])));
    assert!(!v.verify_proof_embedded(&p, &fr(&s.slice(0..4))));
    let mut six = s.clone();
    six.push_back(n(env, 6));
    assert!(!v.verify_proof_embedded(&p, &fr(&six)));
    assert!(!v.verify_proof_embedded(&t.new_proof(), &fr(&s)));
}

#[test]
fn claim_sends_the_five_public_signals_in_the_circuit_order() {
    // Ordem do circuito v3: nullifierHash, root, scope, recipientHash, criteriaHash. Os
    // quatro últimos vêm do contrato. Aqui só a raiz (naive_root) e o criteriaHash
    // (criteria_hash_by_nodes) saem de cálculos do próprio teste; o escopo e o hash do
    // destinatário vêm de scope_of e recipient_hash_of do contrato, e por isso este teste
    // confere a ordem dos sinais, não a codificação deles. A codificação é conferida contra
    // valores independentes em the_contract_reproduces_the_public_signals_of_the_real_proofs.
    // Usa o verifier de teste, que guarda os sinais recebidos.
    let t = ready();
    let env = &t.env;
    let recipient = Address::generate(env);
    let (nullifier, proof) = t.prove(1, ID, &recipient);
    t.aid().claim(&ID, &recipient, &nullifier, &proof);
    let scope = t.aid().scope_of(&ID);
    let expected = vec![
        env,
        p2(env, n(env, FAMILIES[1].nullifier_key), scope.clone()),
        naive_root(env, &t.leaves.borrow()),
        scope,
        t.aid().recipient_hash_of(&recipient),
        criteria_hash_by_nodes(env, ENCHENTE.municipios, ENCHENTE.renda_max),
    ];
    assert_eq!(t.verifier().last_signals(), expected);
    assert_eq!(t.verifier().calls(), 1);
}

#[test]
fn a_verifier_failure_counts_as_invalid_proof() {
    // Qualquer falha do verifier (pânico, trap) vira prova inválida, sem gravar nada.
    let t = ready();
    let recipient = Address::generate(&t.env);
    let (nullifier, proof) = t.prove(0, ID, &recipient);
    t.verifier().trap_on(&proof);
    assert_eq!(t.try_claim(ID, &recipient, &nullifier, &proof), Err(AidError::InvalidProof));
    assert!(!t.aid().is_spent(&ID, &nullifier));
    assert_eq!(t.aid().stats(&ID).claimed, 0);
}

#[test]
fn proof_with_other_criteria_fails() {
    // O hash dos critérios vem do contrato, não de quem envia: uma prova feita com uma
    // renda máxima maior, ou com um município a mais, não passa na campanha, com a raiz e
    // o escopo certos. O verifier de teste aceita cada prova só com a lista exata de
    // sinais; o controle no fim mostra que o 5º sinal que o contrato envia é o
    // criteria_hash gravado na abertura, e que a prova feita com ele é aceita.
    let t = ready();
    let recipient = Address::generate(&t.env);
    let root = t.root_at_open(ID);
    let richer = criteria_hash_by_nodes(&t.env, ENCHENTE.municipios, 120_000);
    let (nullifier, proof) = t.prove_with(3, ID, &recipient, &root, &richer);
    assert_eq!(t.try_claim(ID, &recipient, &nullifier, &proof), Err(AidError::InvalidProof));
    let wider = criteria_hash_by_nodes(&t.env, &[CANOAS, ELDORADO_DO_SUL, SAO_LEOPOLDO, PORTO_ALEGRE, FORTALEZA], 80_000);
    let (nullifier, proof) = t.prove_with(4, ID, &recipient, &root, &wider);
    assert_eq!(t.try_claim(ID, &recipient, &nullifier, &proof), Err(AidError::InvalidProof));
    assert_eq!(t.aid().stats(&ID).claimed, 0);
    assert_eq!(t.token().balance(&recipient), 0);

    // Controle: com os critérios da campanha, o saque passa, e o verifier recebeu como 5º
    // sinal o criteria_hash do stats (diferente dos dois usados acima).
    let recorded = t.aid().stats(&ID).criteria_hash;
    assert!(recorded != richer && recorded != wider);
    let (nullifier, proof) = t.prove_with(0, ID, &recipient, &root, &recorded);
    t.aid().claim(&ID, &recipient, &nullifier, &proof);
    assert_eq!(t.verifier().last_signals().get(4), Some(recorded));
    assert_eq!(t.aid().stats(&ID).claimed, 1);
}

// A ordem das conferências do claim: campanha fechada (#2), prazo (#15), teto (#16) e
// saldo (#17) vêm antes da prova. Cada teste usa uma prova que o verifier de teste
// recusa (ele só aceita provas registradas com `accept`): se a prova fosse conferida
// primeiro, o erro seria InvalidProof (#8). O controle, no mesmo teste, mostra que essa
// prova recebe #8 quando chega ao verifier. O teto (#16) está em
// claim_is_refused_once_max_claims_were_paid, com uma prova real adulterada.

#[test]
fn insufficient_funds_is_checked_before_the_proof() {
    let t = setup();
    t.enroll_all();
    t.open(ID, &ENCHENTE, 2); // ninguém doou ainda
    let recipient = Address::generate(&t.env);
    let (nullifier, _) = t.prove(0, ID, &recipient);
    let refused = t.new_proof(); // nunca registrada no verifier de teste
    assert_eq!(t.try_claim(ID, &recipient, &nullifier, &refused), Err(AidError::InsufficientFunds));
    // Controle: com saldo, a mesma prova chega ao verifier e é recusada.
    t.fund(ID, AMOUNT);
    assert_eq!(t.try_claim(ID, &recipient, &nullifier, &refused), Err(AidError::InvalidProof));
    assert!(!t.aid().is_spent(&ID, &nullifier));
    assert_eq!(t.aid().stats(&ID).claimed, 0);
}

#[test]
fn deadline_is_checked_before_the_proof() {
    let t = ready();
    let recipient = Address::generate(&t.env);
    let (nullifier, _) = t.prove(0, ID, &recipient);
    let refused = t.new_proof();
    t.env.ledger().set_timestamp(UNTIL + 1);
    assert_eq!(t.try_claim(ID, &recipient, &nullifier, &refused), Err(AidError::ClaimWindowOver));
    // Controle: dentro do prazo, a mesma prova chega ao verifier e é recusada.
    t.env.ledger().set_timestamp(UNTIL);
    assert_eq!(t.try_claim(ID, &recipient, &nullifier, &refused), Err(AidError::InvalidProof));
    assert!(!t.aid().is_spent(&ID, &nullifier));
}

#[test]
fn closed_campaign_is_checked_before_the_proof() {
    let t = ready();
    let recipient = Address::generate(&t.env);
    let (nullifier, _) = t.prove(0, ID, &recipient);
    let refused = t.new_proof();
    // Controle: com a campanha aberta, a prova chega ao verifier e é recusada.
    assert_eq!(t.try_claim(ID, &recipient, &nullifier, &refused), Err(AidError::InvalidProof));
    t.aid().close_campaign(&ID);
    assert_eq!(t.try_claim(ID, &recipient, &nullifier, &refused), Err(AidError::CampaignClosed));
    assert!(!t.aid().is_spent(&ID, &nullifier));
}

// ------------------------------------------------------------------ cadastro

#[test]
fn registry_root_matches_the_tree_the_family_builds() {
    // As raízes de scripts/lib/tree.ts (tree_vectors.rs, as mesmas do tree_test), agora
    // pelo cadastro do contrato, em lotes de tamanhos variados: a raiz do registry_stats
    // a cada lote, e a gravada pela campanha, são as da árvore da família.
    let t = setup();
    t.env.cost_estimate().budget().reset_unlimited();
    let mut done = 0usize;
    for (count, expected) in ROOTS.iter() {
        let mut batch = Vec::new(&t.env);
        for leaf in LEAVES[done..*count as usize].iter() {
            batch.push_back(u256(&t.env, leaf));
        }
        assert_eq!(t.aid().enroll(&batch), *count);
        done = *count as usize;
        let expected = RegistryStats { enrolled: *count, root: u256(&t.env, expected) };
        assert_eq!(t.aid().registry_stats(), expected, "{count} folhas");
    }
    let s = t.aid().open_campaign(&ID, &AMOUNT, &UNTIL, &1, &municipios(&t.env, &[CANOAS]), &0);
    assert_eq!((s.enrolled, s.root), (300, u256(&t.env, &ROOTS[ROOTS.len() - 1].1)));
}

#[test]
fn families_enrolled_after_opening_do_not_change_the_campaign() {
    // A campanha guarda a raiz e o total do cadastro de quando abriu; o cadastro segue
    // crescendo, com a raiz nova no registry_stats e as folhas na mesma página.
    let t = setup();
    assert_eq!(t.enroll(&[0, 1, 2, 3]), 4);
    let before = t.open(ID, &ENCHENTE, 4);
    assert_eq!(t.enroll(&[4, 5]), 6);
    let registry = t.aid().registry_stats();
    assert_eq!(registry, RegistryStats { enrolled: 6, root: naive_root(&t.env, &t.leaves.borrow()) });
    assert_eq!(t.aid().leaves(&0), t.leaves_of(&[0, 1, 2, 3, 4, 5]));
    assert_ne!(registry.root, before.root);
    let s = t.aid().stats(&ID);
    assert_eq!((s.enrolled, s.max_claims, s.root.clone()), (4, 4, before.root));
    assert_eq!(s.root, naive_root(&t.env, &t.leaves.borrow()[..4]));
    let after = t.open(ID + 1, &ENCHENTE, 6);
    assert_eq!((after.enrolled, after.root), (6, registry.root));
}

#[test]
fn empty_registry_has_the_root_of_the_empty_tree() {
    let t = setup();
    assert_eq!(t.aid().registry_stats(), RegistryStats { enrolled: 0, root: naive_root(&t.env, &[]) });
    assert_eq!(t.aid().leaves(&0), Vec::new(&t.env));
}

#[test]
fn enroll_rejects_noncanonical_leaf() {
    let t = setup();
    assert_eq!(t.aid().try_enroll(&vec![&t.env, t.r()]), Err(Ok(AidError::NonCanonicalCommitment)));
    let mut batch = t.small(0, 2);
    batch.push_back(t.r().add(&n(&t.env, 5)));
    assert_eq!(t.aid().try_enroll(&batch), Err(Ok(AidError::NonCanonicalCommitment)));
    assert_eq!(t.aid().registry_stats().enrolled, 0);
    // R - 1 é o maior valor aceito.
    assert_eq!(t.aid().enroll(&vec![&t.env, t.r().sub(&n(&t.env, 1))]), 1);
}

#[test]
fn enroll_rejects_a_repeated_leaf() {
    use soroban_sdk::{testutils::Events as _, Event as _};
    let t = setup();
    t.aid().enroll(&t.small(0, 3));
    let enrolled = crate::Enrolled { total: 3 }.to_xdr(&t.env, &t.aid);
    assert!(t.env.events().all().events().contains(&enrolled));
    // Repetida em outro lote...
    assert_eq!(t.aid().try_enroll(&t.small(2, 2)), Err(Ok(AidError::DuplicateCommitment)));
    // ...e dentro do mesmo lote.
    let mut v = t.small(10, 2);
    v.push_back(n(&t.env, 11));
    assert_eq!(t.aid().try_enroll(&v), Err(Ok(AidError::DuplicateCommitment)));
    // Lote recusado não grava nada: nem a lista, nem a marca de cadastrada das folhas
    // que vieram antes da repetida (11 e 12 entram depois, num lote válido).
    assert_eq!(t.aid().leaves(&0), t.small(0, 3));
    assert_eq!(t.aid().enroll(&t.small(10, 2)), 5);
    // Com uma campanha aberta, o cadastro continua aceitando folhas novas e recusando as repetidas.
    t.aid().open_campaign(&ID, &AMOUNT, &UNTIL, &5, &municipios(&t.env, &[CANOAS]), &0);
    assert_eq!(t.aid().try_enroll(&t.small(0, 1)), Err(Ok(AidError::DuplicateCommitment)));
    assert_eq!(t.aid().enroll(&t.small(20, 1)), 6);
}

#[test]
fn enroll_rejects_an_empty_list() {
    // Na v2 a lista vazia passava sem inserir nada (e regravava a árvore); a v3 recusa.
    let t = setup();
    assert_eq!(t.aid().try_enroll(&Vec::new(&t.env)), Err(Ok(AidError::EmptyEnrollment)));
    t.enroll(&[0, 1]);
    assert_eq!(t.aid().try_enroll(&Vec::new(&t.env)), Err(Ok(AidError::EmptyEnrollment)));
    assert_eq!(t.aid().registry_stats().enrolled, 2);
}

#[test]
fn leaves_are_published_in_pages() {
    let t = setup();
    t.env.cost_estimate().budget().reset_unlimited();
    for k in 0..10 {
        t.aid().enroll(&t.small(k * 30, 30));
    }
    assert_eq!(t.aid().leaves(&0), t.small(0, PAGE_SIZE));
    assert_eq!(t.aid().leaves(&1), t.small(PAGE_SIZE, 300 - PAGE_SIZE));
    assert_eq!(t.aid().leaves(&2), Vec::new(&t.env));
}

/// Nós de uma árvore em que todas as folhas valem `leaf`: z(0) = leaf e
/// z(i + 1) = H(z(i), z(i)). Em qualquer quantidade de folhas, a fronteira dessa
/// árvore tem z(i) no nível i, e a raiz da árvore cheia é z(16).
fn uniform_levels(env: &Env, leaf: &U256) -> std::vec::Vec<U256> {
    let mut z = std::vec![leaf.clone()];
    for i in 0..DEPTH as usize {
        let up = p2(env, z[i].clone(), z[i].clone());
        z.push(up);
    }
    z
}

/// Monta direto no armazenamento o cadastro de `count` folhas iguais (cadastrar
/// 65.536 folhas uma a uma seria lento demais no teste).
fn inject_uniform_tree(t: &Ctx, count: u32, z: &[U256]) {
    t.env.as_contract(&t.aid, || {
        let mut tree = crate::tree::Tree::empty(&t.env);
        for i in 0..DEPTH {
            tree.frontier.set(i, z[i as usize].clone());
        }
        tree.count = count;
        t.env.storage().persistent().set(&crate::DataKey::Tree, &tree);
    });
}

#[test]
fn enroll_caps_at_the_tree_capacity() {
    // Árvore coerente com 65.535 folhas iguais a L: só cabe mais uma. Cadastrar L na
    // última vaga fecha todos os pares, e a raiz da árvore cheia, que o cadastro mostra e
    // a campanha grava, tem de ser z(16).
    let t = setup();
    t.env.cost_estimate().budget().reset_unlimited();
    let leaf = n(&t.env, 7);
    let z = uniform_levels(&t.env, &leaf);
    inject_uniform_tree(&t, MAX_ENROLLED - 1, &z);
    assert_eq!(t.aid().try_enroll(&t.small(1000, 2)), Err(Ok(AidError::EnrollmentFull)));
    assert_eq!(t.aid().enroll(&vec![&t.env, leaf.clone()]), MAX_ENROLLED);
    assert_eq!(t.aid().try_enroll(&t.small(1000, 1)), Err(Ok(AidError::EnrollmentFull)));
    let top = z[DEPTH as usize].clone();
    assert_eq!(t.aid().registry_stats(), RegistryStats { enrolled: MAX_ENROLLED, root: top.clone() });
    let s = t.aid().open_campaign(&ID, &AMOUNT, &UNTIL, &MAX_ENROLLED, &municipios(&t.env, &[CANOAS]), &0);
    assert_eq!((s.root, s.enrolled, s.max_claims), (top, MAX_ENROLLED, MAX_ENROLLED));
}

#[test]
fn the_most_expensive_enroll_of_32_fits_the_network_limit() {
    // O lote de 32 mais caro é o último da árvore (folhas 65.504 a 65.535): 42 hashes,
    // e a página 255, que já tem 224 folhas, é regravada com as 32 novas.
    // Exige menos de 100 milhões de instruções, um quarto do limite da testnet.
    let t = setup();
    t.env.cost_estimate().budget().reset_unlimited();
    let leaf = n(&t.env, 7);
    let z = uniform_levels(&t.env, &leaf);
    inject_uniform_tree(&t, MAX_ENROLLED - 32, &z);
    t.env.as_contract(&t.aid, || {
        let mut page = Vec::new(&t.env);
        for _ in 0..PAGE_SIZE - 32 {
            page.push_back(leaf.clone());
        }
        let last_page = MAX_ENROLLED / PAGE_SIZE - 1;
        t.env.storage().persistent().set(&crate::DataKey::Page(last_page), &page);
    });
    t.env.cost_estimate().budget().reset_default();
    assert_eq!(t.aid().enroll(&t.small(1000, 32)), MAX_ENROLLED);
    let cpu = t.env.cost_estimate().budget().cpu_instruction_cost();
    std::println!("enroll do último lote de 32: {cpu} instruções");
    assert!(cpu < 100_000_000, "{cpu}");
}

#[test]
fn the_most_expensive_open_fits_the_network_limit() {
    // A raiz mais cara é a de 65.535 folhas (16 hashes), e os critérios custam mais 8.
    // Exige menos de 60 milhões de instruções, bem abaixo do limite da testnet (400 milhões).
    let t = setup();
    t.env.cost_estimate().budget().reset_unlimited();
    let z = uniform_levels(&t.env, &n(&t.env, 7));
    inject_uniform_tree(&t, MAX_ENROLLED - 1, &z);
    t.env.cost_estimate().budget().reset_default();
    t.aid().open_campaign(&ID, &AMOUNT, &UNTIL, &1, &municipios(&t.env, SECA.municipios), &SECA.renda_max);
    let cpu = t.env.cost_estimate().budget().cpu_instruction_cost();
    std::println!("open_campaign com 65.535 folhas e 8 municípios: {cpu} instruções");
    assert!(cpu < 60_000_000, "{cpu}");
}

#[test]
fn enroll_of_32_families_fits_the_network_limit() {
    // Exige menos de 60 milhões de instruções, bem abaixo do limite por transação
    // da testnet (400 milhões). O número é o consumo medido aqui, com o código nativo;
    // as transações da rede declaram o que a simulação do WASM estimou.
    let t = setup();
    t.env.cost_estimate().budget().reset_default();
    t.aid().enroll(&t.small(0, 32));
    let cpu = t.env.cost_estimate().budget().cpu_instruction_cost();
    std::println!("enroll de 32: {cpu} instruções");
    assert!(cpu < 60_000_000, "{cpu}");
    t.env.cost_estimate().budget().reset_default();
    t.aid().open_campaign(&ID, &AMOUNT, &UNTIL, &32, &municipios(&t.env, ENCHENTE.municipios), &ENCHENTE.renda_max);
    let cpu = t.env.cost_estimate().budget().cpu_instruction_cost();
    std::println!("open_campaign com 32 folhas e 4 municípios: {cpu} instruções");
    assert!(cpu < 40_000_000, "{cpu}");
}

// ------------------------------------------------------------------ abertura

#[test]
fn open_rejects_an_empty_registry() {
    let t = setup();
    assert_eq!(t.try_open(ID, AMOUNT, UNTIL, 1, ENCHENTE.municipios, 80_000), Err(AidError::NothingEnrolled));
}

#[test]
fn open_rejects_non_positive_amount() {
    let t = setup();
    t.enroll_all();
    assert_eq!(t.try_open(ID, 0, UNTIL, 2, ENCHENTE.municipios, 80_000), Err(AidError::InvalidAmount));
    assert_eq!(t.try_open(ID, -1, UNTIL, 2, ENCHENTE.municipios, 80_000), Err(AidError::InvalidAmount));
}

#[test]
fn open_rejects_a_deadline_that_is_not_in_the_future() {
    let t = setup();
    t.enroll_all();
    assert_eq!(t.try_open(ID, AMOUNT, T0, 2, ENCHENTE.municipios, 80_000), Err(AidError::InvalidDeadline));
    assert_eq!(t.try_open(ID, AMOUNT, T0 - 1, 2, ENCHENTE.municipios, 80_000), Err(AidError::InvalidDeadline));
}

#[test]
fn open_rejects_zero_or_more_than_eight_municipios() {
    let t = setup();
    t.enroll_all();
    assert_eq!(MAX_MUNICIPIOS, 8);
    assert_eq!(t.try_open(ID, AMOUNT, UNTIL, 2, &[], 80_000), Err(AidError::InvalidMunicipios));
    let mut nine = std::vec::Vec::from(SECA.municipios);
    nine.push(FORTALEZA);
    assert_eq!(t.try_open(ID, AMOUNT, UNTIL, 2, &nine, 80_000), Err(AidError::InvalidMunicipios));
    assert_eq!(t.aid().try_stats(&ID), Err(Ok(AidError::CampaignNotFound)));
    // 1 e 8 municípios são aceitos.
    assert_eq!(t.open(ID, &SO_CANOAS, 2).municipios.len(), 1);
    assert_eq!(t.open(ID + 1, &SECA, 2).municipios.len(), 8);
}

#[test]
fn open_rejects_codes_that_are_not_7_digit_ibge_codes() {
    // Código de município fora de 1.000.000 a 9.999.999 é recusado (#19), sozinho ou no
    // meio de uma lista válida, e nada é gravado. Os dois extremos são aceitos.
    let t = setup();
    t.enroll_all();
    assert_eq!((MIN_MUNICIPIO, MAX_MUNICIPIO), (1_000_000, 9_999_999));
    for bad in [0, 999_999, 10_000_000, u32::MAX] {
        assert_eq!(t.try_open(ID, AMOUNT, UNTIL, 2, &[bad], 80_000), Err(AidError::InvalidMunicipios), "{bad}");
        let mixed = [CANOAS, PORTO_ALEGRE, bad, SAO_LEOPOLDO];
        assert_eq!(t.try_open(ID, AMOUNT, UNTIL, 2, &mixed, 80_000), Err(AidError::InvalidMunicipios), "{bad}");
    }
    assert_eq!(t.aid().try_stats(&ID), Err(Ok(AidError::CampaignNotFound)));
    let edges = [MIN_MUNICIPIO, CANOAS, MAX_MUNICIPIO];
    let s = t.try_open(ID, AMOUNT, UNTIL, 2, &edges, 80_000).unwrap();
    assert_eq!(s.municipios, municipios(&t.env, &edges));
    assert_eq!(s.criteria_hash, criteria_hash_by_nodes(&t.env, &edges, 80_000));
}

#[test]
fn open_rejects_max_claims_zero_or_above_the_registry() {
    let t = setup();
    t.enroll_all();
    assert_eq!(t.try_open(ID, AMOUNT, UNTIL, 0, ENCHENTE.municipios, 80_000), Err(AidError::InvalidMaxClaims));
    assert_eq!(t.try_open(ID, AMOUNT, UNTIL, 7, ENCHENTE.municipios, 80_000), Err(AidError::InvalidMaxClaims));
    assert_eq!(t.try_open(ID, AMOUNT, UNTIL, 6, ENCHENTE.municipios, 80_000).unwrap().max_claims, 6);
    // O limite é o cadastro de cada abertura: com mais famílias, a campanha nova pode ter teto maior.
    t.aid().enroll(&t.small(0, 2));
    assert_eq!(t.try_open(ID + 1, AMOUNT, UNTIL, 9, ENCHENTE.municipios, 80_000), Err(AidError::InvalidMaxClaims));
    assert_eq!(t.try_open(ID + 1, AMOUNT, UNTIL, 8, ENCHENTE.municipios, 80_000).unwrap().max_claims, 8);
}

#[test]
fn open_twice_fails() {
    let t = setup();
    t.enroll_all();
    t.open(ID, &ENCHENTE, 2);
    assert_eq!(t.try_open(ID, AMOUNT, UNTIL, 2, SECA.municipios, 60_000), Err(AidError::CampaignExists));
}

#[test]
fn open_records_the_registry_the_criteria_and_their_hash() {
    let t = setup();
    t.enroll_all();
    let s = t.open(ID, &SECA, 3);
    let expected = CampaignStats {
        enrolled: 6,
        max_claims: 3,
        claimed: 0,
        paid: 0,
        amount: AMOUNT,
        balance: 0,
        claim_until: UNTIL,
        root: naive_root(&t.env, &t.leaves.borrow()),
        municipios: municipios(&t.env, SECA.municipios),
        renda_max: SECA.renda_max,
        criteria_hash: criteria_hash_by_nodes(&t.env, SECA.municipios, SECA.renda_max),
        open: true,
    };
    assert_eq!(s, expected);
    assert_eq!(t.aid().stats(&ID), expected);
}

#[test]
fn open_publishes_the_campaign() {
    use soroban_sdk::{testutils::Events as _, Event as _};
    let t = setup();
    t.enroll_all();
    t.open(ID, &ENCHENTE, 2);
    let expected = crate::Opened {
        campaign_id: ID,
        root: naive_root(&t.env, &t.leaves.borrow()),
        enrolled: 6,
        max_claims: 2,
        amount: AMOUNT,
        claim_until: UNTIL,
        municipios: municipios(&t.env, ENCHENTE.municipios),
        renda_max: ENCHENTE.renda_max,
        criteria_hash: criteria_hash_by_nodes(&t.env, ENCHENTE.municipios, ENCHENTE.renda_max),
    }
    .to_xdr(&t.env, &t.aid);
    assert!(t.env.events().all().events().contains(&expected));
}

#[test]
fn close_twice_fails_and_unknown_campaign_has_no_stats() {
    use soroban_sdk::{testutils::Events as _, Event as _};
    let t = setup();
    assert_eq!(t.aid().try_close_campaign(&ID), Err(Ok(AidError::CampaignNotFound)));
    assert_eq!(t.aid().try_stats(&ID), Err(Ok(AidError::CampaignNotFound)));
    t.enroll_all();
    t.open(ID, &ENCHENTE, 2);
    t.aid().close_campaign(&ID);
    let closed = crate::Closed { campaign_id: ID }.to_xdr(&t.env, &t.aid);
    assert!(t.env.events().all().events().contains(&closed));
    assert_eq!(t.aid().try_close_campaign(&ID), Err(Ok(AidError::CampaignClosed)));
}

// ------------------------------------------------------------------ critérios

// Hashes calculados com o Poseidon do circuito (circuits/hash2, pelo poseidon2 de
// scripts/lib/poseidon.ts), uma implementação independente do soroban_poseidon, com a
// mesma fórmula: lista completada até 8 repetindo o último, árvore de 8 folhas e P2(hm, rendaMax).
/// Só Fortaleza, renda máxima 0.
const CRITERIA_FORTALEZA_0: [u8; 32] = [
    0x55, 0x15, 0x18, 0xff, 0xf2, 0x59, 0x5e, 0xad, 0x9d, 0x08, 0x7b, 0x30, 0x77, 0x5f, 0xbe, 0x32,
    0x89, 0xd2, 0x74, 0x65, 0x1a, 0xeb, 0x0d, 0xcc, 0x33, 0x3d, 0x20, 0xc7, 0x53, 0x88, 0x6e, 0x37,
];
/// SECA.municipios (8), renda máxima 2^32 - 1.
const CRITERIA_SECA_MAX: [u8; 32] = [
    0x41, 0xef, 0x76, 0x19, 0x87, 0x6c, 0x27, 0x6e, 0xb8, 0x47, 0xd2, 0x9c, 0x5e, 0xe3, 0xa9, 0xf8,
    0x69, 0xb8, 0x53, 0x0f, 0x37, 0xe4, 0x7a, 0x45, 0xa4, 0xc3, 0xfc, 0x29, 0x79, 0x42, 0x86, 0x0f,
];

/// Municípios, renda máxima e, quando houver, o hash calculado pelo Poseidon do circuito.
type CriteriaCase = (&'static [u32], u32, Option<[u8; 32]>);

#[test]
fn criteria_hash_matches_poseidon_node_by_node_and_the_circuit_values() {
    // Os critérios das duas campanhas das provas reais (os hashes vêm do script que gerou
    // a fixture), outros dois calculados à parte com o Poseidon do circuito e mais dois
    // conferidos só nó a nó (None).
    let t = setup();
    t.enroll_all();
    let cases: [CriteriaCase; 6] = [
        (&fx::MUNICIPIOS_A, fx::RENDA_MAX_A, Some(fx::CRITERIA_HASH_A)),
        (&fx::MUNICIPIOS_B, fx::RENDA_MAX_B, Some(fx::CRITERIA_HASH_B)),
        (&[FORTALEZA], 0, Some(CRITERIA_FORTALEZA_0)),
        (SECA.municipios, u32::MAX, Some(CRITERIA_SECA_MAX)),
        (&[CANOAS, PETROLINA], 1, None),
        (&[MOSSORO, CANOAS, PATOS, CAICO, QUIXADA, PORTO_ALEGRE, JUAZEIRO], 59_999, None),
    ];
    for (i, (ms, renda_max, circuit)) in cases.iter().enumerate() {
        let id = i as u32 + 1;
        let s = t.try_open(id, AMOUNT, UNTIL, 1, ms, *renda_max).unwrap();
        assert_eq!(s.criteria_hash, criteria_hash_by_nodes(&t.env, ms, *renda_max), "caso {i}");
        if let Some(expected) = circuit {
            assert_eq!(s.criteria_hash, u256(&t.env, expected), "caso {i}");
        }
        assert_eq!(t.aid().stats(&id).criteria_hash, s.criteria_hash);
    }
}

#[test]
fn criteria_are_padded_by_repeating_the_last_municipio() {
    let env = Env::default();
    let mut h = crate::tree::Hasher::new(&env);
    let mut hash = |ms: &[u32], renda_max: u32| crate::criteria::criteria_hash(&env, &mut h, &municipios(&env, ms), renda_max);
    let short = hash(&[CANOAS, PORTO_ALEGRE], 80_000);
    let padded = hash(&[CANOAS, PORTO_ALEGRE, PORTO_ALEGRE, PORTO_ALEGRE, PORTO_ALEGRE, PORTO_ALEGRE, PORTO_ALEGRE, PORTO_ALEGRE], 80_000);
    assert_eq!(short, padded);
    // Completar com zero daria outro hash; a ordem da lista e a renda também contam.
    assert_ne!(short, hash(&[CANOAS, PORTO_ALEGRE, 0, 0, 0, 0, 0, 0], 80_000));
    assert_ne!(short, hash(&[PORTO_ALEGRE, CANOAS], 80_000));
    assert_ne!(short, hash(&[CANOAS, PORTO_ALEGRE], 80_001));
}

// Folha de uma família com nullifierKey 11, secret 22, Canoas e R$ 500,00 por pessoa,
// calculada com o Poseidon do circuito (scripts/lib/poseidon.ts).
const FAMILY_COMMIT_11_22: [u8; 32] = [
    0x11, 0x41, 0x37, 0xa6, 0x8d, 0x01, 0xa9, 0x25, 0xd9, 0xf1, 0xe0, 0x93, 0xdc, 0x16, 0x08, 0x4e,
    0x31, 0x68, 0xbb, 0x18, 0xdb, 0xc2, 0x4e, 0x15, 0xd2, 0x19, 0x7a, 0x44, 0x51, 0x0d, 0x0e, 0x90,
];
const ATTRS_CANOAS_50000: [u8; 32] = [
    0x30, 0xe6, 0x4d, 0xa3, 0x35, 0x33, 0x0e, 0x1d, 0x59, 0x71, 0xd7, 0xa0, 0x26, 0x35, 0xa8, 0x53,
    0x67, 0xcd, 0x7f, 0x5a, 0x2e, 0x21, 0x14, 0xcc, 0xd6, 0x77, 0x42, 0xa0, 0x60, 0xc5, 0x38, 0x82,
];
const LEAF_11_22_CANOAS_50000: [u8; 32] = [
    0x23, 0x95, 0x60, 0xb2, 0x01, 0xb6, 0xc7, 0x82, 0x60, 0x51, 0xcd, 0x0e, 0xb2, 0x6f, 0xbf, 0x5b,
    0xdd, 0x3c, 0x10, 0xc7, 0x04, 0x1b, 0xbf, 0x51, 0x28, 0xee, 0x8e, 0xd3, 0xec, 0x4c, 0x01, 0xf2,
];

#[test]
fn leaf_formula_of_the_tests_matches_the_circuit_poseidon() {
    // As folhas das famílias sintéticas são montadas como o órgão as monta:
    // P2(P2(nullifierKey, secret), P2(municipio, renda)).
    let env = Env::default();
    let f = Family { nullifier_key: 11, secret: 22, municipio: CANOAS, renda: 50_000 };
    assert_eq!(p2(&env, n(&env, 11), n(&env, 22)), u256(&env, &FAMILY_COMMIT_11_22));
    assert_eq!(p2(&env, n(&env, CANOAS), n(&env, 50_000)), u256(&env, &ATTRS_CANOAS_50000));
    assert_eq!(leaf_of(&env, &f), u256(&env, &LEAF_11_22_CANOAS_50000));
}

// ------------------------------------------------------------------ doação e devolução

#[test]
fn anyone_can_fund_an_open_campaign_with_their_own_signature() {
    use soroban_sdk::{testutils::Events as _, Event as _};
    let t = setup();
    t.enroll_all();
    t.open(ID, &ENCHENTE, 2);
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
    t.enroll_all();
    t.open(ID, &ENCHENTE, 2);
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
    t.enroll_all();
    t.open(ID, &ENCHENTE, 2);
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
    let t = setup_real();
    t.open_fixture();
    t.fund(A, AMOUNT * 4);
    t.send(&fx::CLAIM_A_FAMILY_0);
    let to = Address::generate(&t.env);
    // Nem fechando a campanha o órgão pega o dinheiro antes do prazo.
    t.aid().close_campaign(&A);
    assert_eq!(t.aid().try_reclaim(&A, &to), Err(Ok(AidError::ClaimWindowOpen)));
    t.env.ledger().set_timestamp(UNTIL);
    assert_eq!(t.aid().try_reclaim(&A, &to), Err(Ok(AidError::ClaimWindowOpen)));
    t.env.ledger().set_timestamp(UNTIL + 1);
    assert_eq!(t.aid().reclaim(&A, &to), AMOUNT * 3);
    let expected = crate::Reclaimed { campaign_id: A, to: to.clone(), amount: AMOUNT * 3 }.to_xdr(&t.env, &t.aid);
    assert!(t.env.events().all().events().contains(&expected));
    assert_eq!(t.token().balance(&to), AMOUNT * 3);
    assert_eq!(t.aid().stats(&A).balance, 0);
    // Uma segunda vez não há o que devolver.
    assert_eq!(t.aid().reclaim(&A, &to), 0);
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
    // Dinheiro mandado para o próprio aid fora do `fund` não entra em campanha nenhuma e
    // fica preso. Aqui pelo `reclaim`: a campanha zera, o aid continua com os BRLt no
    // token, e nenhuma chamada os tira de lá.
    let t = ready();
    t.env.ledger().set_timestamp(UNTIL + 1);
    assert_eq!(t.aid().reclaim(&ID, &t.aid), AMOUNT * 2);
    assert_eq!(t.aid().stats(&ID).balance, 0);
    assert_eq!(t.token().balance(&t.aid), AMOUNT * 2);
    assert_eq!(t.aid().reclaim(&ID, &t.admin), 0);
    assert_eq!(t.token().balance(&t.admin), 0);
}

#[test]
fn reclaim_of_one_campaign_does_not_touch_another() {
    let t = ready();
    let id2 = ID + 1;
    t.aid().open_campaign(&id2, &AMOUNT, &(UNTIL + 10 * DAY), &2, &municipios(&t.env, SECA.municipios), &SECA.renda_max);
    t.fund(id2, AMOUNT * 2);
    t.env.ledger().set_timestamp(UNTIL + 1);
    let to = Address::generate(&t.env);
    assert_eq!(t.aid().reclaim(&ID, &to), AMOUNT * 2);
    assert_eq!(t.aid().try_reclaim(&id2, &to), Err(Ok(AidError::ClaimWindowOpen)));
    assert_eq!(t.aid().stats(&id2).balance, AMOUNT * 2);
    assert_eq!(t.token().balance(&t.aid), AMOUNT * 2);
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
    let t = setup_real_wasm();
    t.open_fixture_funded();
    let funded = AMOUNT * fx::ENROLLED_AT_A as i128;
    let args: Vec<soroban_sdk::Val> = (A, t.aid.clone(), AMOUNT).into_val(&t.env);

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
    assert_eq!(t.aid().stats(&A).balance, funded);
    assert_eq!(t.token().balance(&t.aid), funded + AMOUNT * fx::ENROLLED_AT_B as i128);
}

#[test]
fn a_failed_transfer_undoes_the_whole_claim() {
    // Se a transferência do token falhar, nada do saque fica gravado: o nullifier
    // continua livre e os totais não mudam. Para forçar a falha, o saldo da campanha
    // no armazenamento passa a ser maior do que o aid tem de fato no token (zero), e o
    // token derruba a chamada no saldo insuficiente. No WASM esse pânico vira um trap
    // sem mensagem, com o mesmo código de qualquer outro trap; por isso o teste confere
    // nos diagnósticos que a prova real passou no verifier real e que o trap foi no
    // `transfer` do token.
    use soroban_sdk::IntoVal;
    let t = setup_real_wasm();
    t.open_fixture();
    t.env.as_contract(&t.aid, || {
        let key = crate::DataKey::Campaign(A);
        let mut c: CampaignStats = t.env.storage().persistent().get(&key).unwrap();
        c.balance = AMOUNT * 4;
        t.env.storage().persistent().set(&key, &c);
    });
    let c = &fx::CLAIM_A_FAMILY_0;
    let args = (A, t.recipient_of(c), t.nullifier_of(c), proof_of(&t.env, c)).into_val(&t.env);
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
        c.recipient
    )));
    assert!(!t.aid().is_spent(&A, &t.nullifier_of(c)));
    let s = t.aid().stats(&A);
    assert_eq!((s.claimed, s.paid, s.balance), (0, 0, AMOUNT * 4));
    assert_eq!(t.token().balance(&t.recipient_of(c)), 0);
}

// ------------------------------------------------------------------ admin

#[test]
fn only_admin_manages_campaigns() {
    // Sem a assinatura da admin, cada chamada é recusada pela autorização do host, e não
    // por uma regra do contrato: o cadastro e as campanhas estão prontos para a chamada.
    // O aid roda em WASM para o erro exato aparecer nos diagnósticos.
    use soroban_sdk::IntoVal;
    let t = setup_real_wasm();
    t.open_fixture_funded(); // com a assinatura simulada
    t.env.set_auths(&[]);
    let auth = "Error(Auth, InvalidAction)";
    let other = B + 1;
    assert_eq!(trap_error(&t, "enroll", (t.small(0, 2),).into_val(&t.env)), auth);
    assert_eq!(t.aid().registry_stats().enrolled, fx::ENROLLED_AT_B);
    let open_args = (other, AMOUNT, UNTIL, 1u32, municipios(&t.env, &fx::MUNICIPIOS_B), fx::RENDA_MAX_B);
    assert_eq!(trap_error(&t, "open_campaign", open_args.into_val(&t.env)), auth);
    assert_eq!(t.aid().try_stats(&other), Err(Ok(AidError::CampaignNotFound)));
    assert_eq!(trap_error(&t, "close_campaign", (A,).into_val(&t.env)), auth);
    t.env.ledger().set_timestamp(UNTIL + 1);
    assert_eq!(trap_error(&t, "reclaim", (A, t.admin.clone()).into_val(&t.env)), auth);
    assert!(t.aid().stats(&A).open);
    assert_eq!(t.aid().stats(&A).balance, AMOUNT * fx::ENROLLED_AT_A as i128);
}

#[test]
fn campaign_calls_require_exactly_the_admin_signature() {
    let t = setup();
    // Não basta "alguma assinatura": tem de ser a da admin gravada no construtor, e só ela.
    t.enroll_all();
    assert_eq!(signers(&t), std::vec![t.admin.clone()]);
    t.open(ID, &ENCHENTE, 2);
    assert_eq!(signers(&t), std::vec![t.admin.clone()]);
    t.aid().close_campaign(&ID);
    assert_eq!(signers(&t), std::vec![t.admin.clone()]);
    t.env.ledger().set_timestamp(UNTIL + 1);
    t.aid().reclaim(&ID, &t.admin);
    assert_eq!(signers(&t), std::vec![t.admin.clone()]);
}

// ------------------------------------------------------------------ codificação, armazenamento e eventos

#[test]
fn spent_nullifier_is_persistent_with_a_120_day_ttl() {
    // A defesa contra replay depende disto: uma entrada temporária seria apagada no
    // fim do prazo e reabriria o saque; a persistente arquivada volta como gasta.
    use soroban_sdk::testutils::storage::Persistent as _;
    let t = setup_real();
    t.open_fixture_funded();
    t.send(&fx::CLAIM_A_FAMILY_0);
    let key = crate::DataKey::Spent(A, t.nullifier_of(&fx::CLAIM_A_FAMILY_0));
    t.env.as_contract(&t.aid, || {
        assert!(t.env.storage().persistent().has(&key));
        assert!(!t.env.storage().temporary().has(&key));
        assert_eq!(t.env.storage().persistent().get_ttl(&key), 120 * 17_280);
    });
}

#[test]
fn registry_is_persistent_and_each_opening_renews_the_tree() {
    // O cadastro vive por várias campanhas: árvore, páginas e marcas de cadastrada são
    // persistentes, com 120 dias, e cada abertura de campanha renova a árvore.
    use soroban_sdk::testutils::storage::Persistent as _;
    let t = setup();
    t.enroll_all();
    let leaf = leaf_of(&t.env, &FAMILIES[0]);
    let keys = [crate::DataKey::Tree, crate::DataKey::Page(0), crate::DataKey::Member(leaf)];
    t.env.as_contract(&t.aid, || {
        for key in keys.iter() {
            assert!(t.env.storage().persistent().has(key));
            assert_eq!(t.env.storage().persistent().get_ttl(key), 120 * 17_280);
        }
    });
    // 25 dias depois (antes de a instância do aid, com 30 dias, vencer).
    t.env.ledger().with_mut(|l| l.sequence_number += 25 * 17_280);
    t.env.as_contract(&t.aid, || {
        assert_eq!(t.env.storage().persistent().get_ttl(&crate::DataKey::Tree), 95 * 17_280);
    });
    t.open(ID, &ENCHENTE, 2);
    t.env.as_contract(&t.aid, || {
        assert_eq!(t.env.storage().persistent().get_ttl(&crate::DataKey::Tree), 120 * 17_280);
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
    let t = setup_real();
    t.open_fixture();
    t.fund(A, AMOUNT * 4);
    let c = &fx::CLAIM_A_FAMILY_0;
    let recipient = t.recipient_of(c);
    t.send(c);
    let long = 200 * 17_280;
    let d = t.env.deployer();
    for contract in [&t.aid, &t.verifier, &t.token] {
        d.extend_ttl_for_contract_instance(contract.clone(), long, long);
        d.extend_ttl_for_code(contract.clone(), long, long);
    }
    t.env.as_contract(&t.aid, || {
        t.env.storage().persistent().extend_ttl(&crate::DataKey::Campaign(A), long, long);
    });
    t.env.as_contract(&t.token, || {
        for who in [&t.aid, &recipient] {
            t.env.storage().persistent().extend_ttl(&TokenKey::Balance(who.clone()), long, long);
        }
    });
    t.env.ledger().with_mut(|l| l.sequence_number += 120 * 17_280 + 1);

    assert_eq!(t.try_send(A, c), Err(AidError::AlreadyClaimed));
    assert_eq!(t.token().balance(&recipient), AMOUNT);
    // Controle: o resto do que o saque usa continua acessível.
    assert_eq!(t.aid().stats(&A).claimed, 1);
    assert_eq!(t.token().balance(&t.aid), AMOUNT * 3);
}

#[test]
fn valid_claim_publishes_the_claimed_event() {
    use soroban_sdk::{testutils::Events as _, Event as _};
    let t = setup_real();
    t.open_fixture_funded();
    let c = &fx::CLAIM_B_FAMILY_4;
    t.send(c);
    let expected = crate::Claimed { campaign_id: B, nullifier_hash: t.nullifier_of(c) }.to_xdr(&t.env, &t.aid);
    assert!(t.env.events().all().events().contains(&expected));
}

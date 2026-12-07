#![no_std]
//! Mandacaru: auxílio emergencial com saque anônimo, único por família e auditável.
//!
//! O órgão cadastra os compromissos das famílias (hashes que não revelam quem é
//! quem), publica a raiz da árvore e financia o pool. Cada família saca uma vez
//! por campanha, para um endereço novo, mostrando só uma prova de conhecimento
//! zero: "sou uma das famílias cadastradas, este é meu nullifier desta campanha,
//! e o dinheiro vai para este endereço". Ninguém, nem o órgão, liga o saque à
//! família; e o nullifier impede que a mesma família saque duas vezes.
use soroban_sdk::{
    contract, contractclient, contracterror, contractevent, contractimpl, contracttype,
    crypto::bls12_381::{Bls12381Fr as Fr, Bls12381G1Affine as G1Affine, Bls12381G2Affine as G2Affine},
    token, vec, xdr::ToXdr, Address, Bytes, Env, Vec, U256,
};

/// Ordem do campo escalar do BLS12-381, big-endian.
pub const R_BYTES: [u8; 32] = [
    0x73, 0xed, 0xa7, 0x53, 0x29, 0x9d, 0x7d, 0x48, 0x33, 0x39, 0xd8, 0x08, 0x09, 0xa1, 0xd8, 0x05,
    0x53, 0xbd, 0xa4, 0x02, 0xff, 0xfe, 0x5b, 0xfe, 0xff, 0xff, 0xff, 0xff, 0x00, 0x00, 0x00, 0x01,
];

/// Limite de famílias por campanha: a lista de compromissos fica numa entrada só.
pub const MAX_ENROLLED: u32 = 1024;

const DAY_IN_LEDGERS: u32 = 17_280;
const INSTANCE_TTL: u32 = 30 * DAY_IN_LEDGERS;
const PERSISTENT_TTL: u32 = 120 * DAY_IN_LEDGERS;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum AidError {
    CampaignNotFound = 1,
    CampaignClosed = 2,
    CampaignExists = 3,
    EnrollmentFrozen = 4,
    NonCanonicalNullifier = 5,
    NonCanonicalRoot = 6,
    AlreadyClaimed = 7,
    InvalidProof = 8,
    InvalidAmount = 9,
    NonCanonicalCommitment = 10,
    EnrollmentFull = 11,
}

/// Prova Groth16 no formato do verifier do Caatinga (pontos não comprimidos).
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Proof {
    pub a: G1Affine,
    pub b: G2Affine,
    pub c: G1Affine,
}

/// Situação pública de uma campanha: qualquer um audita os totais.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CampaignStats {
    pub enrolled: u32,
    pub claimed: u32,
    pub paid: i128,
    pub amount: i128,
    pub root: U256,
    pub open: bool,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Admin,
    Verifier,
    Token,
    Commitments(u32),
    Campaign(u32),
    Spent(u32, U256),
}

#[contractevent(data_format = "single-value")]
pub struct Enrolled {
    #[topic]
    pub campaign_id: u32,
    pub total: u32,
}

#[contractevent]
pub struct Opened {
    #[topic]
    pub campaign_id: u32,
    pub root: U256,
    pub amount: i128,
}

#[contractevent(data_format = "single-value")]
pub struct Claimed {
    #[topic]
    pub campaign_id: u32,
    pub nullifier_hash: U256,
}

#[contractevent(data_format = "single-value")]
pub struct Closed {
    #[topic]
    pub campaign_id: u32,
}

/// Só o que o aid usa do verifier. Erro ou trap no verifier contam como prova inválida.
#[contractclient(name = "VerifierClient")]
pub trait Verifier {
    fn verify_proof_embedded(env: Env, proof: Proof, pub_signals: Vec<Fr>) -> bool;
}

fn r(env: &Env) -> U256 {
    U256::from_be_bytes(env, &Bytes::from_array(env, &R_BYTES))
}

/// sha256 com o byte mais significativo zerado: sempre < 2^248 < R.
fn trunc248(env: &Env, data: &Bytes) -> U256 {
    let mut h = env.crypto().sha256(data).to_array();
    h[0] = 0;
    U256::from_be_bytes(env, &Bytes::from_array(env, &h))
}

fn bump_instance(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(INSTANCE_TTL - DAY_IN_LEDGERS, INSTANCE_TTL);
}

fn bump(env: &Env, key: &DataKey) {
    env.storage()
        .persistent()
        .extend_ttl(key, PERSISTENT_TTL - DAY_IN_LEDGERS, PERSISTENT_TTL);
}

fn instance_address(env: &Env, key: &DataKey) -> Address {
    env.storage().instance().get(key).unwrap()
}

fn require_admin(env: &Env) {
    instance_address(env, &DataKey::Admin).require_auth();
    bump_instance(env);
}

fn load_campaign(env: &Env, campaign_id: u32) -> Result<CampaignStats, AidError> {
    let key = DataKey::Campaign(campaign_id);
    let campaign = env
        .storage()
        .persistent()
        .get(&key)
        .ok_or(AidError::CampaignNotFound)?;
    bump(env, &key);
    Ok(campaign)
}

fn save_campaign(env: &Env, campaign_id: u32, campaign: &CampaignStats) {
    let key = DataKey::Campaign(campaign_id);
    env.storage().persistent().set(&key, campaign);
    bump(env, &key);
}

#[contract]
pub struct Aid;

#[contractimpl]
impl Aid {
    pub fn __constructor(env: Env, admin: Address, verifier: Address, token: Address) {
        let storage = env.storage().instance();
        storage.set(&DataKey::Admin, &admin);
        storage.set(&DataKey::Verifier, &verifier);
        storage.set(&DataKey::Token, &token);
        bump_instance(&env);
    }

    pub fn admin(env: Env) -> Address {
        instance_address(&env, &DataKey::Admin)
    }

    /// Cadastra compromissos de famílias (pode ser em lotes). Fecha quando a campanha abre.
    pub fn enroll(env: Env, campaign_id: u32, commitments: Vec<U256>) -> Result<u32, AidError> {
        require_admin(&env);
        if env.storage().persistent().has(&DataKey::Campaign(campaign_id)) {
            return Err(AidError::EnrollmentFrozen);
        }
        let key = DataKey::Commitments(campaign_id);
        let mut all: Vec<U256> = env.storage().persistent().get(&key).unwrap_or(Vec::new(&env));
        let r = r(&env);
        for c in commitments.iter() {
            if c >= r {
                return Err(AidError::NonCanonicalCommitment);
            }
            all.push_back(c);
        }
        if all.len() > MAX_ENROLLED {
            return Err(AidError::EnrollmentFull);
        }
        env.storage().persistent().set(&key, &all);
        bump(&env, &key);
        let total = all.len();
        Enrolled { campaign_id, total }.publish(&env);
        Ok(total)
    }

    /// Abre a campanha com a raiz da árvore dos compromissos e o valor por família.
    pub fn open_campaign(env: Env, campaign_id: u32, root: U256, amount: i128) -> Result<(), AidError> {
        require_admin(&env);
        if env.storage().persistent().has(&DataKey::Campaign(campaign_id)) {
            return Err(AidError::CampaignExists);
        }
        if root >= r(&env) {
            return Err(AidError::NonCanonicalRoot);
        }
        if amount <= 0 {
            return Err(AidError::InvalidAmount);
        }
        let enrolled = Self::commitments(env.clone(), campaign_id).len();
        let campaign = CampaignStats {
            enrolled,
            claimed: 0,
            paid: 0,
            amount,
            root: root.clone(),
            open: true,
        };
        save_campaign(&env, campaign_id, &campaign);
        Opened { campaign_id, root, amount }.publish(&env);
        Ok(())
    }

    pub fn close_campaign(env: Env, campaign_id: u32) -> Result<(), AidError> {
        require_admin(&env);
        let mut campaign = load_campaign(&env, campaign_id)?;
        if !campaign.open {
            return Err(AidError::CampaignClosed);
        }
        campaign.open = false;
        save_campaign(&env, campaign_id, &campaign);
        Closed { campaign_id }.publish(&env);
        Ok(())
    }

    /// Saque. Qualquer um pode enviar (na demo, o relayer); ninguém assina pela família.
    /// O destinatário está amarrado na prova: trocá-lo invalida a prova.
    pub fn claim(
        env: Env,
        campaign_id: u32,
        recipient: Address,
        nullifier_hash: U256,
        proof: Proof,
    ) -> Result<(), AidError> {
        bump_instance(&env);
        let mut campaign = load_campaign(&env, campaign_id)?;
        if !campaign.open {
            return Err(AidError::CampaignClosed);
        }
        // Fr::from_u256 reduz módulo R e o verifier aceita x e x + R (issue #339): sem isto,
        // n e n + R seriam a mesma prova com duas chaves de gasto diferentes (saque duplo).
        if nullifier_hash >= r(&env) {
            return Err(AidError::NonCanonicalNullifier);
        }
        let spent = DataKey::Spent(campaign_id, nullifier_hash.clone());
        if env.storage().persistent().has(&spent) {
            return Err(AidError::AlreadyClaimed);
        }

        // Mesma ordem dos sinais públicos do circuito: nullifierHash, root, scope, recipientHash.
        // Raiz, escopo e destinatário vêm do contrato, não de quem envia.
        let signals: Vec<Fr> = vec![
            &env,
            Fr::from_u256(nullifier_hash.clone()),
            Fr::from_u256(campaign.root.clone()),
            Fr::from_u256(Self::scope_of(env.clone(), campaign_id)),
            Fr::from_u256(Self::recipient_hash_of(env.clone(), recipient.clone())),
        ];
        let verifier = VerifierClient::new(&env, &instance_address(&env, &DataKey::Verifier));
        if !matches!(verifier.try_verify_proof_embedded(&proof, &signals), Ok(Ok(true))) {
            return Err(AidError::InvalidProof);
        }

        // Efeitos antes da transferência. Se ela falhar (pool sem saldo), a
        // transação inteira reverte e o nullifier continua livre.
        env.storage().persistent().set(&spent, &true);
        bump(&env, &spent);
        campaign.claimed += 1;
        campaign.paid += campaign.amount;
        save_campaign(&env, campaign_id, &campaign);

        token::TokenClient::new(&env, &instance_address(&env, &DataKey::Token)).transfer(
            &env.current_contract_address(),
            &recipient,
            &campaign.amount,
        );
        Claimed { campaign_id, nullifier_hash }.publish(&env);
        Ok(())
    }

    pub fn is_spent(env: Env, campaign_id: u32, nullifier_hash: U256) -> bool {
        env.storage()
            .persistent()
            .has(&DataKey::Spent(campaign_id, nullifier_hash))
    }

    pub fn stats(env: Env, campaign_id: u32) -> Result<CampaignStats, AidError> {
        load_campaign(&env, campaign_id)
    }

    /// Compromissos cadastrados: qualquer um recalcula a raiz e confere com a publicada.
    pub fn commitments(env: Env, campaign_id: u32) -> Vec<U256> {
        env.storage()
            .persistent()
            .get(&DataKey::Commitments(campaign_id))
            .unwrap_or(Vec::new(&env))
    }

    /// Escopo do nullifier: sha256(XDR(endereço deste contrato) || campaign_id u32 BE), truncado.
    pub fn scope_of(env: Env, campaign_id: u32) -> U256 {
        let mut data = env.current_contract_address().to_xdr(&env);
        data.extend_from_array(&campaign_id.to_be_bytes());
        trunc248(&env, &data)
    }

    /// Hash do destinatário amarrado na prova: sha256(XDR(endereço)), truncado.
    pub fn recipient_hash_of(env: Env, recipient: Address) -> U256 {
        trunc248(&env, &recipient.to_xdr(&env))
    }
}

mod test;
pub mod tree;
#[cfg(test)]
mod test_fixtures;
mod tree_test;
#[cfg(test)]
mod tree_vectors;

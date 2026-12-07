#![no_std]
//! Mandacaru: auxílio emergencial com saque anônimo, único por família e auditável.
//!
//! O órgão cadastra os compromissos das famílias (hashes que não revelam quem é
//! quem) e o contrato monta a árvore Merkle deles; ao abrir a campanha, a raiz é
//! a que o contrato calculou. Qualquer pessoa pode doar para a campanha. Cada
//! família saca uma vez por campanha, dentro do prazo, para um endereço novo,
//! mostrando só uma prova de conhecimento zero: "sou uma das famílias
//! cadastradas, este é meu nullifier desta campanha, e o dinheiro vai para este
//! endereço". Ninguém, nem o órgão, liga o saque à família; o nullifier impede
//! que a mesma família saque duas vezes; e a sobra só volta ao órgão depois do prazo.
use soroban_sdk::{
    contract, contractclient, contracterror, contractevent, contractimpl, contracttype,
    crypto::bls12_381::{Bls12381Fr as Fr, Bls12381G1Affine as G1Affine, Bls12381G2Affine as G2Affine},
    token, vec, xdr::ToXdr, Address, Bytes, Env, Vec, U256,
};

pub mod tree;
use tree::{Hasher, Tree, DEPTH};

/// Ordem do campo escalar do BLS12-381, big-endian.
pub const R_BYTES: [u8; 32] = [
    0x73, 0xed, 0xa7, 0x53, 0x29, 0x9d, 0x7d, 0x48, 0x33, 0x39, 0xd8, 0x08, 0x09, 0xa1, 0xd8, 0x05,
    0x53, 0xbd, 0xa4, 0x02, 0xff, 0xfe, 0x5b, 0xfe, 0xff, 0xff, 0xff, 0xff, 0x00, 0x00, 0x00, 0x01,
];

/// Limite de famílias por campanha: a capacidade da árvore do circuito (2^16).
pub const MAX_ENROLLED: u32 = 1 << DEPTH;

/// Compromissos publicados por página de `commitments`.
pub const PAGE_SIZE: u32 = 256;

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
    /// Da v1, quando o órgão passava a raiz; na v2 a raiz é calculada aqui.
    NonCanonicalRoot = 6,
    AlreadyClaimed = 7,
    InvalidProof = 8,
    InvalidAmount = 9,
    NonCanonicalCommitment = 10,
    EnrollmentFull = 11,
    DuplicateCommitment = 12,
    NothingEnrolled = 13,
    InvalidDeadline = 14,
    ClaimWindowOver = 15,
    AllClaimed = 16,
    InsufficientFunds = 17,
    ClaimWindowOpen = 18,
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
    /// Saldo da campanha: doações menos saques e devoluções.
    pub balance: i128,
    /// Último instante (timestamp do ledger, em segundos) em que se pode sacar.
    pub claim_until: u64,
    pub root: U256,
    pub open: bool,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Admin,
    Verifier,
    Token,
    /// Página `p` dos compromissos da campanha.
    Page(u32, u32),
    /// Árvore da campanha (fronteira e número de folhas), enquanto o cadastro está aberto.
    Tree(u32),
    /// Compromisso já cadastrado na campanha.
    Member(u32, U256),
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
    pub claim_until: u64,
}

#[contractevent]
pub struct Funded {
    #[topic]
    pub campaign_id: u32,
    #[topic]
    pub from: Address,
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

#[contractevent]
pub struct Reclaimed {
    #[topic]
    pub campaign_id: u32,
    pub to: Address,
    pub amount: i128,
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

fn set_bumped<V: soroban_sdk::IntoVal<Env, soroban_sdk::Val>>(env: &Env, key: &DataKey, value: &V) {
    env.storage().persistent().set(key, value);
    bump(env, key);
}

fn instance_address(env: &Env, key: &DataKey) -> Address {
    env.storage().instance().get(key).unwrap()
}

fn require_admin(env: &Env) {
    instance_address(env, &DataKey::Admin).require_auth();
    bump_instance(env);
}

fn token_client(env: &Env) -> token::TokenClient<'_> {
    token::TokenClient::new(env, &instance_address(env, &DataKey::Token))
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
    set_bumped(env, &DataKey::Campaign(campaign_id), campaign);
}

fn load_tree(env: &Env, campaign_id: u32) -> Tree {
    env.storage()
        .persistent()
        .get(&DataKey::Tree(campaign_id))
        .unwrap_or_else(|| Tree::empty(env))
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

    /// Cadastra compromissos de famílias (pode ser em lotes) e os põe na árvore.
    /// Fecha quando a campanha abre. Recusa compromisso repetido na campanha.
    pub fn enroll(env: Env, campaign_id: u32, commitments: Vec<U256>) -> Result<u32, AidError> {
        require_admin(&env);
        if env.storage().persistent().has(&DataKey::Campaign(campaign_id)) {
            return Err(AidError::EnrollmentFrozen);
        }
        let mut tree = load_tree(&env, campaign_id);
        if tree.count + commitments.len() > MAX_ENROLLED {
            return Err(AidError::EnrollmentFull);
        }
        let r = r(&env);
        let mut h = Hasher::new(&env);
        let mut page_no = tree.count / PAGE_SIZE;
        let mut page: Vec<U256> = env
            .storage()
            .persistent()
            .get(&DataKey::Page(campaign_id, page_no))
            .unwrap_or(Vec::new(&env));
        for c in commitments.iter() {
            if c >= r {
                return Err(AidError::NonCanonicalCommitment);
            }
            let member = DataKey::Member(campaign_id, c.clone());
            if env.storage().persistent().has(&member) {
                return Err(AidError::DuplicateCommitment);
            }
            set_bumped(&env, &member, &true);
            if tree.count / PAGE_SIZE != page_no {
                set_bumped(&env, &DataKey::Page(campaign_id, page_no), &page);
                page_no += 1;
                page = Vec::new(&env);
            }
            page.push_back(c.clone());
            tree.insert(&mut h, c);
        }
        set_bumped(&env, &DataKey::Page(campaign_id, page_no), &page);
        set_bumped(&env, &DataKey::Tree(campaign_id), &tree);
        let total = tree.count;
        Enrolled { campaign_id, total }.publish(&env);
        Ok(total)
    }

    /// Abre a campanha com o valor por família e o prazo de saque. A raiz é a da
    /// árvore que o próprio contrato montou no cadastro; o retorno é essa raiz.
    pub fn open_campaign(env: Env, campaign_id: u32, amount: i128, claim_until: u64) -> Result<U256, AidError> {
        require_admin(&env);
        if env.storage().persistent().has(&DataKey::Campaign(campaign_id)) {
            return Err(AidError::CampaignExists);
        }
        if amount <= 0 {
            return Err(AidError::InvalidAmount);
        }
        if claim_until <= env.ledger().timestamp() {
            return Err(AidError::InvalidDeadline);
        }
        let tree = load_tree(&env, campaign_id);
        if tree.count == 0 {
            return Err(AidError::NothingEnrolled);
        }
        let root = tree::root(&mut Hasher::new(&env), &tree);
        let campaign = CampaignStats {
            enrolled: tree.count,
            claimed: 0,
            paid: 0,
            amount,
            balance: 0,
            claim_until,
            root: root.clone(),
            open: true,
        };
        save_campaign(&env, campaign_id, &campaign);
        Opened { campaign_id, root: root.clone(), amount, claim_until }.publish(&env);
        Ok(root)
    }

    /// Doação: qualquer pessoa põe BRLt numa campanha aberta, dentro do prazo.
    pub fn fund(env: Env, campaign_id: u32, from: Address, amount: i128) -> Result<(), AidError> {
        from.require_auth();
        bump_instance(&env);
        let mut campaign = load_campaign(&env, campaign_id)?;
        if amount <= 0 {
            return Err(AidError::InvalidAmount);
        }
        if !campaign.open {
            return Err(AidError::CampaignClosed);
        }
        if env.ledger().timestamp() > campaign.claim_until {
            return Err(AidError::ClaimWindowOver);
        }
        token_client(&env).transfer(&from, &env.current_contract_address(), &amount);
        campaign.balance += amount;
        save_campaign(&env, campaign_id, &campaign);
        Funded { campaign_id, from, amount }.publish(&env);
        Ok(())
    }

    /// Para os saques. A sobra continua presa até o prazo (ver `reclaim`).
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

    /// Depois do prazo, o órgão recebe a sobra da campanha (o que ninguém sacou).
    /// Antes do prazo, nem fechando a campanha. Devolve o valor transferido.
    pub fn reclaim(env: Env, campaign_id: u32, to: Address) -> Result<i128, AidError> {
        require_admin(&env);
        let mut campaign = load_campaign(&env, campaign_id)?;
        if env.ledger().timestamp() <= campaign.claim_until {
            return Err(AidError::ClaimWindowOpen);
        }
        let amount = campaign.balance;
        if amount > 0 {
            campaign.balance = 0;
            save_campaign(&env, campaign_id, &campaign);
            token_client(&env).transfer(&env.current_contract_address(), &to, &amount);
            Reclaimed { campaign_id, to, amount }.publish(&env);
        }
        Ok(amount)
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
        if env.ledger().timestamp() > campaign.claim_until {
            return Err(AidError::ClaimWindowOver);
        }
        // Mais saques que famílias só com prova forjada (cerimônia ou verifier
        // comprometidos): o contrato não deixa, qualquer que seja a prova.
        if campaign.claimed >= campaign.enrolled {
            return Err(AidError::AllClaimed);
        }
        if campaign.balance < campaign.amount {
            return Err(AidError::InsufficientFunds);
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

        // Efeitos antes da transferência; se ela falhar, a transação inteira reverte.
        set_bumped(&env, &spent, &true);
        campaign.claimed += 1;
        campaign.paid += campaign.amount;
        campaign.balance -= campaign.amount;
        save_campaign(&env, campaign_id, &campaign);

        token_client(&env).transfer(&env.current_contract_address(), &recipient, &campaign.amount);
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

    /// Página `page` (de `PAGE_SIZE`) dos compromissos cadastrados, na ordem das
    /// folhas: qualquer um recalcula a raiz e confere com a da campanha.
    pub fn commitments(env: Env, campaign_id: u32, page: u32) -> Vec<U256> {
        env.storage()
            .persistent()
            .get(&DataKey::Page(campaign_id, page))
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
#[cfg(test)]
mod test_fixtures;
mod tree_test;
#[cfg(test)]
mod tree_vectors;

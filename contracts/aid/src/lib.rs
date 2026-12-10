#![no_std]
//! Mandacaru: auxílio emergencial com saque anônimo, único por família em cada campanha,
//! para quem cumpre os critérios da campanha, e auditável.
//!
//! O órgão mantém um cadastro único de famílias (como o CadÚnico). Cada família entra
//! como uma folha que esconde quem ela é, o município e a renda por pessoa, e o contrato
//! monta a árvore Merkle das folhas. Cada campanha define quem tem direito (até 8
//! municípios e uma renda máxima por pessoa) e, ao abrir, grava a raiz do cadastro
//! naquele momento e o hash dos critérios, os dois calculados aqui. Qualquer pessoa
//! pode doar para a campanha. Cada família saca uma vez por campanha, dentro do prazo,
//! para um endereço novo, mostrando só uma prova de conhecimento zero: "sou uma das
//! famílias do cadastro, meu município está na lista da campanha e minha renda está no
//! limite, este é meu nullifier desta campanha, e o dinheiro vai para este endereço".
//! A prova não revela a família, o município nem a renda; o nullifier impede que a
//! mesma família saque duas vezes na mesma campanha; e a sobra só volta ao órgão
//! depois do prazo.
use soroban_sdk::{
    contract, contractclient, contracterror, contractevent, contractimpl, contracttype,
    crypto::bls12_381::{Bls12381Fr as Fr, Bls12381G1Affine as G1Affine, Bls12381G2Affine as G2Affine},
    token, vec, xdr::ToXdr, Address, Bytes, Env, Vec, U256,
};

pub mod criteria;
pub mod tree;
pub use criteria::MAX_MUNICIPIOS;
use tree::{Hasher, Tree, DEPTH};

/// Ordem do campo escalar do BLS12-381, big-endian.
pub const R_BYTES: [u8; 32] = [
    0x73, 0xed, 0xa7, 0x53, 0x29, 0x9d, 0x7d, 0x48, 0x33, 0x39, 0xd8, 0x08, 0x09, 0xa1, 0xd8, 0x05,
    0x53, 0xbd, 0xa4, 0x02, 0xff, 0xfe, 0x5b, 0xfe, 0xff, 0xff, 0xff, 0xff, 0x00, 0x00, 0x00, 0x01,
];

/// Limite de famílias no cadastro: a capacidade da árvore do circuito (2^16).
pub const MAX_ENROLLED: u32 = 1 << DEPTH;

/// Folhas publicadas por página de `leaves`.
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
    /// Da v2, quando o cadastro de cada campanha fechava na abertura; na v3 o cadastro
    /// é único e recebe famílias a qualquer momento.
    EnrollmentFrozen = 4,
    NonCanonicalNullifier = 5,
    /// Da v1, quando o órgão passava a raiz; desde a v2 a raiz é calculada aqui.
    NonCanonicalRoot = 6,
    AlreadyClaimed = 7,
    InvalidProof = 8,
    InvalidAmount = 9,
    /// Folha do cadastro fora do campo (maior ou igual a R).
    NonCanonicalCommitment = 10,
    EnrollmentFull = 11,
    /// Folha já cadastrada.
    DuplicateCommitment = 12,
    NothingEnrolled = 13,
    InvalidDeadline = 14,
    ClaimWindowOver = 15,
    /// A campanha já pagou `max_claims` saques.
    AllClaimed = 16,
    InsufficientFunds = 17,
    ClaimWindowOpen = 18,
    /// Campanha sem município ou com mais de `MAX_MUNICIPIOS`.
    InvalidMunicipios = 19,
    /// `max_claims` zero ou maior que o total do cadastro na abertura.
    InvalidMaxClaims = 20,
    /// `enroll` com a lista vazia.
    EmptyEnrollment = 21,
}

/// Prova Groth16 no formato do verifier do Caatinga (pontos não comprimidos).
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Proof {
    pub a: G1Affine,
    pub b: G2Affine,
    pub c: G1Affine,
}

/// Situação pública de uma campanha: qualquer um audita as regras e os totais.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CampaignStats {
    /// Famílias no cadastro quando a campanha abriu (as folhas sob `root`).
    pub enrolled: u32,
    /// Teto de saques da campanha, definido na abertura (no máximo `enrolled`).
    pub max_claims: u32,
    pub claimed: u32,
    pub paid: i128,
    pub amount: i128,
    /// Saldo da campanha: doações menos saques e devoluções.
    pub balance: i128,
    /// Último instante (timestamp do ledger, em segundos) em que se pode sacar.
    pub claim_until: u64,
    /// Raiz do cadastro no momento da abertura, calculada pelo contrato.
    pub root: U256,
    /// Códigos IBGE dos municípios atendidos (1 a 8), na ordem da abertura.
    pub municipios: Vec<u32>,
    /// Renda mensal máxima por pessoa, em centavos.
    pub renda_max: u32,
    /// Hash dos critérios, calculado pelo contrato: o 5º sinal público da prova.
    pub criteria_hash: U256,
    pub open: bool,
}

/// Situação do cadastro único agora.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RegistryStats {
    /// Folhas cadastradas.
    pub enrolled: u32,
    /// Raiz da árvore com todas as folhas cadastradas até agora.
    pub root: U256,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Admin,
    Verifier,
    Token,
    /// Página `p` das folhas do cadastro.
    Page(u32),
    /// Árvore do cadastro (fronteira e número de folhas).
    Tree,
    /// Folha já cadastrada.
    Member(U256),
    Campaign(u32),
    Spent(u32, U256),
}

#[contractevent(data_format = "single-value")]
pub struct Enrolled {
    pub total: u32,
}

#[contractevent]
pub struct Opened {
    #[topic]
    pub campaign_id: u32,
    pub root: U256,
    pub enrolled: u32,
    pub max_claims: u32,
    pub amount: i128,
    pub claim_until: u64,
    pub municipios: Vec<u32>,
    pub renda_max: u32,
    pub criteria_hash: U256,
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

fn load_tree(env: &Env) -> Tree {
    env.storage()
        .persistent()
        .get(&DataKey::Tree)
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

    /// Cadastro único: acrescenta folhas de famílias (em lotes, a qualquer momento) à
    /// árvore. Recusa lista vazia, folha fora do campo e folha já cadastrada; um lote
    /// recusado não grava nada. As campanhas já abertas não mudam. Devolve o total.
    pub fn enroll(env: Env, leaves: Vec<U256>) -> Result<u32, AidError> {
        require_admin(&env);
        if leaves.is_empty() {
            return Err(AidError::EmptyEnrollment);
        }
        let mut tree = load_tree(&env);
        if tree.count + leaves.len() > MAX_ENROLLED {
            return Err(AidError::EnrollmentFull);
        }
        let r = r(&env);
        let mut h = Hasher::new(&env);
        let mut page_no = tree.count / PAGE_SIZE;
        let mut page: Vec<U256> = env
            .storage()
            .persistent()
            .get(&DataKey::Page(page_no))
            .unwrap_or(Vec::new(&env));
        for leaf in leaves.iter() {
            if leaf >= r {
                return Err(AidError::NonCanonicalCommitment);
            }
            let member = DataKey::Member(leaf.clone());
            if env.storage().persistent().has(&member) {
                return Err(AidError::DuplicateCommitment);
            }
            set_bumped(&env, &member, &true);
            if tree.count / PAGE_SIZE != page_no {
                set_bumped(&env, &DataKey::Page(page_no), &page);
                page_no += 1;
                page = Vec::new(&env);
            }
            page.push_back(leaf.clone());
            tree.insert(&mut h, leaf);
        }
        set_bumped(&env, &DataKey::Page(page_no), &page);
        set_bumped(&env, &DataKey::Tree, &tree);
        let total = tree.count;
        Enrolled { total }.publish(&env);
        Ok(total)
    }

    /// Abre a campanha: valor por família, prazo de saque, teto de saques e critérios
    /// (1 a 8 códigos IBGE de município e a renda mensal máxima por pessoa, em centavos).
    /// Grava a raiz e o total do cadastro neste momento (famílias cadastradas depois não
    /// entram nesta campanha) e o hash dos critérios, os dois calculados aqui com o
    /// Poseidon. Devolve a situação da campanha recém-aberta.
    pub fn open_campaign(
        env: Env,
        campaign_id: u32,
        amount: i128,
        claim_until: u64,
        max_claims: u32,
        municipios: Vec<u32>,
        renda_max: u32,
    ) -> Result<CampaignStats, AidError> {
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
        if municipios.is_empty() || municipios.len() > MAX_MUNICIPIOS {
            return Err(AidError::InvalidMunicipios);
        }
        let tree = load_tree(&env);
        if tree.count == 0 {
            return Err(AidError::NothingEnrolled);
        }
        if max_claims == 0 || max_claims > tree.count {
            return Err(AidError::InvalidMaxClaims);
        }
        // O cadastro serve a várias campanhas: cada abertura renova o prazo da árvore.
        bump(&env, &DataKey::Tree);
        let mut h = Hasher::new(&env);
        let root = tree::root(&mut h, &tree);
        let criteria_hash = criteria::criteria_hash(&env, &mut h, &municipios, renda_max);
        let campaign = CampaignStats {
            enrolled: tree.count,
            max_claims,
            claimed: 0,
            paid: 0,
            amount,
            balance: 0,
            claim_until,
            root: root.clone(),
            municipios: municipios.clone(),
            renda_max,
            criteria_hash: criteria_hash.clone(),
            open: true,
        };
        save_campaign(&env, campaign_id, &campaign);
        Opened {
            campaign_id,
            root,
            enrolled: tree.count,
            max_claims,
            amount,
            claim_until,
            municipios,
            renda_max,
            criteria_hash,
        }
        .publish(&env);
        Ok(campaign)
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
        token_client(&env).transfer(&from, env.current_contract_address(), &amount);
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
        // O teto vale qualquer que seja a prova: com cerimônia ou verifier comprometidos,
        // o estrago fica limitado a `max_claims` saques.
        if campaign.claimed >= campaign.max_claims {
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

        // Mesma ordem dos sinais públicos do circuito v3: nullifierHash, root, scope,
        // recipientHash, criteriaHash. Raiz, escopo, destinatário e critérios vêm do
        // contrato, não de quem envia.
        let signals: Vec<Fr> = vec![
            &env,
            Fr::from_u256(nullifier_hash.clone()),
            Fr::from_u256(campaign.root.clone()),
            Fr::from_u256(Self::scope_of(env.clone(), campaign_id)),
            Fr::from_u256(Self::recipient_hash_of(env.clone(), recipient.clone())),
            Fr::from_u256(campaign.criteria_hash.clone()),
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

    /// Total e raiz atual do cadastro único.
    pub fn registry_stats(env: Env) -> RegistryStats {
        let tree = load_tree(&env);
        let root = tree::root(&mut Hasher::new(&env), &tree);
        RegistryStats { enrolled: tree.count, root }
    }

    /// Página `page` (de `PAGE_SIZE`) das folhas do cadastro, na ordem da árvore:
    /// qualquer um recalcula a raiz do cadastro e a de cada campanha (as `enrolled`
    /// primeiras folhas).
    pub fn leaves(env: Env, page: u32) -> Vec<U256> {
        env.storage()
            .persistent()
            .get(&DataKey::Page(page))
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
// Da fixture da v2 os testes usam só o escopo e o hash do destinatário (mesmas fórmulas
// na v3); a prova real e a lista da v2 ficam sem uso até chegar a fixture da v3.
#[cfg(test)]
#[allow(dead_code)]
mod test_fixtures;
mod tree_test;
#[cfg(test)]
mod tree_vectors;

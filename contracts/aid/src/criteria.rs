//! Critérios de uma campanha: os municípios atendidos (de 1 a 8 códigos IBGE, de 7
//! dígitos) e a renda mensal máxima por pessoa, em centavos. A prova recebe só o hash deles,
//! o 5º sinal público, calculado aqui com o mesmo Poseidon da árvore e do circuito:
//!
//! - a lista é completada até 8 municípios repetindo o último;
//! - hm é a raiz da árvore de 8 folhas sobre a lista, na ordem dada
//!   (nó = P2(esquerda, direita), 7 hashes);
//! - criteriaHash = P2(hm, rendaMax).
use crate::tree::Hasher;
use soroban_sdk::{Env, Vec, U256};

/// Máximo de municípios por campanha: as folhas da árvore dos critérios no circuito.
pub const MAX_MUNICIPIOS: u32 = 8;

/// Menor e maior código IBGE de município (7 dígitos).
pub const MIN_MUNICIPIO: u32 = 1_000_000;
pub const MAX_MUNICIPIO: u32 = 9_999_999;

/// A lista tem de 1 a `MAX_MUNICIPIOS` municípios, todos com código de 7 dígitos.
pub fn valid_municipios(municipios: &Vec<u32>) -> bool {
    !municipios.is_empty()
        && municipios.len() <= MAX_MUNICIPIOS
        && municipios.iter().all(|m| (MIN_MUNICIPIO..=MAX_MUNICIPIO).contains(&m))
}

/// Hash dos critérios. Quem chama garante de 1 a `MAX_MUNICIPIOS` municípios.
pub fn criteria_hash(env: &Env, h: &mut Hasher, municipios: &Vec<u32>, renda_max: u32) -> U256 {
    let last = municipios.get_unchecked(municipios.len() - 1);
    let mut level: Vec<U256> = Vec::new(env);
    for i in 0..MAX_MUNICIPIOS {
        level.push_back(U256::from_u32(env, municipios.get(i).unwrap_or(last)));
    }
    // 8 nós, depois 4, 2 e 1: a raiz hm.
    while level.len() > 1 {
        let mut up = Vec::new(env);
        let mut i = 0;
        while i < level.len() {
            up.push_back(h.hash(level.get_unchecked(i), level.get_unchecked(i + 1)));
            i += 2;
        }
        level = up;
    }
    h.hash(level.get_unchecked(0), U256::from_u32(env, renda_max))
}

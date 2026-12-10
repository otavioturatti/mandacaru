#![cfg(test)]
extern crate std;

use crate::tree::{root, Hasher, Tree, DEPTH};
use crate::tree_vectors::{LEAVES, ROOTS};
use soroban_sdk::{Bytes, Env, U256};

fn u256(env: &Env, b: &[u8; 32]) -> U256 {
    U256::from_be_bytes(env, &Bytes::from_array(env, b))
}

#[test]
fn zeros_are_the_poseidon_hashes_of_empty_subtrees() {
    let env = Env::default();
    let mut h = Hasher::new(&env);
    assert_eq!(h.zero(0), U256::from_u32(&env, 0));
    for i in 0..DEPTH {
        let below = h.zero(i);
        assert_eq!(h.zero(i + 1), h.hash(below.clone(), below), "zero({})", i + 1);
    }
}

#[test]
fn incremental_root_matches_the_tree_the_family_builds() {
    let env = Env::default();
    env.cost_estimate().budget().reset_unlimited();
    let mut h = Hasher::new(&env);
    for (n, expected) in ROOTS.iter() {
        let mut tree = Tree::empty(&env);
        for leaf in LEAVES.iter().take(*n as usize) {
            tree.insert(&mut h, u256(&env, leaf));
        }
        assert_eq!(tree.count, *n);
        assert_eq!(root(&mut h, &tree), u256(&env, expected), "raiz de {n} folhas");
    }
}

#[test]
fn empty_tree_root_is_the_top_zero() {
    let env = Env::default();
    let mut h = Hasher::new(&env);
    let top = h.zero(DEPTH);
    assert_eq!(root(&mut h, &Tree::empty(&env)), top);
}

#[test]
fn inserting_costs_about_one_hash_per_leaf() {
    // Fronteira: a folha só sobe enquanto fecha pares. 64 folhas custam 63 hashes
    // no total, e a raiz mais 16 no máximo.
    let env = Env::default();
    let mut h = Hasher::new(&env);
    let mut tree = Tree::empty(&env);
    for leaf in LEAVES.iter().take(64) {
        tree.insert(&mut h, u256(&env, leaf));
    }
    assert_eq!(h.calls, 63);
    root(&mut h, &tree);
    assert!(h.calls <= 63 + DEPTH, "{} hashes", h.calls);
}

/// Árvore em que todo nó tem filhos diferentes: a(0) = 1, b(0) = 2,
/// a(i + 1) = H(a(i), b(i)) e b(i + 1) = H(b(i), a(i)). O nó de índice m no nível i
/// vale a(i) se m tem uma quantidade par de bits 1, e b(i) se ímpar (a sequência de
/// Thue-Morse). Trocar esquerda e direita em qualquer nível muda a raiz, e a árvore
/// cheia custa só 32 hashes para descrever.
struct Alternating {
    a: std::vec::Vec<U256>,
    b: std::vec::Vec<U256>,
}

impl Alternating {
    fn new(env: &Env, h: &mut Hasher) -> Self {
        let mut a = std::vec![U256::from_u32(env, 1)];
        let mut b = std::vec![U256::from_u32(env, 2)];
        for i in 0..DEPTH as usize {
            let (x, y) = (a[i].clone(), b[i].clone());
            a.push(h.hash(x.clone(), y.clone()));
            b.push(h.hash(y, x));
        }
        Alternating { a, b }
    }

    fn node(&self, level: u32, index: u32) -> U256 {
        if index.count_ones().is_multiple_of(2) {
            self.a[level as usize].clone()
        } else {
            self.b[level as usize].clone()
        }
    }

    /// Raiz das `count` primeiras folhas pela definição da árvore: subárvore cheia vale
    /// node(), vazia vale zero(nível), e as parciais (uma por nível) são H(esquerda, direita).
    fn root_of_first(&self, h: &mut Hasher, count: u32) -> U256 {
        self.sub(h, DEPTH, 0, count)
    }

    fn sub(&self, h: &mut Hasher, level: u32, index: u32, count: u32) -> U256 {
        let size = 1u32 << level;
        let start = index * size;
        if start + size <= count {
            self.node(level, index)
        } else if start >= count {
            h.zero(level)
        } else {
            let left = self.sub(h, level - 1, 2 * index, count);
            let right = self.sub(h, level - 1, 2 * index + 1, count);
            h.hash(left, right)
        }
    }

    /// Estado do contrato com as `count` primeiras folhas: em cada nível com o bit ligado
    /// em `count`, a fronteira guarda o último nó cheio à esquerda.
    fn tree_with(&self, env: &Env, count: u32) -> Tree {
        let mut tree = Tree::empty(env);
        for i in 0..DEPTH {
            if (count >> i) & 1 == 1 {
                tree.frontier.set(i, self.node(i, (count >> i) - 1));
            }
        }
        tree.count = count;
        tree
    }
}

#[test]
fn roots_match_the_tree_definition_up_to_the_full_tree() {
    // Em cada tamanho, as últimas folhas (até 3) entram pelo insert do contrato, passando
    // pelos "vai um" da fronteira, e a raiz é comparada com a definição direta da árvore.
    // Vai até a árvore cheia, com folhas diferentes em todos os níveis.
    let env = Env::default();
    env.cost_estimate().budget().reset_unlimited();
    let mut h = Hasher::new(&env);
    let alt = Alternating::new(&env, &mut h);
    let full = 1u32 << DEPTH;
    for count in [0, 1, 2, 3, 7, 8, 255, 256, 257, 300, 4_097, 32_767, 32_768, 32_769, 65_534, 65_535, full] {
        let start = count.saturating_sub(3);
        let mut tree = alt.tree_with(&env, start);
        for i in start..count {
            tree.insert(&mut h, alt.node(0, i));
        }
        assert_eq!(tree.count, count);
        let expected = alt.root_of_first(&mut h, count);
        assert_eq!(root(&mut h, &tree), expected, "raiz de {count} folhas");
    }
    assert_eq!(alt.root_of_first(&mut h, full), alt.a[DEPTH as usize]);
}

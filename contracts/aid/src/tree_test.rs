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
    for leaf in LEAVES.iter() {
        tree.insert(&mut h, u256(&env, leaf));
    }
    assert_eq!(h.calls, 63);
    root(&mut h, &tree);
    assert!(h.calls <= 63 + DEPTH, "{} hashes", h.calls);
}

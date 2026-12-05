//! Imprime em JSON vetores Poseidon255 calculados pela implementação oficial
//! `soroban-poseidon` (a mesma usada por contratos Soroban), para o campo
//! escalar do BLS12-381. Os valores saem em decimal.
use soroban_poseidon::poseidon_hash;
use soroban_sdk::{crypto::bls12_381::Fr, Bytes, Env, Vec, U256};

fn u256_from_dec(env: &Env, dec: &str) -> U256 {
    // decimal -> big-endian 32 bytes, sem dependências extras
    let mut bytes = [0u8; 32];
    for ch in dec.bytes() {
        let digit = (ch - b'0') as u32;
        let mut carry = digit;
        for b in bytes.iter_mut().rev() {
            let v = (*b as u32) * 10 + carry;
            *b = (v & 0xff) as u8;
            carry = v >> 8;
        }
        assert!(carry == 0, "valor maior que 256 bits");
    }
    U256::from_be_bytes(env, &Bytes::from_array(env, &bytes))
}

fn u256_to_dec(v: &U256) -> String {
    let b = v.to_be_bytes();
    let mut bytes = [0u8; 32];
    b.copy_into_slice(&mut bytes);
    let mut digits: std::vec::Vec<u8> = vec![0];
    for byte in bytes {
        let mut carry = byte as u32;
        for d in digits.iter_mut() {
            let v = (*d as u32) * 256 + carry;
            *d = (v % 10) as u8;
            carry = v / 10;
        }
        while carry > 0 {
            digits.push((carry % 10) as u8);
            carry /= 10;
        }
    }
    digits.iter().rev().map(|d| (b'0' + d) as char).collect()
}

fn h1(env: &Env, a: &str) -> String {
    let mut v = Vec::new(env);
    v.push_back(u256_from_dec(env, a));
    u256_to_dec(&poseidon_hash::<2, Fr>(env, &v))
}

fn h2(env: &Env, a: &str, b: &str) -> String {
    let mut v = Vec::new(env);
    v.push_back(u256_from_dec(env, a));
    v.push_back(u256_from_dec(env, b));
    u256_to_dec(&poseidon_hash::<3, Fr>(env, &v))
}

fn main() {
    let env = Env::default();
    env.cost_estimate().budget().reset_unlimited();
    let big = "51576823595707970152643159819788304363803754756066229172775779360774743019614";
    let cases_h1 = [("1", h1(&env, "1")), ("0", h1(&env, "0")), (big, h1(&env, big))];
    let cases_h2 = [
        (("1", "2"), h2(&env, "1", "2")),
        (("0", "0"), h2(&env, "0", "0")),
        ((big, big), h2(&env, big, big)),
    ];
    println!("{{");
    println!("  \"source\": \"soroban-poseidon 27.0.0 (poseidon_hash::<T, Fr>), soroban-sdk 27.0.6\",");
    println!("  \"h1\": [");
    for (i, (a, out)) in cases_h1.iter().enumerate() {
        let sep = if i + 1 < cases_h1.len() { "," } else { "" };
        println!("    {{ \"in\": [\"{a}\"], \"out\": \"{out}\" }}{sep}");
    }
    println!("  ],");
    println!("  \"h2\": [");
    for (i, ((a, b), out)) in cases_h2.iter().enumerate() {
        let sep = if i + 1 < cases_h2.len() { "," } else { "" };
        println!("    {{ \"in\": [\"{a}\", \"{b}\"], \"out\": \"{out}\" }}{sep}");
    }
    println!("  ]");
    println!("}}");
}

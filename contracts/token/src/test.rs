#![cfg(test)]
extern crate std;

use crate::{Token, TokenClient};
use soroban_sdk::{
    testutils::{Address as _, MockAuth, MockAuthInvoke},
    Address, Env, IntoVal, String,
};

fn setup(env: &Env) -> (Address, TokenClient<'_>) {
    let admin = Address::generate(env);
    let id = env.register(Token, (admin.clone(),));
    (admin, TokenClient::new(env, &id))
}

#[test]
fn metadata_is_brlt() {
    let env = Env::default();
    let (_, token) = setup(&env);
    assert_eq!(token.symbol(), String::from_str(&env, "BRLt"));
    assert_eq!(token.name(), String::from_str(&env, "Real de Teste"));
    assert_eq!(token.decimals(), 7);
}

#[test]
fn mint_and_transfer_to_unseen_address() {
    let env = Env::default();
    env.mock_all_auths();
    let (_, token) = setup(&env);
    let pool = Address::generate(&env);
    // Endereço gerado agora: nunca apareceu no ledger e não tem trustline.
    let fresh = Address::generate(&env);
    token.mint(&pool, &1_000);
    token.transfer(&pool, &fresh, &400);
    assert_eq!(token.balance(&pool), 600);
    assert_eq!(token.balance(&fresh), 400);
}

#[test]
fn transfer_requires_from_auth() {
    let env = Env::default();
    let (admin, token) = setup(&env);
    let from = Address::generate(&env);
    let to = Address::generate(&env);
    env.mock_auths(&[MockAuth {
        address: &admin,
        invoke: &MockAuthInvoke {
            contract: &token.address,
            fn_name: "mint",
            args: (&from, 100_i128).into_val(&env),
            sub_invokes: &[],
        },
    }]);
    token.mint(&from, &100);

    // Assinado por quem recebe, não por quem paga: recusado.
    env.mock_auths(&[MockAuth {
        address: &to,
        invoke: &MockAuthInvoke {
            contract: &token.address,
            fn_name: "transfer",
            args: (&from, &to, 10_i128).into_val(&env),
            sub_invokes: &[],
        },
    }]);
    assert!(token.try_transfer(&from, &to, &10).is_err());

    env.mock_auths(&[MockAuth {
        address: &from,
        invoke: &MockAuthInvoke {
            contract: &token.address,
            fn_name: "transfer",
            args: (&from, &to, 10_i128).into_val(&env),
            sub_invokes: &[],
        },
    }]);
    token.transfer(&from, &to, &10);
    assert_eq!(token.balance(&to), 10);
}

#[test]
fn only_admin_can_mint() {
    let env = Env::default();
    let (admin, token) = setup(&env);
    let other = Address::generate(&env);
    let to = Address::generate(&env);
    let mint = MockAuthInvoke {
        contract: &token.address,
        fn_name: "mint",
        args: (&to, 100_i128).into_val(&env),
        sub_invokes: &[],
    };
    env.mock_auths(&[MockAuth { address: &other, invoke: &mint }]);
    assert!(token.try_mint(&to, &100).is_err());
    env.mock_auths(&[MockAuth { address: &admin, invoke: &mint }]);
    token.mint(&to, &100);
    assert_eq!(token.balance(&to), 100);
}

#[test]
fn transfer_beyond_balance_fails() {
    let env = Env::default();
    env.mock_all_auths();
    let (_, token) = setup(&env);
    let from = Address::generate(&env);
    let to = Address::generate(&env);
    token.mint(&from, &5);
    assert!(token.try_transfer(&from, &to, &6).is_err());
    assert_eq!(token.balance(&from), 5);
}

#[test]
fn negative_amounts_are_refused() {
    let env = Env::default();
    env.mock_all_auths();
    let (_, token) = setup(&env);
    let a = Address::generate(&env);
    let b = Address::generate(&env);
    assert!(token.try_mint(&a, &-1).is_err());
    token.mint(&a, &10);
    assert!(token.try_transfer(&a, &b, &-1).is_err());
}

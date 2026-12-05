#!/usr/bin/env bash
# Ataques pela CLI do Caatinga. Cada ataque é um `ctg invoke aid.claim` que tem
# de falhar com o erro esperado do contrato, entre dois `ctg read --expect` que
# provam que nada mudou: número de saques da campanha, nullifier e saldo de quem
# receberia.
#
#   npm run attack:cli -- <pacote de um saque já feito> [pacote de uma família que ainda não sacou]
#
# Com um pacote já sacado: replay (#7) e nullifier + R (#5).
# Com um pacote ainda não sacado: relayer troca o destinatário pelo próprio endereço (#8).
#
# A issue #356 do Caatinga trata inteiros grandes como apelidos de identidade,
# por isso todas as chamadas usam --no-resolve-aliases.
set -uo pipefail

SPENT=${1:?uso: npm run attack:cli -- <pacote já sacado> [pacote ainda não sacado]}
FRESH=${2:-}
SOURCE=${MANDACARU_RELAYER:-relayer}
NET=(--network testnet --source "$SOURCE" --no-resolve-aliases)
R=52435875175126190479447740508185965837690552500527637822603658699938581184513
FAIL=0

read_out() { npx ctg read "$@" 2>&1 | grep '^ℹ [{"0-9tf]' | tail -1 | sed 's/^ℹ //'; }
claimed_of() { read_out aid.stats "${NET[@]}" -- --campaign_id "$1" | grep -o '"claimed":[0-9]*' | cut -d: -f2; }
balance_of() { read_out token.balance "${NET[@]}" -- --id "$1"; }
spent_of() { read_out aid.is_spent "${NET[@]}" -- --campaign_id "$1" --nullifier_hash "$2"; }

# Confere com ctg read --expect que o estado é exatamente o anotado.
check() { # momento campanha saques endereço saldo nullifier gasto
  local when=$1 campaign=$2 claimed=$3 addr=$4 bal=$5 nullifier=$6 spent=$7
  if npx ctg read aid.stats "${NET[@]}" --expect "{\"matcher\":\"contains\",\"value\":\"\\\"claimed\\\":$claimed,\"}" -- --campaign_id "$campaign" >/dev/null 2>&1 &&
    npx ctg read aid.is_spent "${NET[@]}" --expect "$spent" -- --campaign_id "$campaign" --nullifier_hash "$nullifier" >/dev/null 2>&1 &&
    npx ctg read token.balance "${NET[@]}" --expect "$bal" -- --id "$addr" >/dev/null 2>&1; then
    echo "  ✓ ctg read --expect ($when): campanha com $claimed saques, nullifier gasto=$spent, ${addr:0:8}... com $bal"
  else
    echo "  ✗ estado diferente do esperado ($when)"
    FAIL=1
  fi
}

attack() { # rótulo código nome campanha destinatário nullifier prova nullifier_original
  local label=$1 code=$2 name=$3 campaign=$4 recipient=$5 nullifier=$6 proof=$7 watch=$8
  echo
  echo "▶ $label"
  local claimed bal spent out rc
  claimed=$(claimed_of "$campaign")
  bal=$(balance_of "$recipient")
  spent=$(spent_of "$campaign" "$watch")
  check antes "$campaign" "$claimed" "$recipient" "$bal" "$watch" "$spent"
  out=$(npx ctg invoke aid.claim "${NET[@]}" -- --campaign_id "$campaign" --recipient "$recipient" \
    --nullifier_hash "$nullifier" --proof "$proof" 2>&1)
  rc=$?
  if [ $rc -ne 0 ] && grep -q "Error(Contract, #$code)" <<<"$out"; then
    echo "  ✓ ctg invoke recusado pelo contrato: Error(Contract, #$code) $name (exit $rc)"
  else
    echo "  ✗ esperado Error(Contract, #$code) $name; saída:"
    tail -6 <<<"$out"
    FAIL=1
  fi
  check depois "$campaign" "$claimed" "$recipient" "$bal" "$watch" "$spent"
}

campaign=$(jq -r .campaign_id "$SPENT")
recipient=$(jq -r .recipient "$SPENT")
nullifier=$(jq -r .nullifier_hash "$SPENT")
proof=$(jq -c .proof "$SPENT")

attack "Replay: o mesmo saque enviado de novo" 7 AlreadyClaimed \
  "$campaign" "$recipient" "$nullifier" "$proof" "$nullifier"

aliased=$(python3 -c "print($nullifier + $R)")
attack "Nullifier + R: o mesmo número módulo R (issue #339 do Caatinga)" 5 NonCanonicalNullifier \
  "$campaign" "$recipient" "$aliased" "$proof" "$nullifier"

if [ -n "$FRESH" ]; then
  thief=$(stellar keys address "$SOURCE")
  attack "Relayer desonesto: prova intacta, destinatário trocado pelo endereço do relayer" 8 InvalidProof \
    "$(jq -r .campaign_id "$FRESH")" "$thief" "$(jq -r .nullifier_hash "$FRESH")" "$(jq -c .proof "$FRESH")" \
    "$(jq -r .nullifier_hash "$FRESH")"
fi

echo
if [ $FAIL -eq 0 ]; then echo "✓ Todos os ataques foram recusados e o estado não mudou."; else echo "✗ Algum ataque não se comportou como esperado."; fi
exit $FAIL

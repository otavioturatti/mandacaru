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

# Confere com ctg read --expect que o estado é exatamente o anotado. Um valor
# vazio passaria sem conferir nada (no ctg, --expect "" é ignorado), então
# leitura vazia ou fora do formato conta como falha.
check() { # momento campanha saques endereço saldo nullifier gasto
  local when=$1 campaign=$2 claimed=$3 addr=$4 bal=$5 nullifier=$6 spent=$7
  if ! [[ $claimed =~ ^[0-9]+$ && $bal =~ ^\"[0-9]+\"$ && $spent =~ ^(true|false)$ ]]; then
    echo "  ✗ leitura vazia ou inesperada ($when): saques='$claimed' saldo='$bal' gasto='$spent'"
    FAIL=1
    return
  fi
  if npx ctg read aid.stats "${NET[@]}" --expect "{\"matcher\":\"contains\",\"value\":\"\\\"claimed\\\":$claimed,\"}" -- --campaign_id "$campaign" >/dev/null 2>&1 &&
    npx ctg read aid.is_spent "${NET[@]}" --expect "$spent" -- --campaign_id "$campaign" --nullifier_hash "$nullifier" >/dev/null 2>&1 &&
    npx ctg read token.balance "${NET[@]}" --expect "$bal" -- --id "$addr" >/dev/null 2>&1; then
    echo "  ✓ ctg read --expect ($when): campanha com $claimed saques, nullifier gasto=$spent, ${addr:0:8}... com $bal"
  else
    echo "  ✗ estado diferente do esperado ($when)"
    FAIL=1
  fi
}

# Exige o estado do nullifier antes de atacar (gasto no replay, livre no relayer desonesto).
require_spent() { # campanha nullifier esperado rótulo
  local got
  got=$(spent_of "$1" "$2")
  if [ "$got" != "$3" ]; then
    echo "✗ $4: o nullifier deveria estar gasto=$3, a leitura deu '$got'"
    exit 1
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
# O pacote vem de fora (no modelo, a família entrega ao relayer): só números entram nas contas.
[[ $campaign =~ ^[0-9]+$ && $nullifier =~ ^[0-9]+$ ]] || { echo "✗ pacote $SPENT com campanha ou nullifier inválido"; exit 1; }
require_spent "$campaign" "$nullifier" true "pacote já sacado ($SPENT)"

attack "Replay: o mesmo saque enviado de novo" 7 AlreadyClaimed \
  "$campaign" "$recipient" "$nullifier" "$proof" "$nullifier"

aliased=$(python3 -c 'import sys; print(int(sys.argv[1]) + int(sys.argv[2]))' "$nullifier" "$R")
attack "Nullifier + R: o mesmo número módulo R (issue #339 do Caatinga)" 5 NonCanonicalNullifier \
  "$campaign" "$recipient" "$aliased" "$proof" "$nullifier"

if [ -n "$FRESH" ]; then
  fcampaign=$(jq -r .campaign_id "$FRESH")
  frecipient=$(jq -r .recipient "$FRESH")
  fnullifier=$(jq -r .nullifier_hash "$FRESH")
  fproof=$(jq -c .proof "$FRESH")
  [[ $fcampaign =~ ^[0-9]+$ && $fnullifier =~ ^[0-9]+$ ]] || { echo "✗ pacote $FRESH com campanha ou nullifier inválido"; exit 1; }
  require_spent "$fcampaign" "$fnullifier" false "pacote ainda não sacado ($FRESH)"
  # Controle: com o destinatário original, a mesma prova seria aceita (ctg read só simula).
  echo
  if npx ctg read aid.claim "${NET[@]}" -- --campaign_id "$fcampaign" --recipient "$frecipient" \
    --nullifier_hash "$fnullifier" --proof "$fproof" >/dev/null 2>&1; then
    echo "controle: ctg read aid.claim com o destinatário original seria aceito"
  else
    echo "✗ controle: o pacote $FRESH não seria aceito nem com o destinatário original"
    exit 1
  fi
  thief=$(stellar keys address "$SOURCE")
  attack "Relayer desonesto: prova intacta, destinatário trocado pelo endereço do relayer" 8 InvalidProof \
    "$fcampaign" "$thief" "$fnullifier" "$fproof" "$fnullifier"
fi

echo
if [ $FAIL -eq 0 ]; then echo "✓ Todos os ataques foram recusados e o estado não mudou."; else echo "✗ Algum ataque não se comportou como esperado."; fi
exit $FAIL

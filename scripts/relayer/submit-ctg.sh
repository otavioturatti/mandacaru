#!/usr/bin/env bash
# Relayer pela CLI do Caatinga: o mesmo saque do `npm run relayer:submit`,
# enviado só com `ctg invoke aid.claim`, entre leituras `ctg read --expect` que provam
# o efeito: a campanha ganha um saque, o nullifier passa a gasto e a carteira
# nova recebe exatamente o valor da campanha. A família não assina nada.
#
#   npm run relayer:submit:ctg -- <pacote da família>
#
# A issue #356 do Caatinga trata inteiros grandes como apelidos de identidade,
# por isso todas as chamadas usam --no-resolve-aliases. O `ctg invoke` imprime
# só o valor de retorno (o claim não retorna nada), então o hash da transação
# vem do Horizon: a transação mais recente do relayer, que tem de ser de agora.
set -uo pipefail

PKG=${1:?uso: npm run relayer:submit:ctg -- <pacote.json>}
SOURCE=${MANDACARU_RELAYER:-relayer}
NET=(--network testnet --source "$SOURCE" --no-resolve-aliases)
HORIZON=https://horizon-testnet.stellar.org

read_out() { npx ctg read "$@" 2>&1 | grep '^ℹ [{"0-9tf]' | tail -1 | sed 's/^ℹ //'; }

expect_read() { # descrição esperado contrato.método args...
  local what=$1 want=$2 target=$3
  shift 3
  if npx ctg read "$target" "${NET[@]}" --expect "$want" -- "$@" >/dev/null 2>&1; then
    echo "  ✓ ctg read $target --expect $want: $what"
  else
    echo "  ✗ $what: esperado $want, leitura $(read_out "$target" "${NET[@]}" -- "$@")"
    exit 1
  fi
}

campaign=$(jq -r .campaign_id "$PKG")
recipient=$(jq -r .recipient "$PKG")
nullifier=$(jq -r .nullifier_hash "$PKG")
proof=$(jq -c .proof "$PKG")
# O pacote vem de fora (no modelo, a família entrega ao relayer): só números e um endereço G ou C
# (uma carteira de contrato também recebe, como no relayer em TypeScript).
if ! [[ $campaign =~ ^[0-9]+$ && $nullifier =~ ^[0-9]+$ && $recipient =~ ^[GC][A-Z2-7]{55}$ ]]; then
  echo "✗ pacote com campanha, nullifier ou destinatário inválido"
  exit 1
fi

stats=$(read_out aid.stats "${NET[@]}" -- --campaign_id "$campaign")
claimed=$(grep -o '"claimed":[0-9]*' <<<"$stats" | cut -d: -f2)
amount=$(grep -o '"amount":"[0-9]*"' <<<"$stats" | cut -d'"' -f4)
balance=$(read_out token.balance "${NET[@]}" -- --id "$recipient" | tr -d '"')
if ! [[ $claimed =~ ^[0-9]+$ && $amount =~ ^[0-9]+$ && $balance =~ ^[0-9]+$ ]]; then
  echo "✗ leitura vazia ou inesperada: stats='$stats' saldo='$balance'"
  exit 1
fi
relayer=$(stellar keys address "$SOURCE")

echo "Antes"
expect_read "campanha $campaign com $claimed saques" "{\"matcher\":\"contains\",\"value\":\"\\\"claimed\\\":$claimed,\"}" \
  aid.stats --campaign_id "$campaign"
expect_read "nullifier livre" false aid.is_spent --campaign_id "$campaign" --nullifier_hash "$nullifier"
expect_read "carteira ${recipient:0:8}... com saldo $balance" "\"$balance\"" token.balance --id "$recipient"

echo
echo "ctg invoke aid.claim, enviado e pago pelo relayer ${relayer:0:8}..."
started=$(date -u +%s)
if ! out=$(npx ctg invoke aid.claim "${NET[@]}" -- --campaign_id "$campaign" --recipient "$recipient" \
  --nullifier_hash "$nullifier" --proof "$proof" 2>&1); then
  echo "  ✗ ctg invoke falhou:"
  tail -6 <<<"$out"
  exit 1
fi
grep -q "Invoke complete" <<<"$out" && echo "  ✓ Invoke complete"

last=$(curl -fsS "$HORIZON/accounts/$relayer/transactions?order=desc&limit=1")
hash=$(jq -r '._embedded.records[0].hash' <<<"$last")
when=$(jq -r '._embedded.records[0].created_at' <<<"$last")
ok=$(jq -r '._embedded.records[0].successful' <<<"$last")
age=$(( $(date -u +%s) - $(date -u -d "$when" +%s) ))
if [[ $ok == true && $age -le $(( $(date -u +%s) - started + 30 )) ]]; then
  echo "  ✓ transação $hash ($when, bem-sucedida)"
  echo "    https://stellar.expert/explorer/testnet/tx/$hash"
else
  echo "  ✗ a última transação do relayer não é deste saque: $hash $when successful=$ok"
  exit 1
fi

echo
echo "Depois"
expect_read "campanha $campaign com $((claimed + 1)) saques" "{\"matcher\":\"contains\",\"value\":\"\\\"claimed\\\":$((claimed + 1)),\"}" \
  aid.stats --campaign_id "$campaign"
expect_read "nullifier gasto" true aid.is_spent --campaign_id "$campaign" --nullifier_hash "$nullifier"
expect_read "carteira recebeu $amount (o valor da campanha)" "\"$((balance + amount))\"" token.balance --id "$recipient"

echo
echo "✓ Saque enviado só com o ctg invoke, sem assinatura da família."

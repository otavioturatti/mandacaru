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
# vem do Horizon: entre as últimas transações bem-sucedidas do relayer, a que chama
# aid.claim com esta campanha e este nullifier (ver claim_tx, abaixo).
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

# Os parâmetros do aid.claim como o Horizon os mostra (ScVal em XDR, base64): o nome da
# função, a campanha (u32) e o nullifier (u256). Sem o `date` do GNU (que o macOS não tem).
want=$(python3 -c '
import base64, sys
b64 = lambda b: base64.b64encode(b).decode()
print(b64(bytes.fromhex("0000000f00000005") + b"claim\0\0\0"),
      b64((3).to_bytes(4, "big") + int(sys.argv[1]).to_bytes(4, "big")),
      b64((11).to_bytes(4, "big") + int(sys.argv[2]).to_bytes(32, "big")))
' "$campaign" "$nullifier")

# A transação deste saque, entre as 10 últimas do relayer: bem-sucedida, com aid.claim
# desta campanha e deste nullifier (que só é gasto uma vez). Imprime "hash horário", ou nada.
claim_tx() {
  curl -fsS "$HORIZON/accounts/$relayer/transactions?order=desc&limit=10" |
    jq -r '._embedded.records[] | select(.successful) | "\(.hash) \(.created_at)"' |
    while read -r tx when; do
      got=$(curl -fsS "$HORIZON/transactions/$tx/operations" | jq -r '._embedded.records[0]
        | select(.type == "invoke_host_function") | [.parameters[1].value, .parameters[2].value, .parameters[4].value] | join(" ")')
      if [[ $got == "$want" ]]; then
        echo "$tx $when"
        break
      fi
    done
}

echo "Antes"
expect_read "campanha $campaign com $claimed saques" "{\"matcher\":\"contains\",\"value\":\"\\\"claimed\\\":$claimed,\"}" \
  aid.stats --campaign_id "$campaign"
expect_read "nullifier livre" false aid.is_spent --campaign_id "$campaign" --nullifier_hash "$nullifier"
expect_read "carteira ${recipient:0:8}... com saldo $balance" "\"$balance\"" token.balance --id "$recipient"

echo
echo "ctg invoke aid.claim, enviado e pago pelo relayer ${relayer:0:8}..."
if ! out=$(npx ctg invoke aid.claim "${NET[@]}" -- --campaign_id "$campaign" --recipient "$recipient" \
  --nullifier_hash "$nullifier" --proof "$proof" 2>&1); then
  echo "  ✗ ctg invoke falhou:"
  tail -6 <<<"$out"
  exit 1
fi
grep -q "Invoke complete" <<<"$out" && echo "  ✓ Invoke complete"

# O Horizon pode levar alguns segundos para indexar a transação: tenta por até 30 s.
found=""
for _ in 1 2 3 4 5 6 7 8 9 10; do
  found=$(claim_tx)
  [[ -n $found ]] && break
  sleep 3
done
if [[ -n $found ]]; then
  read -r hash when <<<"$found"
  echo "  ✓ transação $hash ($when, bem-sucedida, aid.claim deste nullifier)"
  echo "    https://stellar.expert/explorer/testnet/tx/$hash"
else
  echo "  ✗ em 30 s, o Horizon não mostrou transação bem-sucedida do relayer com o aid.claim deste nullifier;"
  echo "    as leituras abaixo dizem se o saque aconteceu"
fi

echo
echo "Depois"
expect_read "campanha $campaign com $((claimed + 1)) saques" "{\"matcher\":\"contains\",\"value\":\"\\\"claimed\\\":$((claimed + 1)),\"}" \
  aid.stats --campaign_id "$campaign"
expect_read "nullifier gasto" true aid.is_spent --campaign_id "$campaign" --nullifier_hash "$nullifier"
expect_read "carteira recebeu $amount (o valor da campanha)" "\"$((balance + amount))\"" token.balance --id "$recipient"

echo
if [[ -z $found ]]; then
  echo "✗ O saque aparece nas leituras, mas o hash da transação não foi achado no Horizon."
  exit 1
fi
echo "✓ Saque enviado só com o ctg invoke, sem assinatura da família."

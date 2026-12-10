#!/usr/bin/env bash
# Verificação formal de unicidade (ausência de sinais sub-restritos) com o Picus
# (Veridise), no campo escalar do BLS12-381, o mesmo do circuito.
#
# Cada alvo é compilado pelo circom com -p bls12381 --O0 (o Picus pede --O0: com as
# restrições lineares ainda separadas, os lemas de propagação dele funcionam melhor) e
# verificado com --strong: dados os sinais de entrada do main, TODOS os sinais do witness
# (saídas e intermediários) são únicos. Os alvos são os templates próprios, um a um, e o
# circuito inteiro (circuits/claim/main.circom). Dois controles conferem a ferramenta:
# um Num2Bits sem a restrição booleana tem de dar "sub-restrito", e o Num2Bits(254) tem
# de dar "seguro", o que só vale porque 2^254 < r no BLS12-381 (no BN254 não valeria).
#
# Precisa do Picus com a correção de tests/circuit/picus/picus-campo-do-r1cs.patch: sem
# ela, o Picus lê os coeficientes do R1CS módulo o primo do BN254 (ver
# docs/evidencias/v3/picus-v3.log).
#
# Uso:
#   PICUS=/caminho/Picus/run-picus CIRCOM=/caminho/circom bash tests/circuit/picus/check.sh
#   PICUS_LOG=arquivo   guarda a saída completa do Picus de cada alvo
set -euo pipefail

raiz="$(cd "$(dirname "$0")/../../.." && pwd)"
cd "$raiz"

circom="${CIRCOM:-circom}"
picus="${PICUS:?defina PICUS com o caminho do run-picus}"
log="${PICUS_LOG:-/dev/null}"
: > "$log"

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

# arquivo  resultado esperado
alvos=(
  "tests/circuit/picus/num2bits_16.circom seguro"
  "tests/circuit/picus/num2bits_32.circom seguro"
  "tests/circuit/picus/assert_in_list_8.circom seguro"
  "tests/circuit/picus/assert_less_eq_than_32.circom seguro"
  "tests/circuit/picus/criteria_hash.circom seguro"
  "tests/circuit/picus/merkle_proof_16.circom seguro"
  "circuits/claim/main.circom seguro"
  "tests/circuit/picus/controle_sem_booleana.circom sub-restrito"
  "tests/circuit/picus/controle_num2bits_254.circom seguro"
)

falhas=0
for alvo in "${alvos[@]}"; do
  arquivo="${alvo% *}"
  esperado="${alvo##* }"
  nome="$(basename "$arquivo" .circom)"
  mkdir -p "$tmp/$nome"
  "$circom" "$arquivo" -p bls12381 --O0 --r1cs --sym -o "$tmp/$nome" > "$tmp/$nome/circom.log"
  restricoes="$(grep -E "^(non-linear|linear) constraints" "$tmp/$nome/circom.log" | awk '{s += $NF} END {print s}')"

  inicio=$SECONDS
  set +e
  "$picus" --solver cvc5 --strong --timeout 5000 --log-level ACCOUNTING "$tmp/$nome/$nome.r1cs" > "$tmp/$nome/picus.log" 2>&1
  codigo=$?
  set -e
  segundos=$((SECONDS - inicio))
  # Códigos de saída do Picus (picus/exit.rkt): 8 seguro, 9 sub-restrito, 0 indeterminado.
  case "$codigo" in
    8) resultado=seguro ;;
    9) resultado=sub-restrito ;;
    0) resultado=indeterminado ;;
    *) resultado="erro-$codigo" ;;
  esac

  {
    echo "=== $arquivo ($restricoes restrições com --O0): $resultado em ${segundos}s"
    echo "\$ circom $arquivo -p bls12381 --O0 --r1cs --sym"
    echo "\$ run-picus --solver cvc5 --strong --timeout 5000 --log-level ACCOUNTING $nome.r1cs"
    sed -e "s#$tmp/##g" -e 's/\x1b\[[0-9;]*m//g' "$tmp/$nome/picus.log"
    echo
  } >> "$log"

  if [ "$resultado" = "$esperado" ]; then
    echo "ok    $arquivo: $resultado ($restricoes restrições, ${segundos}s)"
  else
    echo "FALHA $arquivo: $resultado, esperado $esperado ($restricoes restrições, ${segundos}s)"
    cat "$tmp/$nome/picus.log"
    falhas=$((falhas + 1))
  fi
done

if [ "$falhas" -gt 0 ]; then
  echo "Picus: $falhas alvo(s) com resultado diferente do esperado." >&2
  exit 1
fi
echo "Picus: todos os alvos com o resultado esperado."

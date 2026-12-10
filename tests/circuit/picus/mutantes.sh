#!/usr/bin/env bash
# Mutantes para calibrar o Picus (não roda no CI; a saída de uma rodada está em
# docs/evidencias/v3/picus-v3.log). Cada mutante muda uma linha de uma cópia de
# circuits/claim/ e roda o Picus num dos alvos do check.sh, compilado da cópia.
#
# Os três primeiros criam sinais sub-restritos, e o Picus tem de dizer "sub-restrito".
# Os dois últimos, no circuito inteiro, tiram restrições que não mexem na unicidade, só no
# que o circuito prova: o Picus diz "seguro" para eles, e é por isso que a unicidade não
# substitui os testes do R1CS e do witness (tests/circuit/).
#
# Uso: PICUS=/caminho/Picus/run-picus CIRCOM=/caminho/circom bash tests/circuit/picus/mutantes.sh
set -euo pipefail

raiz="$(cd "$(dirname "$0")/../../.." && pwd)"
cd "$raiz"

circom="${CIRCOM:-circom}"
picus="${PICUS:?defina PICUS com o caminho do run-picus}"

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

# nome | arquivo mudado | expressão do sed | alvo compilado | resultado esperado
mutantes=(
  "sem_booleana|circuits/claim/bits.circom|/out\[i\] \* (out\[i\] - 1) === 0;/d|tests/circuit/picus/num2bits_16.circom|sub-restrito"
  "sem_soma_dos_bits|circuits/claim/bits.circom|/acc === in;/d|tests/circuit/picus/num2bits_16.circom|sub-restrito"
  "produto_sem_restricao|circuits/claim/criteria.circom|s/prod\[i\] <== /prod[i] <-- /|tests/circuit/picus/assert_in_list_8.circom|sub-restrito"
  "sem_conferir_a_raiz|circuits/claim/main.circom|/root === merkle.root;/d|circuits/claim/main.circom|seguro"
  "sem_faixa_da_renda|circuits/claim/main.circom|/rendaBits/d|circuits/claim/main.circom|seguro"
)

falhas=0
for m in "${mutantes[@]}"; do
  IFS="|" read -r nome arquivo sed_expr alvo esperado <<< "$m"
  dir="$tmp/$nome"
  mkdir -p "$dir/circuits/claim" "$dir/tests/circuit/picus" "$dir/out"
  cp circuits/claim/*.circom "$dir/circuits/claim/"
  cp tests/circuit/picus/*.circom "$dir/tests/circuit/picus/"
  sed -i "$sed_expr" "$dir/$arquivo"
  echo "=== mutante $nome: $arquivo, sed '$sed_expr', alvo $alvo"
  if cmp -s "$arquivo" "$dir/$arquivo"; then
    echo "FALHA mutante $nome: a mutação não mudou $arquivo"
    falhas=$((falhas + 1))
    continue
  fi
  diff -u "$arquivo" "$dir/$arquivo" | sed "s#$dir/#mutante/#" || true
  base="$(basename "$alvo" .circom)"
  "$circom" "$dir/$alvo" -p bls12381 --O0 --r1cs --sym -o "$dir/out" > "$dir/circom.log"
  inicio=$SECONDS
  set +e
  # teto de 5 minutos por mutante: sem ele, um mutante que o Picus não resolve roda por horas
  PLTSTDERR="error none@picus" timeout 300 racket "$(dirname "$picus")/picus.rkt" --solver cvc5 --strong --timeout 5000 "$dir/out/$base.r1cs" > "$dir/picus.log" 2>&1
  codigo=$?
  set -e
  case "$codigo" in
    8) resultado=seguro ;;
    9) resultado=sub-restrito ;;
    0) resultado=indeterminado ;;
    124) resultado="parado-no-teto-de-300s" ;;
    *) resultado="erro-$codigo" ;;
  esac
  sed "s#$tmp/##g" "$dir/picus.log"
  if [ "$resultado" = "$esperado" ]; then
    echo "ok    mutante $nome: $resultado em $((SECONDS - inicio))s"
  else
    echo "FALHA mutante $nome: $resultado, esperado $esperado"
    falhas=$((falhas + 1))
  fi
  echo
done

[ "$falhas" -eq 0 ] || { echo "$falhas mutante(s) com resultado inesperado." >&2; exit 1; }
echo "Todos os mutantes com o resultado esperado."

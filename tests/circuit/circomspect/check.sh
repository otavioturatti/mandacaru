#!/usr/bin/env bash
# Roda o circomspect nos templates próprios do circuito, com a curva do circuito
# (BLS12-381), e compara o resumo da saída com tests/circuit/circomspect/esperado.txt.
# O Poseidon255 é de terceiros (THIRD_PARTY.md) e não entra; o circomspect também não
# analisa os templates dos arquivos incluídos, só os dos arquivos passados.
#
# Qualquer achado novo, sumido ou que mudou de linha faz o script falhar. Cada achado
# do esperado precisa de justificativa em docs/evidencias/v3/circomspect-ci.md, e o
# script também falha se o local de algum achado não aparecer lá.
#
# Uso:
#   bash tests/circuit/circomspect/check.sh              confere
#   ATUALIZAR=1 bash tests/circuit/circomspect/check.sh  regrava o esperado (revise o diff
#                                                        e justifique cada achado novo)
#   CIRCOMSPECT=/caminho/do/binario                      outro binário (padrão: circomspect)
#   CIRCOMSPECT_LOG=arquivo                              guarda a saída em texto da rodada
set -euo pipefail

raiz="$(cd "$(dirname "$0")/../../.." && pwd)"
cd "$raiz"

circomspect="${CIRCOMSPECT:-circomspect}"
esperado=tests/circuit/circomspect/esperado.txt
justificativas=docs/evidencias/v3/circomspect-ci.md
arquivos=(
  circuits/claim/main.circom
  circuits/claim/criteria.circom
  circuits/claim/merkle_proof.circom
  circuits/claim/bits.circom
)

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

# O circomspect sai com 1 quando acha algo no nível pedido (aqui, qualquer nota), então o
# código de saída 1 não diz se ele rodou. Um erro de leitura do circuito ou não gera o SARIF
# (e o script para aqui) ou gera um SARIF diferente do esperado (e o diff abaixo acusa).
set +e
"$circomspect" -c BLS12_381 -l INFO -s "$tmp/achados.sarif" "${arquivos[@]}" > "$tmp/texto.log" 2>&1
codigo=$?
set -e
sed "s#$raiz/##g" "$tmp/texto.log" > "$tmp/texto-relativo.log"
if [ -n "${CIRCOMSPECT_LOG:-}" ]; then
  cp "$tmp/texto-relativo.log" "$CIRCOMSPECT_LOG"
fi
if [ "$codigo" -gt 1 ] || [ ! -s "$tmp/achados.sarif" ]; then
  cat "$tmp/texto-relativo.log"
  echo "O circomspect não terminou a análise (código $codigo)." >&2
  exit 1
fi

{
  echo "# circomspect -c BLS12_381 -l INFO ${arquivos[*]}"
  echo "# templates analisados:"
  grep "analyzing template" "$tmp/texto-relativo.log" | sed "s/^circomspect: analyzing template '\(.*\)'$/#   \1/" | sort
  node tests/circuit/circomspect/resumo.mjs "$tmp/achados.sarif" "$raiz"
} > "$tmp/resumo.txt"

if [ "${ATUALIZAR:-}" = "1" ]; then
  cp "$tmp/resumo.txt" "$esperado"
  echo "Esperado regravado em $esperado. Revise o diff e justifique cada achado novo."
  exit 0
fi

if ! diff -u "$esperado" "$tmp/resumo.txt"; then
  echo >&2
  echo "A saída do circomspect mudou (acima, - é o esperado e + é a rodada de agora)." >&2
  echo "Se a mudança for esperada, rode ATUALIZAR=1 npm run circuit:circomspect e justifique" >&2
  echo "cada achado novo em $justificativas." >&2
  exit 1
fi

# Cada achado (arquivo:linha:coluna) precisa aparecer, entre crases, no documento de
# justificativas.
sem_justificativa=0
while read -r onde _; do
  if ! grep -qF "\`$onde\`" "$justificativas"; then
    echo "Achado sem justificativa em $justificativas: $onde" >&2
    sem_justificativa=$((sem_justificativa + 1))
  fi
done < <(grep -v -e '^#' -e '^total:' "$esperado")
if [ "$sem_justificativa" -gt 0 ]; then
  exit 1
fi
echo "circomspect: $(tail -n 1 "$esperado" | sed 's/^total: //'), iguais aos de $esperado e todos justificados em $justificativas."

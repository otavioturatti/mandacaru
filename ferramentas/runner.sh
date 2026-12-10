#!/usr/bin/env bash
# Passo do runner efêmero do GitHub Actions na cerimônia MPC do circuito claim.
# Chamado por .github/workflows/cerimonia.yml em todo push no branch cerimonia-v3.
# O que fazer vem de VEZ no arquivo ESTADO:
#   vm, local        outro participante contribui agora: o runner confere em público
#                    o arquivo que ele vai usar;
#   github           o runner contribui (entropia de /dev/urandom, nunca impressa nem
#                    gravada) e empurra o resultado com o GITHUB_TOKEN;
#   anuncio          o runner observa o último ledger fechado da rede principal da
#                    Stellar e registra que o ledger anunciado para o beacon ainda não
#                    fechou;
#   beacon           o runner busca ele mesmo o hash do ledger anunciado, recalcula o
#                    beacon e confere que os arquivos publicados são idênticos;
#   outros valores   nada a fazer além de registrar o estado.
# Pushes feitos com o GITHUB_TOKEN não disparam novos workflows: não há laço.
set -euo pipefail
cd "$(dirname "$0")/.."
. ferramentas/comum.sh

FASE="$(estado FASE)"
VEZ="$(estado VEZ)"
ENTRADA="$(estado ENTRADA)"
RUN="${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}"
echo "run: $RUN (tentativa ${GITHUB_RUN_ATTEMPT})"
echo "commit: $GITHUB_SHA"
echo "estado: FASE=$FASE VEZ=$VEZ ENTRADA=$ENTRADA"
echo "runner: ${RUNNER_NAME:-?}, imagem ${ImageOS:-?} ${ImageVersion:-?}, $(uname -srm)"
echo "node $(node --version), snarkjs $(versao_snarkjs)"
echo "hora (UTC): $(agora)"
echo
mkdir -p registros

publicar() {
  local msg="$1"
  shift
  git config user.name "github-actions[bot]"
  git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
  git add -- "$@"
  git commit -q -m "$msg"
  # Sem --force: se o branch andou, o push falha em vez de sobrescrever.
  git push origin "HEAD:refs/heads/cerimonia-v3"
  echo "publicado: $(git rev-parse HEAD)"
}

case "$VEZ" in
  vm | local)
    echo "Vez de outro participante ($VEZ). Conferindo o arquivo que ele vai usar."
    echo "sha256 $ENTRADA: $(sha "$ENTRADA")"
    if [ "$ENTRADA" = "fase1/pot14_0000.ptau" ]; then
      conferir_inicial "$ENTRADA"
    else
      conferir "$FASE" "$ENTRADA"
    fi
    ;;

  github)
    SAIDA="$(estado SAIDA)"
    NOME="$(estado NOME)"
    REG="registros/$(basename "$SAIDA").log"
    passo_contribuicao "$FASE" "$ENTRADA" "$SAIDA" "$NOME" \
      "runner efêmero do GitHub Actions, $RUN, commit de entrada $GITHUB_SHA" 2>&1 | tee "$REG"
    cat > ESTADO <<EOF
# Estado da cerimônia, lido por ferramentas/runner.sh (chave=valor, nunca executado).
FASE=$FASE
VEZ=anuncio-pendente
ENTRADA=$SAIDA
EOF
    publicar "Fase $FASE: contribuição 3 de 3, feita pelo runner do GitHub Actions" "$SAIDA" "$REG" ESTADO
    ;;

  anuncio)
    LEDGER="$(estado LEDGER)"
    REG="registros/fase${FASE}-anuncio-observado.txt"
    ULTIMO="$(curl -fsS "$HORIZON/ledgers?order=desc&limit=1")"
    SEQ="$(node -p 'JSON.parse(process.argv[1])._embedded.records[0].sequence' "$ULTIMO")"
    FECHOU="$(node -p 'JSON.parse(process.argv[1])._embedded.records[0].closed_at' "$ULTIMO")"
    CODIGO="$(curl -s -o /dev/null -w '%{http_code}' "$HORIZON/ledgers/$LEDGER")"
    {
      echo "# Fase $FASE: observação do runner sobre o ledger anunciado para o beacon"
      echo "run: $RUN"
      echo "commit do anúncio: $GITHUB_SHA"
      echo "hora do runner (UTC): $(agora)"
      echo "ledger anunciado: $LEDGER"
      echo "último ledger fechado segundo $HORIZON: $SEQ (fechado em $FECHOU)"
      echo "GET $HORIZON/ledgers/$LEDGER respondeu HTTP $CODIGO"
    } | tee "$REG"
    if [ "$SEQ" -ge "$LEDGER" ] || [ "$CODIGO" != "404" ]; then
      echo "FALHA: o ledger $LEDGER já fechou; o anúncio não vale e é preciso anunciar outro."
      exit 1
    fi
    echo "OK: o ledger $LEDGER ainda não fechou ($((LEDGER - SEQ)) ledgers à frente)." | tee -a "$REG"
    cat > ESTADO <<EOF
# Estado da cerimônia, lido por ferramentas/runner.sh (chave=valor, nunca executado).
FASE=$FASE
VEZ=aguardando-ledger
ENTRADA=$ENTRADA
LEDGER=$LEDGER
EOF
    publicar "Fase $FASE: runner confirma que o ledger $LEDGER ainda não fechou" "$REG" ESTADO
    ;;

  beacon)
    LEDGER="$(estado LEDGER)"
    TMP="$(mktemp -d)"
    echo "Recalculando o beacon da fase $FASE a partir de $ENTRADA e do ledger $LEDGER."
    aplicar_beacon "$FASE" "$ENTRADA" "$LEDGER" "$TMP"
    echo
    if [ "$FASE" = 1 ]; then
      ARQS="pot14_beacon.ptau pot14_final.ptau"
      DIR=fase1
    else
      ARQS="claim_final.zkey verification_key.json"
      DIR=fase2
    fi
    for a in $ARQS; do
      if [ "$(sha "$TMP/$a")" != "$(sha "$DIR/$a")" ]; then
        echo "FALHA: $DIR/$a difere do recalculado ($(sha "$DIR/$a") != $(sha "$TMP/$a"))"
        exit 1
      fi
      echo "IDÊNTICO: $DIR/$a recalculado pelo runner (sha256 $(sha "$DIR/$a"))"
    done
    echo
    if [ "$FASE" = 1 ]; then
      conferir 1 "$PTAU_FINAL"
    else
      conferir 2 fase2/claim_final.zkey
    fi
    ;;

  *)
    echo "Nada a fazer para VEZ=$VEZ."
    ;;
esac

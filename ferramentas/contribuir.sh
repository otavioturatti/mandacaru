#!/usr/bin/env bash
# Contribuição de um participante fora do GitHub (VM ou computador local dos autores).
# Uso, a partir da raiz do branch cerimonia-v3:
#   bash ferramentas/contribuir.sh <fase> <entrada> <saida> "<nome>" "<onde>"
# O registro vai para registros/<saida>.log. A entropia nunca é impressa nem gravada.
set -euo pipefail
cd "$(dirname "$0")/.."
. ferramentas/comum.sh
mkdir -p registros
passo_contribuicao "$1" "$2" "$3" "$4" "$5" 2>&1 | tee "registros/$(basename "$3").log"

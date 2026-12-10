#!/usr/bin/env bash
# Aplica o beacon público de uma fase. Também serve para qualquer pessoa reproduzir.
# Uso, a partir da raiz do branch cerimonia-v3:
#   bash ferramentas/beacon.sh <fase> <entrada> <ledger> <dir_saida>
# Exemplo (fase 1): bash ferramentas/beacon.sh 1 fase1/pot14_0003.ptau <ledger> /tmp/b
# Depois compare o sha256 dos arquivos em <dir_saida> com os publicados em fase1/ ou fase2/.
set -euo pipefail
cd "$(dirname "$0")/.."
. ferramentas/comum.sh
mkdir -p "$4"
aplicar_beacon "$1" "$2" "$3" "$4"

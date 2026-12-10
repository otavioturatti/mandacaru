# Funções comuns da cerimônia MPC do circuito claim do Mandacaru (v3).
# Usadas pela VM dos autores, pelo computador local dos autores e pelo runner do
# GitHub Actions. Carregue a partir da raiz do branch cerimonia-v3:
#   . ferramentas/comum.sh

SNARKJS="ferramentas/node_modules/.bin/snarkjs"
R1CS="fase2/main.r1cs"
PTAU_FINAL="fase1/pot14_final.ptau"
POTENCIA=14
CURVA="bls12-381"
ITERACOES_BEACON=10 # o beacon aplica 2^10 iterações de hash
HORIZON="https://horizon.stellar.org"

sem_cor() { sed -E 's/\x1b\[[0-9;]*m//g'; }
sha() { sha256sum "$1" | cut -d' ' -f1; }
agora() { date -u +%Y-%m-%dT%H:%M:%SZ; }
versao_snarkjs() { node -p 'require("./ferramentas/node_modules/snarkjs/package.json").version'; }

# Lê uma chave do arquivo ESTADO sem executá-lo.
estado() { grep -E "^$1=" ESTADO | head -n1 | cut -d= -f2- || true; }

# Entropia: 64 bytes do gerador criptográfico do sistema operacional, em hexadecimal.
# Vai direto pelo pipe para o prompt do snarkjs: não passa por argumento, variável de
# ambiente, arquivo nem log. O snarkjs ainda mistura 64 bytes próprios de
# crypto.randomBytes antes de derivar a contribuição (getRandomRng).
entropia() { head -c 64 /dev/urandom | od -An -v -tx1 | tr -d ' \n'; echo; }

# Confere um arquivo intermediário e exige a mensagem de sucesso do snarkjs.
conferir() {
  local fase="$1" arq="$2" saida ok
  if [ "$fase" = 1 ]; then
    ok="Powers of Tau Ok!"
    saida="$("$SNARKJS" powersoftau verify "$arq" 2>&1 | sem_cor)" || { echo "$saida"; echo "FALHA: powersoftau verify rejeitou $arq"; return 1; }
  else
    ok="ZKey Ok!"
    saida="$("$SNARKJS" zkey verify "$R1CS" "$PTAU_FINAL" "$arq" 2>&1 | sem_cor)" || { echo "$saida"; echo "FALHA: zkey verify rejeitou $arq"; return 1; }
  fi
  echo "$saida"
  grep -qF "$ok" <<<"$saida" || { echo "FALHA: o snarkjs não confirmou $arq"; return 1; }
  echo "CONFERIDO: $arq"
}

# O arquivo inicial da fase 1 não tem contribuição, e o powersoftau verify recusa
# arquivos assim. Como powersoftau new é determinístico, ele é conferido recriando-o.
conferir_inicial() {
  local arq="$1" tmp
  tmp="$(mktemp -d)"
  "$SNARKJS" powersoftau new "$CURVA" "$POTENCIA" "$tmp/novo.ptau" 2>&1 | sem_cor | tail -n 2
  if [ "$(sha "$tmp/novo.ptau")" != "$(sha "$arq")" ]; then
    echo "FALHA: $arq difere de um powersoftau new $CURVA $POTENCIA recém-criado"
    rm -rf "$tmp"; return 1
  fi
  rm -rf "$tmp"
  echo "CONFERIDO: $arq é idêntico a um powersoftau new $CURVA $POTENCIA recém-criado (sha256 $(sha "$arq"))"
}

contribuir() {
  local fase="$1" ent="$2" sai="$3" nome="$4"
  if [ "$fase" = 1 ]; then
    entropia | "$SNARKJS" powersoftau contribute "$ent" "$sai" --name="$nome" 2>&1 | sem_cor
  else
    entropia | "$SNARKJS" zkey contribute "$ent" "$sai" --name="$nome" 2>&1 | sem_cor
  fi
}

# Um passo completo de contribuição, com registro: confere a entrada, contribui,
# confere a saída. Uso: passo_contribuicao <fase> <entrada> <saida> <nome> <onde>
passo_contribuicao() {
  local fase="$1" ent="$2" sai="$3" nome="$4" onde="$5"
  if [ -e "$sai" ]; then echo "FALHA: $sai já existe"; return 1; fi
  echo "# Contribuição: $nome"
  echo "onde: $onde"
  echo "início (UTC): $(agora)"
  echo "sistema: $(uname -srm)"
  echo "node: $(node --version)"
  echo "snarkjs: $(versao_snarkjs)"
  echo "entrada: $ent"
  echo "sha256 da entrada: $(sha "$ent")"
  echo
  echo "## Conferência da entrada"
  if [ "$ent" = "fase1/pot14_0000.ptau" ]; then conferir_inicial "$ent"; else conferir "$fase" "$ent"; fi
  echo
  echo "## Contribuição (a entropia vai pelo pipe e não aparece aqui)"
  contribuir "$fase" "$ent" "$sai" "$nome"
  echo
  echo "saída: $sai"
  echo "sha256 da saída: $(sha "$sai")"
  echo
  echo "## Conferência da saída"
  conferir "$fase" "$sai"
  echo
  echo "fim (UTC): $(agora)"
}

# Hash do ledger <n> da rede principal da Stellar, como o Horizon público informa.
hash_do_ledger() {
  curl -fsS "$HORIZON/ledgers/$1" | node -e '
    let s = "";
    process.stdin.on("data", (d) => (s += d)).on("end", () => {
      const j = JSON.parse(s);
      if (String(j.sequence) !== process.argv[1] || !/^[0-9a-f]{64}$/.test(j.hash)) process.exit(2);
      process.stdout.write(j.hash);
    });' "$1"
}

nome_beacon() { echo "Mandacaru claim v3, fase $1, beacon: hash do ledger $2 da rede principal Stellar"; }

# Aplica o beacon da fase sobre a entrada e grava as saídas em <dir>.
# Fase 1: <dir>/pot14_beacon.ptau e <dir>/pot14_final.ptau (prepare phase2).
# Fase 2: <dir>/claim_final.zkey e <dir>/verification_key.json.
# Tudo aqui é determinístico: qualquer pessoa obtém os mesmos bytes.
aplicar_beacon() {
  local fase="$1" ent="$2" ledger="$3" dir="$4" hash nome
  hash="$(hash_do_ledger "$ledger")"
  nome="$(nome_beacon "$fase" "$ledger")"
  echo "ledger: $ledger"
  echo "hash do ledger (beacon): $hash"
  echo "iterações: 2^$ITERACOES_BEACON"
  echo "nome: $nome"
  echo "sha256 da entrada $ent: $(sha "$ent")"
  if [ "$fase" = 1 ]; then
    "$SNARKJS" powersoftau beacon "$ent" "$dir/pot14_beacon.ptau" "$hash" "$ITERACOES_BEACON" --name="$nome" 2>&1 | sem_cor
    echo "sha256 pot14_beacon.ptau: $(sha "$dir/pot14_beacon.ptau")"
    "$SNARKJS" powersoftau prepare phase2 "$dir/pot14_beacon.ptau" "$dir/pot14_final.ptau" 2>&1 | sem_cor | tail -n 3
    echo "sha256 pot14_final.ptau: $(sha "$dir/pot14_final.ptau")"
  else
    "$SNARKJS" zkey beacon "$ent" "$dir/claim_final.zkey" "$hash" "$ITERACOES_BEACON" --name="$nome" 2>&1 | sem_cor
    echo "sha256 claim_final.zkey: $(sha "$dir/claim_final.zkey")"
    "$SNARKJS" zkey export verificationkey "$dir/claim_final.zkey" "$dir/verification_key.json" 2>&1 | sem_cor | tail -n 2
    echo "sha256 verification_key.json: $(sha "$dir/verification_key.json")"
  fi
}

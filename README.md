# Cerimônia MPC v3 do circuito `claim` do Mandacaru

Este branch órfão é o registro público da cerimônia de setup confiável (Groth16 sobre BLS12-381) do circuito `claim` do Mandacaru, refeita com várias contribuições nas duas fases. Ele guarda o workflow do GitHub Actions que contribuiu, as ferramentas fixadas, cada arquivo intermediário, o registro de cada passo e os anúncios de beacon.

A transcrição passo a passo (quem, onde, quando, sha256 de entrada e saída, hashes de contribuição, commits e runs do Actions) está em [`TRANSCRICAO.md`](TRANSCRICAO.md).

## Desenho

Cada fase teve três contribuições, em lugares diferentes, e um beacon público no fim:

1. **VM dos autores** no Google Cloud.
2. **Computador local dos autores** (Windows), com o arquivo levado e trazido por `scp`.
3. **Runner efêmero do GitHub Actions** deste repositório: o código do workflow ([`.github/workflows/cerimonia.yml`](.github/workflows/cerimonia.yml) e [`ferramentas/runner.sh`](ferramentas/runner.sh)) é público e fixado no commit, o log é público e o runner é destruído no fim do job. É a contribuição que não passa por nenhuma máquina dos autores.
4. **Beacon:** o hash de um ledger da rede principal da Stellar, com o número do ledger anunciado num commit empurrado depois da última contribuição da fase e antes de esse ledger fechar. O beacon aplica 2^10 iterações de hash (`snarkjs powersoftau beacon` e `snarkjs zkey beacon`).

Fase 1: `powersoftau new bls12-381 14`, três contribuições, beacon, `powersoftau prepare phase2`. Fase 2: `groth16 setup` do `fase2/main.r1cs` com o ptau final da fase 1, três contribuições, beacon, `zkey export verificationkey`.

### Modelo de confiança

O lixo tóxico de cada fase só é reconstruível por quem conhecer a entropia de **todas** as contribuições daquela fase. Basta uma contribuição honesta, cuja entropia foi descartada, para a chave ser segura. As contribuições 1 e 2 são dos próprios autores do Mandacaru; a 3 foi feita num runner do GitHub que os autores não controlam, com entropia de `/dev/urandom` que não é impressa nem gravada (veja `ferramentas/comum.sh`). O snarkjs ainda mistura 64 bytes próprios de `crypto.randomBytes` em cada contribuição. Quem confia no GitHub Actions (ou em pelo menos uma das máquinas dos autores) pode confiar na chave. Quem não confia em nenhum dos três não tem motivo para confiar nesta cerimônia, e deve tratá-la como o que é: uma cerimônia pequena, adequada a uma demonstração em testnet, não a dinheiro real.

O beacon, aplicado depois da última contribuição, impede que o último contribuidor escolha a sua contribuição olhando as anteriores para enviesar o resultado final; ele não acrescenta segredo.

## Estrutura

| Caminho | Conteúdo |
| --- | --- |
| `ESTADO` | Vez de quem contribui; lido pelo runner a cada push (chave=valor, nunca executado) |
| `ferramentas/` | `package.json` e `package-lock.json` (snarkjs 0.7.5 com integridade fixada) e os scripts usados em todas as máquinas |
| `fase1/` | `pot14_0000.ptau` (inicial), `pot14_0001..0003.ptau` (contribuições), `pot14_beacon.ptau`, `pot14_final.ptau` (preparado para a fase 2) |
| `fase2/` | `main.r1cs` (circuito fixado antes da cerimônia), `claim_0000.zkey` (setup), `claim_0001..0003.zkey`, `claim_final.zkey`, `verification_key.json` |
| `registros/` | Saída de cada passo: sha256, hashes de contribuição, conferências e observações do runner; em `registros/actions/`, cópias dos logs dos runs do Actions baixadas pela API do GitHub |
| `anuncios/` | Os anúncios de beacon |

## Como conferir

Com Node 22 e bash (Linux, macOS ou Git Bash no Windows):

```bash
git clone --single-branch --branch cerimonia-v3 https://github.com/otavioturatti/mandacaru.git cerimonia-v3
cd cerimonia-v3
npm ci --prefix ferramentas --ignore-scripts
S=ferramentas/node_modules/.bin/snarkjs

# Fase 1: a cadeia de contribuições, o beacon e o prepare phase2
$S powersoftau verify fase1/pot14_final.ptau

# Fase 2: a chave deriva deste circuito e deste ptau, com as contribuições listadas
$S zkey verify fase2/main.r1cs fase1/pot14_final.ptau fase2/claim_final.zkey

# A chave de verificação é a da zkey final
$S zkey export verificationkey fase2/claim_final.zkey /tmp/vk.json
cmp /tmp/vk.json fase2/verification_key.json
```

### Como reproduzir o beacon

O beacon é determinístico: com o mesmo arquivo de entrada e o mesmo hash de ledger, qualquer pessoa obtém os mesmos bytes. O número de cada ledger está no anúncio da fase (`anuncios/`) e na `TRANSCRICAO.md`.

```bash
# Busca o hash do ledger no Horizon público da Stellar, aplica o beacon e o prepare phase2
bash ferramentas/beacon.sh 1 fase1/pot14_0003.ptau 65928808 /tmp/b1
sha256sum /tmp/b1/pot14_beacon.ptau fase1/pot14_beacon.ptau /tmp/b1/pot14_final.ptau fase1/pot14_final.ptau

bash ferramentas/beacon.sh 2 fase2/claim_0003.zkey 65929084 /tmp/b2
sha256sum /tmp/b2/claim_final.zkey fase2/claim_final.zkey /tmp/b2/verification_key.json fase2/verification_key.json
```

O hash vem de `https://horizon.stellar.org/ledgers/<ledger>` (campo `hash`). Ele também pode ser conferido em qualquer outro nó Horizon da rede principal ou nos arquivos de histórico públicos da rede, porque é o hash do cabeçalho do ledger, fixado pelo consenso.

Para conferir que o anúncio veio antes do ledger: o commit de anúncio disparou um run do Actions (horário registrado pelo GitHub) em que o próprio runner consultou o último ledger fechado e confirmou que o ledger anunciado ainda não existia; a observação está em `registros/fase<N>-anuncio-observado.txt` e o link do run, na transcrição.

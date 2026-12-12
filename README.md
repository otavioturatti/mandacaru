# Mandacaru

**Auxílio emergencial pago pela blockchain sem expor quem recebeu.** Feito com o [Caatinga](https://github.com/Dione-b/caatinga) na testnet da Stellar.

## Comece aqui

O Mandacaru paga auxílio emergencial na Stellar sem ligar cada pagamento a uma família. O órgão mantém um cadastro único em que cada família é um hash que esconde os segredos dela, o município e a renda; cada campanha (uma enchente, uma seca) define até 8 municípios e uma renda máxima por pessoa. A família que se encaixa saca uma vez por campanha, para uma carteira nova, com uma prova Groth16 que não revela qual família é, nem o município, nem a renda; um relayer envia a transação e não consegue desviar o dinheiro.

**Confira sem chave nenhuma**, num clone do repositório com as ferramentas do [passo 1](#1-ferramentas); o roteiro [Confira em 10 minutos](docs/CONFIRA.md) traz o tempo e a saída esperada de cada passo:

```bash
npm ci && npm test    # circuito, scripts e os três contratos, com provas reais da v3 (uns 7 min)
npm run check:wasm    # o WASM compilado é o que a testnet executa, e o aid chama esse verifier e esse token
npm run verify-root   # recalcula da rede as raízes e os hashes dos critérios e confere os totais
```

**Na rede** (v3, testnet):

- Saque válido, pago a uma carteira criada na hora: [`4806a852...`](https://stellar.expert/explorer/testnet/tx/4806a852ce2effec6ab9ee3aa169b62cb0b2dd97cf70a538ff754b075d556e50)
- Prova válida da campanha 1 levada à campanha 3, recusada numa transação FAILED (`InvalidProof`, #8): [`bda1d3a6...`](https://stellar.expert/explorer/testnet/tx/bda1d3a65d4fbbeb1e5565fc5b322974bb8f2bbc45af66e0e9e86b77ceb73168)
- Prova forjada bem formada, recusada numa FAILED: [`54382728...`](https://stellar.expert/explorer/testnet/tx/543827287ab797af41750a56debb0bfda1dc89acb9b50feb61c12d9514da67f4)

Todas as transações estão em [`docs/DEMO_TXS.md`](docs/DEMO_TXS.md); cada requisito da trilha e onde conferi-lo, em [`docs/REQUISITOS.md`](docs/REQUISITOS.md).

**As chaves vêm de uma cerimônia MPC**, com três contribuições por fase (uma de um runner efêmero do GitHub Actions) e um beacon da rede principal da Stellar ([log](docs/evidencias/v3/cerimonia-mpc.log)).

**No navegador:** <https://otavioturatti.github.io/mandacaru/>, em português e inglês: saque com uma das famílias de demonstração e cinco tentativas de fraude; se as credenciais públicas acabarem ou o friendbot cair, o modo de reserva (`?reserva=1`) segue mostrando a prova e as fraudes, só em simulação. **Vídeo** (2:51, narrado em português, com legendas em português e inglês): https://youtu.be/FEyWngQmIeY

**Limites:** cerimônia MPC pequena (basta uma contribuição honesta por fase); até 8 municípios por campanha; diante do órgão, o anonimato é o das famílias elegíveis da campanha; só testnet, sem auditoria ([Limitações](#limitações)).

## For judges (English)

Mandacaru pays emergency aid on Stellar without linking each payment to a family. The agency keeps one registry, and each leaf hides a family's secrets, its municipality (IBGE code) and its income per person. Each campaign opens with criteria (up to 8 municipalities and a maximum income), and an eligible family claims once per campaign, to a fresh wallet, with a Groth16 proof (Circom, BLS12-381, 6,772 constraints, 5 public signals) that reveals neither the family, nor its municipality, nor its income. A relayer submits the claim but cannot redirect it.

- **Check it with no key, in 10 minutes:** `npm ci && npm test`, `npm run check:wasm` (byte for byte what testnet runs) and `npm run verify-root`; [`docs/CONFIRA.md`](docs/CONFIRA.md#check-it-in-10-minutes-english) gives each step's time and expected output.
- **On-chain (v3):** valid claim [`4806a852...`](https://stellar.expert/explorer/testnet/tx/4806a852ce2effec6ab9ee3aa169b62cb0b2dd97cf70a538ff754b075d556e50); FAILED [`bda1d3a6...`](https://stellar.expert/explorer/testnet/tx/bda1d3a65d4fbbeb1e5565fc5b322974bb8f2bbc45af66e0e9e86b77ceb73168), a valid proof for campaign 1 sent to campaign 3; FAILED [`54382728...`](https://stellar.expert/explorer/testnet/tx/543827287ab797af41750a56debb0bfda1dc89acb9b50feb61c12d9514da67f4), a forged proof. Contracts: [token](https://stellar.expert/explorer/testnet/contract/CB7QYBIMURDI2P7L3CNFB75IJY3BCIMSJYTCZWTTQSN74K4CJMXRFS5J), [verifier](https://stellar.expert/explorer/testnet/contract/CDAALTLOWTGTFE6QAESTETBCKYLKZAEROEX2JYLKXCZD4F75PX25PIQR), [aid](https://stellar.expert/explorer/testnet/contract/CBVD3HSJCQAIZCZS2HT4MQPR42E42HVIWGCPMV2PEDIEDA7KPYIVQBJB).
- **Website:** https://otavioturatti.github.io/mandacaru/ (Portuguese and English); if the public credentials run out or the friendbot is down, reserve mode (`?reserva=1`) still shows the proof and the cheating attempts, in simulation only. **Video** (2:51, narrated in Portuguese, with Portuguese and English captions): https://youtu.be/FEyWngQmIeY
- **Keys from an MPC ceremony:** two phases, three contributions each (one by an ephemeral GitHub Actions runner), plus a Stellar mainnet ledger hash as beacon ([log](docs/evidencias/v3/cerimonia-mpc.log)); `npx ctg zk verify-ceremony claim` checks them, and rewrites `verifiedAt` in `.artifacts/zk/claim/ceremony.json` (undo with `git checkout .artifacts/zk/claim/ceremony.json`).
- **Built with Caatinga:** `ctg zk init --minimal`, `ctg zk import-ceremony`, `ctg zk build claim --embed-vk`, `ctg deploy`, `ctg smoke` with a real proof, `ctg invoke`, and `ctg regression` and `ctg ci run` in CI. Our fix from the [friction log](docs/FRICTION_LOG.md), [PR #383](https://github.com/Dione-b/caatinga/pull/383), was merged into Caatinga on Dec 10, 2026; a second one, [PR #408](https://github.com/Dione-b/caatinga/pull/408) (`ctg zk verify-ceremony --no-stamp`, with tests), was opened on Dec 12.
- **Limits:** a small MPC ceremony, safe if one contribution per phase was honest; up to 8 municipalities per campaign; against the agency, the anonymity set is the campaign's eligible families; testnet only, no audit. See the [threat model](docs/THREAT_MODEL.md), which opens with an English summary.
- **More:** the [full English summary](docs/FOR_JUDGES.md) and the [track requirements table](docs/REQUISITOS.md).

## O problema

A Stellar já é usada para distribuir ajuda humanitária: o ACNUR pagou ajuda a deslocados na Ucrânia pela rede, e a Stellar Development Foundation oferece o Stellar Aid Assist e a [Stellar Disbursement Platform](https://developers.stellar.org/platforms/stellar-disbursement-platform), que guarda os dados pessoais fora da cadeia, mas paga cada beneficiário numa carteira, com o pagamento registrado na rede. O argumento é a rastreabilidade: todo pagamento fica público. Só que, numa blockchain pública, rastrear o dinheiro é rastrear a família. Qualquer pessoa vê quem recebeu, quanto, e tudo o que for feito depois com aquela carteira. Para uma família vulnerável, isso é convite para golpista e agiota.

No Brasil, o caso é concreto: o Garantia-Safra paga agricultores do semiárido que perdem boa parte da safra por seca ou excesso de chuva, e as enchentes do Rio Grande do Sul em 2024 exigiram pagamentos emergenciais em massa. Vários programas já publicam a lista de beneficiários; o problema da rede pública é outro: ligar cada família à carteira que recebeu e a tudo o que ela gastar depois. O Mandacaru mostra como pagar numa rede pública sem criar essa ligação.

## Como funciona

Passo a passo completo da v3 (atual), circuito e contratos: [`docs/COMO_FUNCIONA.md`](docs/COMO_FUNCIONA.md). O desenho da v3, com as fórmulas e as decisões: [`docs/design-v3.html`](docs/design-v3.html).

```mermaid
sequenceDiagram
    participant F as Família
    participant O as Órgão (orgao)
    participant D as Doador
    participant R as Relayer (relayer)
    participant A as Contrato aid
    participant V as Contrato verifier
    participant T as Token BRLt
    F->>O: 1. compromisso = P2(nullifierKey, secret)
    Note over O: confere município e renda (fora da cadeia)<br/>folha = P2(compromisso, P2(município, renda))
    O->>A: 2. enroll(folhas): o contrato põe cada uma na árvore do cadastro
    O->>A: 3. open_campaign(valor, prazo, teto, municípios, renda máxima):<br/>o contrato grava a raiz do cadastro e o hash dos critérios
    D->>A: 4. fund(campanha, valor), qualquer pessoa, inclusive o órgão
    Note over F: 5. lê as folhas e a campanha, gera carteira nova e a prova:<br/>"estou no cadastro da abertura, meu município está na lista,<br/>minha renda está no limite; pague esta carteira"
    F->>R: 6. pacote (campanha, destinatário, nullifier, prova)
    R->>A: 7. claim(...) sem assinatura da família
    A->>V: 8. verify_proof_embedded(prova, 5 sinais recalculados)
    A->>T: 9. transfer do valor da campanha para a carteira nova
    Note over A: depois do prazo, reclaim devolve a sobra ao órgão.<br/>Qualquer um lê stats e as folhas e recalcula raízes e critérios (verify-root)
```

1. **Cadastro.** A família entrega ao órgão só o compromisso (um hash de dois segredos). O órgão confere fora da cadeia o município e a renda por pessoa e monta a folha; ele nunca vê os segredos, e a rede nunca vê município nem renda. O contrato `aid` põe as folhas numa árvore Merkle com Poseidon, que só cresce, e recusa folha repetida.
2. **Abertura.** O órgão abre a campanha com valor, prazo, teto de saques e critérios (de 1 a 8 municípios e a renda máxima). O contrato grava a raiz do cadastro naquele momento e calcula o hash dos critérios; o órgão não informa nenhum dos dois.
3. **Doação.** Qualquer pessoa doa com `fund`; cada campanha tem o próprio saldo.
4. **Saque.** A família cria uma carteira nova e prova: "minha folha está no cadastro da abertura, meu município está na lista, minha renda está no limite; pague esta carteira". Quem não se encaixa não consegue gerar a prova.
5. **Envio.** Um relayer envia e paga a taxa, mas não troca o destinatário: ele está amarrado na prova.
6. **Pagamento.** O contrato confere prazo, teto e saldo, monta os cinco sinais públicos (quatro calculados por ele e o nullifier enviado), confere a prova no verifier, marca o nullifier como gasto e paga a carteira nova.
7. **Prazo.** Depois do prazo, o órgão recebe a sobra uma vez (`reclaim`); antes, só os saques tiram dinheiro da campanha.
8. **Auditoria.** `stats`, `leaves`, `registry_stats` e `is_spent` são públicos, e `npm run verify-root` recalcula raízes e critérios. Pelos dados da rede, ninguém liga um saque a uma família.

O circuito `claim` tem 6.772 restrições, árvore de profundidade 16 (até 65.536 famílias) e 5 sinais públicos (`nullifierHash`, `root`, `scope`, `recipientHash`, `criteriaHash`). Os contratos formam um grafo do Caatinga: `token` (BRLt, SEP-41 de teste, que credita uma carteira que ainda não existe), `verifier` (Groth16 do template do Caatinga, VK embutida) e `aid`. Nenhum tem `upgrade`, e o verifier não tem dono.

## Demo na testnet

Grafo da v3 implantado em 10/12 com `ctg deploy`, num clone limpo do repositório que seguiu este README do passo 1 ao 4 ([log](docs/evidencias/v3/clone-limpo.log)): token `CB7QYBIM...FS5J`, verifier `CDAALTLO...PIQR` (VK da cerimônia MPC), aid `CBVD3HSJ...QBJB` (links na [seção em inglês](#for-judges-english)).

- **Cadastro:** 142 famílias sintéticas em três lotes (32, 10 e as 100 do site), com códigos IBGE reais. Os oito municípios da campanha 2 estão na lista oficial do Semiárido ([`semiarido-ibge-2022.log`](docs/evidencias/v3/semiarido-ibge-2022.log)).
- **Quatro campanhas sobre o mesmo cadastro:** 1, Enchente RS (4 municípios, renda até R$ 800); 2, Seca no sertão (8 municípios do Ceará, da Paraíba e de Pernambuco, até R$ 600); 3, Reconstrução RS, aberta depois do lote 2 (8 municípios, até R$ 1.000); 4, a do site (6 municípios, até R$ 500).
- **Sete saques pelos scripts e um pelo código do site**, cada um para uma carteira criada na hora: a família 1 sacou nas campanhas 1 e 3, com nullifiers que não se ligam; a família 37, cadastrada depois da abertura das campanhas 1 e 2, sacou só na 3; um saque foi enviado só com `ctg invoke` ([`b3675b98...`](https://stellar.expert/explorer/testnet/tx/b3675b984d58c891aa6737574980cd46779fa673d980abf23a561e2b3a209950)).
- **Recusas:** as duas FAILED do [Comece aqui](#comece-aqui); na simulação, replay, `nullifier + R`, destinatário trocado, prova adulterada e família cadastrada depois da abertura, pelos scripts (as três primeiras também pela CLI do Caatinga). Família fora da lista ou acima da renda não gera nem o witness.
- Contratos, cadastro e campanhas renovados até cerca de junho de 2027 (`npm run orgao:extend`). Continuam na testnet, como histórico, a primeira implantação da v3 (com a chave de desenvolvimento), a v2 (7/12) e a v1 (5/12, tag `v1-testnet`).

O detalhe de cada item está em [`docs/DEMO_E_SITE.md`](docs/DEMO_E_SITE.md#demo-na-testnet), os links de cada transação em [`docs/DEMO_TXS.md`](docs/DEMO_TXS.md) e as saídas em [`docs/evidencias/v3/`](docs/evidencias/v3/).

## Site de demonstração

<https://otavioturatti.github.io/mandacaru/>, em português e inglês, roda a v3 sobre a campanha 4, só com a RPC pública da testnet e o friendbot (nenhuma chave do projeto, nenhum servidor nosso). Antes de provar, o site confere a raiz e o hash dos critérios da campanha também na RPC pública da testnet da Ankr, de outro provedor, e não prova se não baterem. No site, quem faz o papel do relayer é o próprio navegador do visitante: o friendbot e a RPC veem o IP dele (num uso real, o relayer é um serviço à parte). Se o friendbot ou a RPC falharem, o site explica em português ou inglês e oferece o modo de reserva, que não depende do friendbot. O visitante escolhe uma das 100 famílias de demonstração, confere no próprio navegador o município e a renda dela contra as regras, gera a prova e saca 10 BRLt para uma carteira nova, por um relayer descartável. Quatro fraudes vão ao contrato em simulação e são recusadas; na quinta, uma família fora da regra nem gera a prova. O campo de flores é o cadastro lido do contrato, e "Confira você mesmo" recalcula as raízes e os hashes dos critérios.

**As 100 credenciais de demonstração são públicas, de propósito** ([`web/public/demo/v3/`](web/public/demo/v3/)), e por isso este aid da testnet é só de demonstração: qualquer pessoa vê quais delas já sacaram e, como o cadastro só cresce, elas valem em qualquer campanha deste aid aberta depois cujas regras cumpram. Das 100, 70 se encaixam na campanha 4, e cada uma saca uma vez; quando acabarem, o site passa ao modo de reserva.

Passo a passo, comandos e o que cada tela mostra: [`docs/DEMO_E_SITE.md`](docs/DEMO_E_SITE.md#site-de-demonstração).

### Hashes dos arquivos do site

O navegador compara cada arquivo com o sha256 gravado no build (`web/vite.config.ts`): pega download corrompido, não servidor comprometido; a âncora é o build reproduzível. Os dois primeiros são versionados; o `hash2.wasm` sai de `npm run circuit:hash2` (circom 2.1.9).

| Arquivo no site | Origem | sha256 |
|---|---|---|
| `zk/claim.wasm` | `.artifacts/zk/claim/main_js/main.wasm` | `f3e1a97cdee06836626b9c5fc0788c80ffb3e90a14b64e1627b6465495dc4b80` |
| `zk/claim.zkey` | `.artifacts/zk/claim/circuit_final.zkey` | `674b782a0fa34cad5c86e946860bcc9c33411aae829ebe5f3063118030c83e0f` |
| `zk/hash2.wasm` | `build/hash2_js/hash2.wasm` | `440f647752cc336cc8447f8936ff5748210140bf44463d5e0cef3641f0006731` |

Para comparar com o que o GitHub Pages serve: `curl -sL https://otavioturatti.github.io/mandacaru/zk/claim.zkey | sha256sum`, e o mesmo para os outros dois. Em 10/12/2026, os três batiam.

## Rodar do zero (Ubuntu 24.04, x86_64)

> Em Mac com Apple Silicon, o Caatinga não baixa o circom: compile o circom 2.1.9 do código-fonte, aponte a variável `CIRCOM` para ele e instale a Stellar CLI 28 pelo `cargo`. A igualdade byte a byte do WASM só foi conferida em Linux.

### 1. Ferramentas

```bash
sudo apt-get update
sudo apt-get install -y build-essential pkg-config libssl-dev git curl jq python3 libdbus-1-3 libudev1
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal --default-toolchain 1.100.1
source "$HOME/.cargo/env"
rustup target add wasm32v1-none

mkdir -p "$HOME/.local/bin"
echo 'export PATH="$HOME/.local/bin:$PATH"' >> "$HOME/.bashrc"
export PATH="$HOME/.local/bin:$PATH"
# Stellar CLI 28.0.0, a última versão testada pelo Caatinga 3.14.1
curl -fsSL -o /tmp/stellar.tar.gz https://github.com/stellar/stellar-cli/releases/download/v28.0.0/stellar-cli-28.0.0-x86_64-unknown-linux-gnu.tar.gz
echo "207544486734fccb4df1afc4a7745478f9f1e21688b2f9506f0ef36f60ce3fdc  /tmp/stellar.tar.gz" | sha256sum -c -
tar -xzf /tmp/stellar.tar.gz -C "$HOME/.local/bin" stellar
# circom 2.1.9, o mesmo binário (e SHA-256) que o Caatinga baixa
curl -fsSL -o "$HOME/.local/bin/circom" https://github.com/iden3/circom/releases/download/v2.1.9/circom-linux-amd64
echo "e5575829252d763b7818049df9de2ef9304df834697de77fa63ce7babc23c967  $HOME/.local/bin/circom" | sha256sum -c -
chmod +x "$HOME/.local/bin/circom"
```

O `@caatinga/cli` 3.14.1 vem como dependência do projeto (`npx ctg`); não precisa de instalação global. O snarkjs 0.7.5 vem como dependência de teste, e o Caatinga instala a mesma versão para si na primeira prova.

### 2. Projeto e testes

```bash
git clone https://github.com/otavioturatti/mandacaru.git
cd mandacaru
npm ci
npm test            # circuito e scripts (vitest), ctg build e cargo test dos três contratos
npm run check:wasm  # o WASM que você acabou de compilar é o código que a testnet executa?
npx ctg doctor
```

### 3. Implantar o seu próprio grafo

Os contratos em `caatinga.artifacts.json` têm o nosso órgão como admin, então para cadastrar famílias você implanta o seu (o `orgao:setup` recusa rodar com uma identidade que não seja a admin do aid). As chaves do circuito (`.artifacts/zk/claim/`, importadas da cerimônia MPC), o powers of tau (`ceremony/`) e a VK embutida no verifier estão versionados. Com o `ceremony.json` do tipo `mpc-multi-party`, o `ctg zk build` reaproveita as chaves importadas em vez de refazer o setup, desde que os `.circom` não mudem; para conferir a cerimônia, rode `npx ctg zk verify-ceremony claim`, que regrava o `verifiedAt` do `ceremony.json` (desfaça com `git checkout .artifacts/zk/claim/ceremony.json`).

```bash
stellar keys generate orgao --network testnet --fund
stellar keys generate relayer --network testnet --fund
stellar keys generate doador --network testnet --fund     # só para o npm run doar
npx ctg deploy --network testnet --source orgao --force --no-sync-env   # grafo token + verifier + aid
npx ctg smoke --network testnet --source relayer
```

Os scripts usam as identidades `orgao`, `relayer` e `doador`; para usar outras, defina `MANDACARU_ORGAO`, `MANDACARU_RELAYER` e `MANDACARU_DOADOR` (o grafo da v3 linkado acima usou essas mesmas, criadas assim num HOME vazio: [`docs/evidencias/v3/clone-limpo.log`](docs/evidencias/v3/clone-limpo.log)).

### 4. Cadastro, campanhas, saques e ataques

```bash
npm run orgao:setup -- --site --demonstracao       # cadastro de 142 famílias e campanhas 1 a 4, já com o dinheiro do teto
npm run verify-root                                # auditoria pública, sem chave
npm run familia:prove -- --family 1 --campaign 1   # carteira nova + prova; imprime o caminho do pacote
npm run relayer:submit -- .secrets/claims/campanha-1-<prefixo da família 1>.json
npm run demo -- --pause 7                          # um saque e quatro fraudes, o roteiro do vídeo
npm run attack:cross-campaign -- --from 1 --to 3   # prova válida da campanha 1 na 3: simulação e transação FAILED (#8)
```

O `--demonstracao` confirma que este aid é só de demonstração, porque o lote do site tem os segredos publicados. Os outros comandos (doação, saque só pela CLI do Caatinga, renovação de TTL, os demais ataques e a devolução da sobra depois do prazo) estão em [`docs/RODAR_DO_ZERO.md`](docs/RODAR_DO_ZERO.md). Os segredos das famílias, os pacotes de saque e as carteiras novas ficam em `.secrets/`, fora do git.

## Testes

`npm test` roda 318 testes do vitest (36 arquivos) e os dos três contratos: 74 do aid, 5 do verifier e 6 do token ([saída de 12/12](docs/evidencias/v3/testes-finais.log); a do clone limpo da reimplantação, de 10/12, com 298 testes antes das últimas correções, está em [`clone-limpo.log`](docs/evidencias/v3/clone-limpo.log)), com provas reais da v3 verificadas pelo WASM real do verifier e a ligação conferida entre r1cs, powers of tau, zkey, VK e `vk.rs`. O CI roda a cada push na `main` e em cada pull request: recompila o circuito e o confere byte a byte, confere os três WASM contra a testnet e pede ao verifier implantado, pelo `ctg smoke`, que verifique uma prova real. O que cada arquivo cobre está em [`docs/TESTES.md`](docs/TESTES.md).

## Uso do Caatinga

O projeto nasceu de `ctg zk init --minimal` (commit `7736cd7`), e cada etapa passa pelo Caatinga:

- **Do circuito à prova:** `ctg zk build claim --embed-vk` compila o circuito e embute no verifier a VK da cerimônia MPC importada pelo `ctg zk import-ceremony`; `ctg estimate verify claim` previu o custo da verificação; a família prova com `proveCircuit` e `serializeProof` do `@caatinga/zk` (`scripts/lib/proof.ts`).
- **Deploy e conferência:** `ctg build` e `ctg deploy` do grafo (`dependsOn`, `deployArgs`, `postDeployRead`); `ctg smoke`, em que o verifier implantado aceita uma prova real e a recusa com o destinatário trocado; `ctg zk invoke`, `ctg inspect`, `ctg status` e `ctg doctor`.
- **Saque e ataques pela CLI:** `ctg invoke aid.claim` entre `ctg read --expect` ([`b3675b98...`](https://stellar.expert/explorer/testnet/tx/b3675b984d58c891aa6737574980cd46779fa673d980abf23a561e2b3a209950)).
- **CI:** `ctg regression` e `ctg ci run` a cada push na `main` e em cada pull request, com uma identidade descartável do friendbot.

O `@stellar/stellar-sdk` entra nos scripts em Node, que simulam e enviam no mesmo processo (o mesmo saque também sai só com `ctg invoke`); na renovação de TTL, porque não há `ctg extend` (issue #359); e na conferência do código implantado, que o `ctg inspect` não faz na rede (`npm run check:wasm`). Tabela completa: [`docs/USO_DO_CAATINGA.md`](docs/USO_DO_CAATINGA.md); tempos, custos e comandos que não usamos: [`docs/METRICS.md`](docs/METRICS.md). Do [friction log](docs/FRICTION_LOG.md) saiu o [PR #383](https://github.com/Dione-b/caatinga/pull/383) (`ctg smoke` sem `--source`, com testes), mesclado no Caatinga em 10/12/2026, o [PR #408](https://github.com/Dione-b/caatinga/pull/408) (`ctg zk verify-ceremony --no-stamp`, para conferir a cerimônia sem regravar o `ceremony.json`, com testes), aberto em 12/12, a issue [#384](https://github.com/Dione-b/caatinga/issues/384) e os nossos números de TTL na [#359](https://github.com/Dione-b/caatinga/issues/359#issuecomment-7441953389).

## O que já existe e o que é novo

O padrão (compromisso numa árvore, nullifier por rodada, destinatário amarrado na prova e relayer) vem do Tornado Cash e do Semaphore, já foi estudado para ajuda humanitária e aparece em projetos de hackathon de auxílio com ZK na própria Stellar; a comparação com cada trabalho está em [`docs/ARTE_ANTERIOR.md`](docs/ARTE_ANTERIOR.md). Nenhuma peça, sozinha, é inédita. O que é novo é a combinação, num contrato Soroban só e conferível até o código que a rede executa:

- **Elegibilidade provada sem revelar os dados da família**, contra critérios cujo hash o próprio contrato calcula na abertura; um cadastro só, com a raiz congelada em cada campanha.
- **Saque sem assinatura nenhuma, para uma carteira que ainda não existe**, com o destinatário amarrado na prova.
- **As regras de um auxílio público no contrato, não num pool:** raiz calculada on-chain, folha repetida recusada, teto de saques, saldo e prazo por campanha e sobra só depois do prazo; o escopo do nullifier junta o endereço do contrato e a campanha.
- **Nada muda depois do deploy** (nenhum contrato tem `upgrade`), e a checagem `nullifier < R` fica no aid (issue #339 do Caatinga).
- **Ligação conferível do circuito até o WASM na rede**, com prova forjada recusada também como transação FAILED.
- **O caso de uso brasileiro:** auxílio de seca no semiárido, onde predomina a Caatinga, o bioma que dá nome ao hackathon.

## Por que conhecimento zero, e por que on-chain

Sem a prova, há duas saídas ruins: pagar na carteira conhecida de cada família expõe a lista de beneficiários e tudo o que cada uma faz com o dinheiro; pagar fora da cadeia volta a exigir confiar no órgão para dizer quem recebeu e quanto. A prova separa as duas coisas: a regra (só quem está no cadastro e se encaixa nos critérios, uma vez só, para a carteira que escolher) é verificada por todos, sem revelar qual família sacou, nem o município, nem a renda. A blockchain torna a regra pública: o contrato monta o cadastro, guarda o dinheiro de cada campanha e os nullifiers gastos, e qualquer doador ou auditor confere os totais sem pedir planilha ao órgão.

## Limitações

O detalhe está no [modelo de ameaças](docs/THREAT_MODEL.md).

- **Cerimônia MPC pequena:** duas fases com três contribuições cada (a VM e o computador local dos autores e um runner efêmero do GitHub Actions) e um beacon da rede principal da Stellar ([log](docs/evidencias/v3/cerimonia-mpc.log), branch [`cerimonia-v3`](https://github.com/otavioturatti/mandacaru/tree/cerimonia-v3)). Basta uma contribuição honesta por fase; contra os autores, isso é confiar no GitHub. Com o lixo tóxico de uma fase, alguém forjaria provas e sacaria até o teto e o saldo de cada campanha. Produção exigiria uma cerimônia pública com participantes independentes.
- **Até 8 municípios por campanha** (`circuits/claim/main.circom:25`, `contracts/aid/src/criteria.rs:13`): cabe uma enchente em algumas cidades, não o semiárido, com 1.477 municípios ([log](docs/evidencias/v3/semiarido-ibge-2022.log)). Para crescer, o circuito usaria um caminho Merkle de profundidade 11 (2.048 códigos) no lugar da árvore de 8 folhas: 4 hashes a mais, da ordem de mil restrições, ainda dentro do powers of tau de 2^14, com os mesmos 5 sinais públicos. O contrato montaria essa árvore em lotes, como o cadastro: de uma vez só, custaria uns 2,5 bilhões de instruções, seis vezes o limite de uma transação (cerca de 1,2 M por hash, pela abertura da v3 contra a da v2 em [`docs/METRICS.md`](docs/METRICS.md)). Exige circuito, chaves e grafo novos.
- **Diante do órgão, o anonimato de um saque é o das famílias elegíveis da campanha**, não o cadastro inteiro: ele registra os atributos de cada família e escolhe os critérios, e critérios estreitos encolhem o conjunto. Para quem só vê a rede, os critérios públicos já dizem de onde é e quanto ganha, no máximo, quem sacou (numa campanha de um município só, o saque revela o município), e o teto diz quantas famílias se encaixam.
- **O cadastro só cresce:** não há remoção nem correção de folha. Uma folha com renda ou endereço antigos continua valendo em toda campanha aberta depois.
- **O órgão responde pela verdade dos atributos e do teto:** a prova mostra que o município e a renda registrados se encaixam nos critérios, não que são verdadeiros, e o contrato não consegue conferir que o teto é o número de elegíveis (só que não passa do cadastro da abertura).
- **O órgão decide quem entra no cadastro** (e poderia cadastrar folhas dele), escolhe o prazo, pode encerrar uma campanha antes dele (as famílias que não sacaram ficam sem saque) e, depois do prazo, recebe a sobra no endereço que escolher, sem devolução proporcional aos doadores. É também admin do token de teste.
- **Metadados:** IP e horário ficam com o relayer e com o nó RPC que a família consulta; para gastar, a carteira nova precisa virar uma conta (reserva em XLM), e quem a cria fica ligado a ela. Doações são públicas.
- **Capacidade e validade:** até 65.536 famílias no cadastro; na testnet, exercitado com 142, e os lotes de 32 usaram cerca de 10% do limite de instruções de uma transação. A renovação de TTL do `orgao:extend` cobre contratos, árvore, páginas do cadastro, campanhas e saldo, mas não as marcas de folha cadastrada nem os nullifiers gastos (120 dias; arquivados, não são apagados).
- **Campanhas em sequência:** o contrato não tem contador de campanhas; o `verify-root`, o site e os scripts leem de 1 em diante e param no primeiro id que falta, então uma campanha aberta fora da sequência por `ctg invoke` direto não seria vista.
- **O aid da v3 na testnet é só de demonstração**, por causa das credenciais públicas do [site](#site-de-demonstração); na campanha 4, as 10 famílias elegíveis com segredo privado ficam escondidas só entre elas. Um uso real teria um aid próprio, sem credenciais publicadas; os scripts recusam abrir campanha com folhas públicas na raiz sem `--demonstracao`.
- **O verifier ainda expõe `verify_proof`, do template do Caatinga, que aceita a VK de quem chama** (`contracts/verifier/src/lib.rs:44`): só `verify_proof_embedded`, a que o aid usa, tem significado para o Mandacaru, e uma integração de terceiros não deve usar a outra. A próxima implantação remove a função.
- **Uma fraude da demo ligou duas carteiras a uma família sintética**, na primeira implantação da v3 (seção 0 do modelo de ameaças); as fraudes agora usam famílias reservadas, que nunca sacam.
- **Testnet apenas, sem auditoria.**

## Estrutura

```text
circuits/claim/      circuito do saque (Poseidon255 vendorizado, Merkle, critérios, bits)
circuits/hash2/      circuito auxiliar: o mesmo Poseidon usado pelos scripts
ceremony/            powers of tau final da cerimônia MPC (fase 1)
contracts/aid/       cadastro único, campanhas com critérios, saldo e prazo, nullifiers e pagamento
contracts/verifier/  verificador Groth16 do Caatinga com a VK embutida, sem admin e sem upgrade
contracts/token/     BRLt (SEP-41)
scripts/             órgão, família, doador, relayer, ataques e verificações
scripts/lib/shared/  a parte pura das bibliotecas, usada pelos scripts e pelo site
web/                 site de demonstração (Vite), no GitHub Pages
.artifacts/zk/       chaves do circuito: claim/ (v3 e site) e claim-v2/
tests/               testes de circuito e dos scripts, vetores compartilhados com o Rust
docs/                detalhe deste README, modelo de ameaças, transações e evidências
caatinga.config.ts   grafo dos contratos
caatinga.artifacts.json  contratos implantados na testnet
```

## Licença

MIT ([`LICENSE`](LICENSE)). Código de terceiros e licenças em [`THIRD_PARTY.md`](THIRD_PARTY.md).

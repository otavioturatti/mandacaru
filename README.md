# Mandacaru

**Auxílio emergencial pago pela blockchain sem expor quem recebeu.** Cada família cadastrada saca uma vez, para uma carteira nova, com uma prova de conhecimento zero; um intermediário envia a transação e não consegue desviar o dinheiro; qualquer pessoa confere os totais. Feito com o [Caatinga](https://github.com/Dione-b/caatinga) na testnet da Stellar.

> **English summary.** Mandacaru is a private, one-time aid disbursement on Stellar (Soroban). An agency enrolls families by publishing only Poseidon commitments on-chain. Each family later proves, with a Groth16 proof over BLS12-381 (Circom, built and verified with Caatinga), that it owns one of the enrolled commitments, without revealing which one. The proof binds a per-campaign nullifier (one claim per family per campaign) and the recipient address, so a relayer can submit the claim for the family but cannot redirect the funds. The payout goes to a brand-new wallet that never touched the ledger. Totals stay public and auditable. Everything is deployed on testnet as a three-contract Caatinga graph (`token`, `verifier` with embedded VK, `aid`), with a valid anonymous claim, attacks rejected by the contract (in RPC simulation, and as FAILED transactions recorded on the ledger with both a well-formed forged proof and a malformed one), a CI that checks the compiled WASM byte-for-byte against the code the testnet actually runs, and a test that links the published circuit to the deployed verification key (r1cs + versioned powers of tau, then zkey, then VK, then the VK embedded in the verifier). Docs: [threat model](docs/THREAT_MODEL.md), [testnet transactions](docs/DEMO_TXS.md), [metrics](docs/METRICS.md), [friction log](docs/FRICTION_LOG.md).

**Vídeo da demo (menos de 3 min):** _link entra aqui no envio_

## O problema

A Stellar já é usada para distribuir ajuda humanitária: o ACNUR pagou ajuda a deslocados na Ucrânia pela rede, e a Stellar Development Foundation oferece o Stellar Aid Assist para isso. O argumento é a rastreabilidade: todo pagamento fica público. Só que, numa blockchain pública, rastrear o dinheiro é rastrear a família. Qualquer pessoa vê quem recebeu, quanto, e tudo o que for feito depois com aquela carteira. Para uma família vulnerável, isso é convite para golpista e agiota.

No Brasil, o caso é concreto: o Garantia-Safra paga agricultores do semiárido que perdem metade da safra ou mais por seca ou excesso de chuva, e as enchentes do Rio Grande do Sul em 2024 exigiram pagamentos emergenciais em massa. Vários programas já publicam a lista de beneficiários; o problema da rede pública é outro: ligar cada família à carteira que recebeu e a tudo o que ela gastar depois. O Mandacaru mostra como pagar numa rede pública sem criar essa ligação.

## Como funciona

```mermaid
sequenceDiagram
    participant F as Família
    participant O as Órgão (orgao)
    participant R as Relayer (relayer)
    participant A as Contrato aid
    participant V as Contrato verifier
    participant T as Token BRLt
    F->>O: 1. compromisso = Poseidon(nullifierKey, secret)
    O->>A: 2. enroll(compromissos), open_campaign(raiz, 500 BRLt)
    O->>T: 3. mint para o aid (pool)
    Note over F: 4. gera carteira nova e a prova:<br/>"estou na lista, este é meu nullifier<br/>desta campanha, pague esta carteira"
    F->>R: 5. pacote (campanha, destinatário, nullifier, prova)
    R->>A: 6. claim(...) sem assinatura da família
    A->>V: 7. verify_proof_embedded(prova, sinais recalculados)
    A->>T: 8. transfer 500 BRLt para a carteira nova
    Note over A: Qualquer um lê stats, is_spent<br/>e recalcula a raiz (verify-root)
```

1. **Cadastro.** A família gera dois segredos e entrega ao órgão só o compromisso (um hash). O órgão nunca vê os segredos.
2. **Abertura.** O órgão publica todos os compromissos no contrato `aid`, monta a árvore Merkle, publica a raiz e deposita o dinheiro. Qualquer pessoa recalcula a raiz a partir dos compromissos publicados (`npm run verify-root`).
3. **Saque.** A família cria uma carteira nova e gera uma prova que diz: "conheço os segredos de um dos compromissos da lista, este é o meu nullifier desta campanha, e o dinheiro vai para esta carteira". A prova não diz qual compromisso.
4. **Envio.** Um intermediário (relayer) envia a transação e paga a taxa, para a conta da família não aparecer. Ele não consegue trocar o destinatário: o endereço está amarrado na prova.
5. **Pagamento.** O contrato recalcula os sinais públicos (raiz guardada, escopo da campanha, hash do destinatário), confere a prova no verifier, marca o nullifier como gasto e paga 500 BRLt na carteira nova, que nunca existiu antes na rede.
6. **Auditoria.** `stats` mostra cadastrados, saques e total pago; `is_spent` mostra se um nullifier já sacou. Ninguém, nem o órgão, liga um saque a uma família.

### O circuito `claim`

`circuits/claim/main.circom`, 4.299 restrições, árvore de profundidade 16 (até 65.536 folhas):

| Sinal | Tipo | O que é |
|---|---|---|
| `nullifierKey`, `secret` | privado | Os dois segredos da família |
| `pathSiblings[16]`, `leafIndex` | privado | Caminho Merkle até a raiz |
| `nullifierHash` | público (saída) | `Poseidon255(nullifierKey, scope)`: único por família e campanha |
| `root` | público | Raiz da lista; o contrato usa a que ele guardou |
| `scope` | público | `sha256(endereço do aid ‖ campaign_id)` truncado a 248 bits; separa campanhas |
| `recipientHash` | público | `sha256(XDR do destinatário)` truncado a 248 bits; amarra o destinatário |

O Poseidon255 sobre o campo do BLS12-381 foi copiado sem alteração de `ymcrcat/soroban-privacy-pools` (MIT, ver [`THIRD_PARTY.md`](THIRD_PARTY.md)) e conferido contra 6 vetores da implementação oficial `soroban-poseidon`. A árvore Merkle é nossa; a decomposição em bits segue o padrão Num2Bits do circomlib, reescrita.

### Os contratos (grafo do Caatinga)

| Contrato | O que faz |
|---|---|
| `token` | BRLt, token SEP-41 de teste ("Real de Teste", 7 casas). Credita qualquer endereço sem trustline e sem a conta existir, por isso a carteira nova recebe sem ter sido criada. |
| `verifier` | O verificador Groth16 do template do Caatinga (sem alteração, MIT), com a chave de verificação do `claim` embutida (`ctg zk build claim --embed-vk`). |
| `aid` | Campanhas, lista de compromissos, nullifiers e pagamento. Recebe os endereços do `verifier` e do `token` no construtor, pelos `deployArgs` do `caatinga.config.ts`. |

O `claim` do `aid` confere, nesta ordem: campanha aberta; `nullifier < R` (defesa contra a issue #339 do Caatinga); nullifier ainda não gasto; prova válida com os sinais recalculados pelo próprio contrato. Só então grava o nullifier e transfere. Erros: `CampaignNotFound` (1), `CampaignClosed` (2), `CampaignExists` (3), `EnrollmentFrozen` (4), `NonCanonicalNullifier` (5), `NonCanonicalRoot` (6), `AlreadyClaimed` (7), `InvalidProof` (8), `InvalidAmount` (9), `NonCanonicalCommitment` (10), `EnrollmentFull` (11).

## Demo na testnet

Tudo com link para o stellar.expert em [`docs/DEMO_TXS.md`](docs/DEMO_TXS.md):

- Grafo implantado por `npx ctg deploy --network testnet --source orgao`: token `CAN5WIAW...GLLC`, verifier `CBGZS5JA...FHPX`, aid `CCJXDVSJ...I4PL`.
- Campanha 1 com 64 famílias sintéticas, raiz conferida pelo `verify-root`.
- Primeiro saque: a família 7 provou em 1,4 s e o relayer enviou o saque para `GCN72WLV...QYG3`, uma carteira criada na hora ([`208631bf...`](https://stellar.expert/explorer/testnet/tx/208631bf2bf47f3ebd78635f129b14b9fbace14e505210c6823c8aabb55126f7)).
- Ataques recusados pelo contrato na simulação (nada é enviado nem cobrado): prova forjada (#8), relayer trocando o destinatário (#8), replay (#7), `nullifier + R` (#5), pelos scripts e pela CLI do Caatinga (`ctg invoke` entre dois `ctg read --expect`).
- Transações FAILED gravadas no ledger, enviadas sem simulação e recusadas durante a execução, com o nullifier continuando livre: com prova forjada bem formada (pontos válidos da curva, mas a equação do Groth16 não fecha; o verifier devolve falso e o aid responde #8) e com um ponto fora da curva (o host recusa e o aid responde #8).
- Contratos e dados da campanha renovados até cerca de junho de 2027 (`npm run orgao:extend`); sem isso, o verifier seria arquivado em 7 dias.

## Rodar do zero (Ubuntu 24.04, x86_64)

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

Os contratos em `caatinga.artifacts.json` têm o nosso órgão como admin, então para cadastrar famílias você implanta o seu (o `orgao:setup` recusa rodar com uma identidade que não seja a admin do aid). As chaves do circuito (`.artifacts/zk/claim/`), o powers of tau (`ceremony/`) e a VK embutida no verifier estão versionados: **não rode `ctg zk build`**, ou as chaves mudam e a prova deixa de bater com o verifier que você implantar sem recompilar.

```bash
stellar keys generate orgao --network testnet --fund
stellar keys generate relayer --network testnet --fund
npx ctg deploy --network testnet --source orgao --force   # grafo token + verifier + aid
npx ctg smoke --network testnet --source relayer
```

### 4. Campanha, saque e ataques

```bash
npm run orgao:setup                  # 64 famílias sintéticas, campanha 1, pool de 32.000 BRLt
npm run verify-root                  # recalcula a raiz a partir dos compromissos publicados
npm run familia:prove -- --family 3  # carteira nova + prova; imprime o caminho do pacote
npm run relayer:submit -- .secrets/claims/campanha-1-<prefixo>.json
npm run orgao:extend                 # renova o TTL dos contratos e da campanha (o verifier nasce com 7 dias)

npm run attack:tampered        # prova forjada: InvalidProof (#8)
npm run attack:swap-recipient  # relayer troca o destinatário: InvalidProof (#8)
npm run attack:replay          # saque repetido: AlreadyClaimed (#7)
npm run attack:alias           # nullifier + R: NonCanonicalNullifier (#5)
npm run attack:failed-tx       # prova forjada enviada sem simulação: transação FAILED no ledger
npm run attack:cli -- <pacote já sacado> <pacote ainda não sacado>   # os mesmos ataques por ctg invoke + ctg read --expect
```

No `attack:cli`, o pacote já sacado é o do `relayer:submit`; o ainda não sacado é qualquer outro arquivo de `.secrets/claims/` de uma família que não sacou (o `attack:tampered` e o `attack:failed-tx` geram um). O script confere os dois estados antes de atacar.

Os segredos das famílias, os pacotes de saque e as carteiras novas ficam em `.secrets/` (fora do git, arquivos legíveis só pelo dono). Na demo, um único script gera os segredos das 64 famílias; no uso real, cada família gera os seus no próprio celular (ver o modelo de ameaças, seção 5).

## Testes

| Onde | O que cobre |
|---|---|
| `tests/circuit/claim.test.ts` | Família válida gera o nullifier esperado; o gerador de witness honesto falha com irmão errado, chave errada, raiz errada, índice fora da árvore e índice de outra folha; ordem dos sinais públicos lida do `.sym` |
| `tests/circuit/r1cs.test.ts` | O próprio sistema de restrições (`main.r1cs`): o witness honesto satisfaz as 4.299 restrições, há 16 restrições booleanas, um bit do índice valendo 2 viola uma delas, e `recipientHash` está restrito |
| `tests/circuit/keys.test.ts` | `main.r1cs` + powers of tau versionado geram a zkey (`snarkjs zkey verify`), a zkey exporta a `verification_key.json`, e o `vk.rs` do verifier tem os mesmos bytes |
| circomspect 0.9.0 (análise estática) | Dois avisos, ambos esperados e explicados no modelo de ameaças ([`docs/evidencias/circomspect.log`](docs/evidencias/circomspect.log)) |
| `tests/lib/*.test.ts` | Poseidon do circuito contra 6 vetores oficiais; codificação de escopo e destinatário contra os vetores de `encoding.json` (de onde sai o `test_fixtures.rs` do Rust); árvore; pacote de saque sem segredos; pasta temporária dos segredos da prova; chaves cujo TTL o órgão renova; conferência do WASM; financiamento do pool |
| `contracts/aid/src/test.rs` (21 testes) | Prova real do snarkjs verificada pelo WASM real do verifier: saque válido paga e marca o nullifier; prova forjada, bytes corrompidos, destinatário trocado, replay, `nullifier + R`, outra raiz, campanha fechada ou inexistente, pool sem saldo (reverte e o nullifier continua livre), cadastro congelado depois da abertura, limite de 1.024 cadastros, só a admin administra (a recusa vem da autorização do host) |
| `contracts/token`, `contracts/verifier` | 6 testes cada |
| GitHub Actions (`.github/workflows/ci.yml`) | Recompila o circuito e confere byte a byte `main.r1cs`, `main.wasm` e `main.sym`; vitest (com a ligação r1cs, ptau, zkey, VK e `vk.rs`), typecheck e shellcheck; `cargo test`; `ctg build` e confere os três WASM contra o registrado e contra o código que a testnet executa; testes do aid contra esses mesmos WASM. Actions fixadas por SHA, sem nenhuma chave no CI. |

## Uso do Caatinga

O projeto nasceu de `ctg zk init --minimal` e usa o Caatinga de ponta a ponta: `ctg zk build --embed-vk`, `ctg estimate verify`, `ctg zk prove` e a API `proveCircuit`/`serializeProof`, `ctg zk invoke`, grafo com `dependsOn` e `deployArgs` (`${contracts.<nome>.contractId}`, `${source.address}`), `ctg build`, `ctg deploy`, `postDeployRead`, `ctg smoke`, `ctg read --expect`, `ctg invoke`, `ctg inspect`, `ctg status` e `ctg doctor`. A lista completa, com os comandos que não usamos e por quê, os tempos e os custos medidos, está em [`docs/METRICS.md`](docs/METRICS.md). Os atritos, com horário e tempo perdido, estão em [`docs/FRICTION_LOG.md`](docs/FRICTION_LOG.md).

## O que já existe e o que é novo

| Trabalho | Relação com o Mandacaru |
|---|---|
| Post "Prototyping Privacy Pools on Stellar", publicado no blog da Stellar por Yan Michalevsky | Mesmo núcleo (árvore Merkle e nullifier em Soroban). O post diz: "The Zero-Knowledge proof must include the recipient address. This is not yet implemented in main.circom." |
| [`ymcrcat/soroban-privacy-pools`](https://github.com/ymcrcat/soroban-privacy-pools) (MIT), o código do post | Origem do Poseidon255 em Circom que usamos. O circuito deles não amarra o destinatário; o contrato exige a assinatura de quem recebe (`to.require_auth()`), então o destinatário precisa existir e assinar. A árvore é calculada no próprio contrato, o que é mais forte que o nosso `open_campaign` (ver modelo de ameaças). |
| [Stellar Private Payments](https://github.com/NethermindEth/stellar-private-payments) (Nethermind, developer preview publicado pela Stellar) | Pool privado na testnet com Groth16, que amarra o destinatário na prova (pelo `extDataHash`). É um pool de depósitos e saques; o Mandacaru não é um pool. |
| Tornado Cash, Semaphore | Origem do padrão compromisso + nullifier + amarração do destinatário, em outras redes. |

O que o Mandacaru acrescenta:

- **Desembolso de mão única para uma lista fechada, com as contas abertas.** Não há depósito de usuários: o órgão financia, as famílias da lista sacam uma vez por campanha, e qualquer pessoa confere quantas sacaram e quanto saiu. Não é um pool nem um misturador.
- **Saque sem assinatura nenhuma, para uma carteira que ainda não existe.** O destinatário vai amarrado na prova e o contrato calcula o hash a partir do endereço da chamada, então o relayer (ou quem copiar a transação) não consegue desviar, e a família não precisa de conta nem de XLM. A amarração é um padrão conhecido (Tornado Cash, Stellar Private Payments); a peça que faltava no protótipo do blog da Stellar.
- **Lista publicada e auditável** pelo `verify-root` (a raiz não é calculada pelo contrato; ver modelo de ameaças), com escopo do nullifier por contrato e por campanha.
- **Defesa da issue #339 na aplicação** (`nullifier < R`), testada e demonstrada na testnet.
- **Ligação auditável entre o circuito e o verifier implantado**: r1cs e powers of tau versionados geram a zkey, a zkey gera a VK, a VK é a embutida no verifier, e o WASM implantado é reproduzível byte a byte e conferido contra a rede no CI. Tudo construído com o Caatinga.
- **O caso de uso brasileiro**: auxílio de seca no semiárido, o bioma que dá nome ao hackathon.

## Por que conhecimento zero, e por que on-chain

Sem a prova, há duas saídas ruins. Pagar direto na carteira conhecida de cada família expõe a lista de beneficiários e tudo o que cada uma faz com o dinheiro. Pagar fora da cadeia volta a exigir confiar no órgão para dizer quem recebeu e quanto. A prova de conhecimento zero separa as duas coisas: a regra (só quem está na lista, uma vez só, para a carteira que escolher) é verificada por todos, e a identidade de quem sacou não é revelada para ninguém.

A blockchain é o que torna a regra pública: o contrato guarda a lista e os nullifiers gastos, e qualquer doador ou auditor confere os totais sem pedir planilha ao órgão. O token SEP-41 permite pagar uma carteira que nunca existiu, e o relayer permite que a família saque sem ter conta nem XLM.

## Limitações

Resumo; o detalhe está em [`docs/THREAT_MODEL.md`](docs/THREAT_MODEL.md):

- Cerimônia de desenvolvimento de uma parte só (`dev-single-party`): quem a rodou poderia forjar provas. Produção exigiria cerimônia multipartes.
- O órgão decide quem entra na lista, publica a raiz sem o contrato conferir (o `verify-root` confere fora), é admin do verifier (que tem `upgrade`) e do token de teste, e pode encerrar uma campanha a qualquer momento. O pool é um saldo único para todas as campanhas.
- O anonimato é do tamanho da lista; IP e horário ficam com o relayer e com o nó RPC que a família consulta; para gastar, a carteira nova precisa virar uma conta (reserva em XLM), e quem a cria fica ligado a ela.
- Até 1.024 famílias por campanha nesta versão. Testnet apenas, sem auditoria.

## Estrutura

```text
circuits/claim/      circuito do saque (Poseidon255 vendorizado, Merkle, bits)
circuits/hash2/      circuito auxiliar: o mesmo Poseidon usado pelos scripts
ceremony/            powers of tau (dev, uma parte) de onde saiu a chave do circuito
contracts/aid/       campanhas, nullifiers e pagamento
contracts/verifier/  verificador Groth16 do Caatinga com a VK embutida
contracts/token/     BRLt (SEP-41)
scripts/             órgão, família, relayer, ataques e verificações
tests/               testes de circuito e dos scripts, vetores compartilhados com o Rust
docs/                modelo de ameaças, métricas, friction log, transações e evidências
caatinga.config.ts   grafo dos contratos
caatinga.artifacts.json  contratos implantados na testnet
```

## Licença

MIT ([`LICENSE`](LICENSE)). Código de terceiros e licenças em [`THIRD_PARTY.md`](THIRD_PARTY.md).

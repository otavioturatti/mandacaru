# Mandacaru

**Auxílio emergencial pago pela blockchain sem expor quem recebeu.** Cada família cadastrada saca uma vez, para uma carteira nova, com uma prova de conhecimento zero; um intermediário envia a transação e não consegue desviar o dinheiro; qualquer pessoa confere os totais. Feito com o [Caatinga](https://github.com/Dione-b/caatinga) na testnet da Stellar.

> **For judges (English, 2 minutes).** Mandacaru pays emergency aid on Stellar without linking each payment to a family. Enrolled families claim once per campaign, to a fresh wallet, with a Groth16 proof (Circom, BLS12-381) that they belong to the published list; a relayer submits the claim but cannot redirect it; totals stay public.
>
> - **Valid proof accepted on-chain:** claim [`208631bf...`](https://stellar.expert/explorer/testnet/tx/208631bf2bf47f3ebd78635f129b14b9fbace14e505210c6823c8aabb55126f7), relayer pays a wallet created on the spot.
> - **Invalid proof rejected on-chain:** FAILED transaction [`01a329b9...`](https://stellar.expert/explorer/testnet/tx/01a329b91e1cd8f5fe5dd36627e1e9eb491f235461bbee40a71ec378f92e7a14), a well-formed forged proof rejected with `InvalidProof` (#8); the nullifier stays unspent. Every link is in [`docs/DEMO_TXS.md`](docs/DEMO_TXS.md).
> - **Built with Caatinga:** `ctg zk init --minimal`, `ctg zk build claim --embed-vk`, `ctg deploy` of a three-contract graph ([token](https://stellar.expert/explorer/testnet/contract/CAN5WIAWCNRDEWHGIYPDM7TU66NA4XFPE3EL5J3PEYS5TNOFAPRWGLLC), [verifier](https://stellar.expert/explorer/testnet/contract/CBGZS5JAICM5FO3F5K3YZYVX5LIRDEKNXSW2XYW3RQTZ5IKGURG5FHPX), [aid](https://stellar.expert/explorer/testnet/contract/CCJXDVSJ3IV2H5JAFEIB3QEPV3NWIDWBP2R5R7FEWXMTOUHKAR7LI4PL)), `ctg smoke` (two reads ask the deployed verifier to check a real proof: `true` as is, `false` with the recipient hash changed), `ctg regression` and `ctg ci run` on every push to main and every pull request, with a throwaway friendbot identity, `ctg zk invoke`, `ctg read --expect`, `ctg invoke` (attacks, and a valid claim submitted with `ctg invoke` alone, [`e3b75a01...`](https://stellar.expert/explorer/testnet/tx/e3b75a01b20c6bc6952ae56b6fab8d36b6c408d2b4fef9d22590a7357f304eec)), `ctg inspect`, `ctg status`, `ctg doctor`.
> - **Check it without trusting us:** `npm ci && npm test` (circuit, scripts and the three contracts), then `npm run check:wasm`, no key needed: the WASM you compile is byte-for-byte what testnet runs, and the deployed `aid` calls exactly that verifier and token ([evidence](docs/evidencias/check-wasm-testnet.log)).
> - **Replay the demo:** after deploying your own graph and running `npm run orgao:setup` (steps 3 and 4 of "Rodar do zero"), `npm run demo -- --pause 7` replays what the video shows; the agency and relayer keys of the graph linked above stay with the author.
> - **What is new compared with other ZK aid projects on Stellar** ([prior art](#o-que-já-existe-e-o-que-é-novo)): the family signs nothing and is paid to a wallet that does not exist yet, with the recipient bound in the proof so the relayer cannot redirect it; the nullifier scope joins the contract address and the campaign; the aid rejects `nullifier >= R` (Caatinga issue #339); and the chain from circuit to deployed WASM is checkable (`check:wasm`, and `ctg smoke` with a real proof on every CI run).
> - **Limits, stated:** single-party dev ceremony, the agency publishes the root and decides enrollment, the anonymity set is the size of the list. See the [threat model](docs/THREAT_MODEL.md), which opens with an English summary.
> - **Notes:** docs and video narration are in Portuguese; the [friction log](docs/FRICTION_LOG.md) opens with a summary for Caatinga maintainers in English; from it we sent a fix with tests ([PR #383](https://github.com/Dione-b/caatinga/pull/383), `ctg smoke` without `--source`), reported [#384](https://github.com/Dione-b/caatinga/issues/384) and added our TTL numbers to [#359](https://github.com/Dione-b/caatinga/issues/359#issuecomment-7441953389). In [`docs/doctor-last.txt`](docs/doctor-last.txt) the three ✗ are frontend bindings, expected in a project without a frontend; [`docs/doctor-first.txt`](docs/doctor-first.txt) ends in "blocked" because it ran before the project existed.

**Vídeo da demo (menos de 3 min):** _link entra aqui no envio_

### Onde conferir cada requisito da trilha

| Requisito | Onde |
|---|---|
| Circuito, verificador e scripts de prova | `circuits/claim/`, `contracts/verifier/`, `scripts/` (a prova sai de `scripts/lib/proof.ts`) |
| `ctg zk init` e `ctg zk build` | Commit `7736cd7` (projeto criado pelo `ctg zk init --minimal`); `contracts/verifier/src/vk.rs`, gerado pelo `ctg zk build claim --embed-vk`; [`docs/evidencias/ctg-status-testnet.log`](docs/evidencias/ctg-status-testnet.log) |
| Circuito original | `circuits/claim/main.circom`, `merkle_proof.circom`, `bits.circom` (o Poseidon é de terceiros, ver [`THIRD_PARTY.md`](THIRD_PARTY.md)) |
| Verificador implantado na testnet pelo Caatinga | `caatinga.artifacts.json`; [`docs/evidencias/deploy-testnet.log`](docs/evidencias/deploy-testnet.log); [`docs/evidencias/check-wasm-testnet.log`](docs/evidencias/check-wasm-testnet.log) (o código na rede é o deste repositório) |
| Prova válida aceita e prova inválida recusada on-chain | Saque válido [`208631bf...`](https://stellar.expert/explorer/testnet/tx/208631bf2bf47f3ebd78635f129b14b9fbace14e505210c6823c8aabb55126f7); prova forjada recusada numa transação FAILED [`01a329b9...`](https://stellar.expert/explorer/testnet/tx/01a329b91e1cd8f5fe5dd36627e1e9eb491f235461bbee40a71ec378f92e7a14); todos os links em [`docs/DEMO_TXS.md`](docs/DEMO_TXS.md) |
| Teste automatizado de rejeição | `contracts/aid/src/test.rs` (prova real contra o WASM real do verifier), `tests/circuit/`, CI no GitHub Actions; a cada push na `main` e em cada pull request, o `ctg smoke` do CI pede ao verifier implantado na testnet que verifique uma prova real (`true`) e a mesma prova com o destinatário trocado (`false`) |
| Instruções reproduzíveis | Seção "Rodar do zero", abaixo; [`docs/evidencias/clone-limpo.log`](docs/evidencias/clone-limpo.log) (clone do commit `6505ec9`; o que mudou depois roda no CI a cada push na `main` e em cada pull request) |
| Modelo de ameaças, friction log, métricas | [`docs/THREAT_MODEL.md`](docs/THREAT_MODEL.md), [`docs/FRICTION_LOG.md`](docs/FRICTION_LOG.md), [`docs/METRICS.md`](docs/METRICS.md) |
| `caatinga.config.ts`, `caatinga.artifacts.json` | Raiz do repositório |
| Saídas do `ctg doctor` | [`docs/doctor-first.txt`](docs/doctor-first.txt), [`docs/doctor-last.txt`](docs/doctor-last.txt) |
| Nenhuma chave no repositório | `.secrets/` fica fora do git; o CI cria uma identidade descartável na testnet a cada execução (friendbot) e não usa nenhuma chave do projeto |

## O problema

A Stellar já é usada para distribuir ajuda humanitária: o ACNUR pagou ajuda a deslocados na Ucrânia pela rede, e a Stellar Development Foundation oferece o Stellar Aid Assist e a [Stellar Disbursement Platform](https://developers.stellar.org/platforms/stellar-disbursement-platform), que guarda os dados pessoais fora da cadeia, mas paga cada beneficiário numa carteira, com o pagamento registrado na rede. O argumento é a rastreabilidade: todo pagamento fica público. Só que, numa blockchain pública, rastrear o dinheiro é rastrear a família. Qualquer pessoa vê quem recebeu, quanto, e tudo o que for feito depois com aquela carteira. Para uma família vulnerável, isso é convite para golpista e agiota.

No Brasil, o caso é concreto: o Garantia-Safra paga agricultores do semiárido que perdem boa parte da safra por seca ou excesso de chuva, e as enchentes do Rio Grande do Sul em 2024 exigiram pagamentos emergenciais em massa. Vários programas já publicam a lista de beneficiários; o problema da rede pública é outro: ligar cada família à carteira que recebeu e a tudo o que ela gastar depois. O Mandacaru mostra como pagar numa rede pública sem criar essa ligação.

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
6. **Auditoria.** `stats` mostra cadastrados, saques e total pago; `is_spent` mostra se um nullifier já sacou. Pelos dados da rede, ninguém, nem o órgão, liga um saque a uma família; os limites (metadados de rede, compromissos fantasmas, quem gera os segredos) estão no [modelo de ameaças](docs/THREAT_MODEL.md), seções 4 e 5.

### O circuito `claim`

`circuits/claim/main.circom`, 4.299 restrições, árvore de profundidade 16 (até 65.536 folhas):

| Sinal | Tipo | O que é |
|---|---|---|
| `nullifierKey`, `secret` | privado | Os dois segredos da família |
| `pathSiblings[16]`, `leafIndex` | privado | Caminho Merkle até a raiz |
| `nullifierHash` | público (saída) | `Poseidon255(nullifierKey, scope)`: único por família e campanha |
| `root` | público | Raiz da lista; o contrato usa a que ele guardou |
| `scope` | público | `sha256(XDR(endereço do aid) ‖ campaign_id em u32 big-endian)` truncado a 248 bits; separa campanhas |
| `recipientHash` | público | `sha256(XDR do destinatário)` truncado a 248 bits; amarra o destinatário |

O Poseidon255 sobre o campo do BLS12-381 foi copiado sem alteração de `ymcrcat/soroban-privacy-pools` (MIT, ver [`THIRD_PARTY.md`](THIRD_PARTY.md)) e conferido contra 6 vetores da implementação oficial `soroban-poseidon`. A árvore Merkle é nossa; a decomposição em bits tem a mesma construção do Num2Bits do circomlib, escrita por nós com nomes próprios.

### Os contratos (grafo do Caatinga)

| Contrato | O que faz |
|---|---|
| `token` | BRLt, token SEP-41 de teste ("Real de Teste", 7 casas). Credita qualquer endereço sem trustline e sem a conta existir, por isso a carteira nova recebe sem ter sido criada. |
| `verifier` | O verificador Groth16 do template do Caatinga (sem alteração, MIT), com a chave de verificação do `claim` embutida (`ctg zk build claim --embed-vk`). |
| `aid` | Campanhas, lista de compromissos, nullifiers e pagamento. Recebe os endereços do `verifier` e do `token` no construtor, pelos `deployArgs` do `caatinga.config.ts`. |

O `claim` do `aid` confere, nesta ordem: campanha aberta; `nullifier < R` (defesa contra a issue #339 do Caatinga); nullifier ainda não gasto; prova válida com os sinais recalculados pelo próprio contrato. Só então grava o nullifier e transfere. Erros: `CampaignNotFound` (1), `CampaignClosed` (2), `CampaignExists` (3), `EnrollmentFrozen` (4), `NonCanonicalNullifier` (5), `NonCanonicalRoot` (6), `AlreadyClaimed` (7), `InvalidProof` (8), `InvalidAmount` (9), `NonCanonicalCommitment` (10), `EnrollmentFull` (11).

## Demo na testnet

As transações têm link para o stellar.expert em [`docs/DEMO_TXS.md`](docs/DEMO_TXS.md); os ataques recusados na simulação não viram transação, e a saída deles está em [`docs/evidencias/`](docs/evidencias/):

- Grafo implantado por `npx ctg deploy --network testnet --source orgao`: token `CAN5WIAW...GLLC`, verifier `CBGZS5JA...FHPX`, aid `CCJXDVSJ...I4PL`.
- Campanha 1 com 64 famílias sintéticas, raiz conferida pelo `verify-root`.
- Primeiro saque: a família 7 gerou a prova e o relayer enviou o saque para `GCN72WLV...QYG3`, uma carteira criada na hora ([`208631bf...`](https://stellar.expert/explorer/testnet/tx/208631bf2bf47f3ebd78635f129b14b9fbace14e505210c6823c8aabb55126f7)).
- Ataques recusados pelo contrato na simulação (nada é enviado nem cobrado): prova forjada (#8), relayer trocando o destinatário (#8), replay (#7), `nullifier + R` (#5), pelos scripts; os três últimos também pela CLI do Caatinga (`ctg invoke` entre dois `ctg read --expect`).
- Transações FAILED gravadas no ledger, enviadas sem simulação e recusadas durante a execução, com o nullifier continuando livre: com prova forjada bem formada (pontos válidos da curva, mas a equação do Groth16 não fecha; o verifier devolve falso e o aid responde #8) e com um ponto fora da curva (o host recusa e o aid responde #8).
- Contratos e dados da campanha renovados até cerca de junho de 2027 (`npm run orgao:extend`); sem isso, o verifier seria arquivado em 7 dias.

## Rodar do zero (Ubuntu 24.04, x86_64)

> Em macOS (sobretudo Apple Silicon), o Caatinga não baixa o circom: compile o circom 2.1.9 do código-fonte e aponte a variável `CIRCOM` para o binário, e instale a Stellar CLI 28 pelo `cargo`. A igualdade byte a byte do WASM com o da rede só foi conferida em Linux.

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

Os contratos em `caatinga.artifacts.json` têm o nosso órgão como admin, então para cadastrar famílias você implanta o seu (o `orgao:setup` recusa rodar com uma identidade que não seja a admin do aid). As chaves do circuito (`.artifacts/zk/claim/`), o powers of tau (`ceremony/`) e a VK embutida no verifier estão versionados: **não rode `ctg zk build`**, porque, como diz a [documentação de ZK do Caatinga](https://github.com/Dione-b/caatinga/blob/v3.14.1/docs/zk.md), ele "runs a fresh dev trusted setup every time": as chaves mudam e a prova deixa de bater com o verifier que você implantar sem recompilar.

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
npm run relayer:submit:ctg -- <pacote de outra família>   # o mesmo saque só com ctg invoke + ctg read --expect
npm run orgao:extend                 # renova o TTL dos contratos e da campanha (o verifier nasce com 7 dias)
npm run demo -- --pause 7            # o que o vídeo mostra: um saque e três fraudes, em cerca de 70 s

npm run attack:tampered        # prova forjada: InvalidProof (#8)
npm run attack:swap-recipient  # relayer troca o destinatário: InvalidProof (#8)
npm run attack:replay          # saque repetido: AlreadyClaimed (#7)
npm run attack:alias           # nullifier + R: NonCanonicalNullifier (#5)
npm run attack:failed-tx       # prova forjada enviada sem simulação: transação FAILED no ledger
npm run attack:cli -- <pacote já sacado> <pacote ainda não sacado>   # replay, nullifier + R e troca de destinatário por ctg invoke + ctg read --expect
```

No `attack:cli`, o pacote já sacado é o do `relayer:submit`; o ainda não sacado é qualquer outro arquivo de `.secrets/claims/` de uma família que não sacou (o `attack:tampered` e o `attack:failed-tx` geram um). O script confere os dois estados antes de atacar.

Os segredos das famílias, os pacotes de saque e as carteiras novas ficam em `.secrets/` (fora do git, arquivos legíveis só pelo dono). Na demo, um único script gera os segredos das 64 famílias; no uso real, cada família gera os seus no próprio celular (ver o modelo de ameaças, seção 5).

## Testes

| Onde | O que cobre |
|---|---|
| `tests/circuit/claim.test.ts` | Família válida gera o nullifier esperado; o gerador de witness honesto falha com irmão errado, chave errada, raiz errada, índice fora da árvore e índice de outra folha; ordem dos sinais públicos lida do `.sym` |
| `tests/circuit/r1cs.test.ts` | O próprio sistema de restrições (`main.r1cs`): o witness honesto satisfaz as 4.299 restrições, há 16 restrições booleanas, um bit do índice valendo 2 viola uma delas, `recipientHash` está restrito, e mudar só um dos quatro sinais públicos no witness honesto viola alguma restrição (condição necessária, não prova de unicidade) |
| `tests/circuit/keys.test.ts` | A zkey versionada deriva de `main.r1cs` e do powers of tau versionado (confirmado por `snarkjs zkey verify`), exporta a `verification_key.json` versionada, e o `vk.rs` do verifier tem os mesmos bytes |
| `tests/circuit/prove.test.ts` | Depois de uma prova real, nenhum witness (`.wtns`) e nenhum arquivo em `.artifacts/zk/claim/` com os segredos da família: o witness fica só na memória |
| circomspect 0.9.0 (análise estática, rodado à mão, fora do CI) | Dois avisos, ambos esperados e explicados no modelo de ameaças, e três notas informativas sobre aritmética de campo ([`docs/evidencias/circomspect.log`](docs/evidencias/circomspect.log)) |
| `tests/lib/*.test.ts` | Poseidon do circuito contra 6 vetores oficiais; codificação de escopo e destinatário contra os vetores de `encoding.json` (de onde sai o `test_fixtures.rs` do Rust); árvore; pacote de saque sem segredos; pasta temporária dos segredos da prova (inclusive um Ctrl+C ou SIGTERM de verdade num processo filho); chaves cujo TTL o órgão renova; conferência do WASM e das ligações do aid; financiamento do pool |
| `contracts/aid/src/test.rs` (28 testes) | Prova real do snarkjs verificada pelo WASM real do verifier: saque válido paga e marca o nullifier; prova forjada, bytes corrompidos, destinatário trocado, replay, `nullifier + R` (e um teste mostra que, na conversão para `Fr` que o aid faz, `n + R` vira o mesmo valor que `n` e o verifier real aceita a prova; por isso a checagem fica no aid), a mesma prova com outro nullifier, em outra campanha com a mesma lista ou em outro aid implantado, outra raiz, campanha fechada ou inexistente, pool sem saldo (reverte e o nullifier continua livre), cadastro congelado depois da abertura, limite de 1.024 cadastros, só a admin administra (a assinatura exigida é exatamente a da admin; sem ela, a recusa vem da autorização do host); o nullifier gasto fica no armazenamento persistente com prazo de 120 dias, e o saque publica o evento `Claimed` |
| `tests/smoke-config.test.ts` | A prova que o `ctg smoke` manda ao verifier implantado é a mesma de `test_fixtures.rs`, com os sinais na ordem do circuito, e a variante com o hash do destinatário + 1 espera `false` |
| `contracts/token`, `contracts/verifier` | 6 testes cada |
| GitHub Actions (`.github/workflows/ci.yml`) | Recompila o circuito e confere byte a byte `main.r1cs`, `main.wasm` e `main.sym`; vitest (com a ligação r1cs, ptau, zkey, VK e `vk.rs`), typecheck e shellcheck; `cargo test`; `ctg build` e confere os três WASM contra o registrado e contra o código que a testnet executa, e que o aid chama o verifier e o token conferidos; testes do aid contra esses mesmos WASM. Actions fixadas por SHA; nenhuma chave do projeto: o CI cria uma identidade descartável pelo friendbot e roda `ctg regression` e `ctg ci run` contra os contratos implantados. |

## Uso do Caatinga

O projeto nasceu de `ctg zk init --minimal` (commit `7736cd7`), e cada etapa passa pelo Caatinga:

| Etapa | Comando ou API do Caatinga | Onde ver |
|---|---|---|
| Do circuito ao verificador | `ctg zk build claim --embed-vk` compila o circuito, gera as chaves e embute a VK no verifier; `ctg estimate verify claim` estimou o custo da verificação (54,74M instruções), depois conferido contra o `claim` real na testnet | `contracts/verifier/src/vk.rs`; [`docs/METRICS.md`](docs/METRICS.md) |
| Prova da família | API `proveCircuit` e `serializeProof` do `@caatinga/zk`, com o input numa pasta temporária fora do repositório | `scripts/lib/proof.ts` |
| Verificação direta | `ctg zk invoke claim --embed-vk` (simulação): prova aceita, e recusada com `public.json` adulterado | [`docs/evidencias/smoke-e-zk-invoke-testnet.log`](docs/evidencias/smoke-e-zk-invoke-testnet.log); com o comando e a data: [`docs/evidencias/zk-invoke-testnet.log`](docs/evidencias/zk-invoke-testnet.log) |
| Deploy do grafo | `ctg build` e `ctg deploy`, com `dependsOn`, `deployArgs` (`${contracts.verifier.contractId}`, `${source.address}`) e `postDeployRead` | `caatinga.config.ts`; `caatinga.artifacts.json`; [`docs/evidencias/deploy-testnet.log`](docs/evidencias/deploy-testnet.log) |
| Conferência depois do deploy | `ctg smoke` com 6 leituras: os três contratos respondem, e o verifier implantado verifica uma prova real (`true`) e recusa a mesma prova com o hash do destinatário trocado (`false`); `ctg inspect`, `ctg status`, `ctg doctor` | [`docs/evidencias/ctg-smoke-zk-testnet.log`](docs/evidencias/ctg-smoke-zk-testnet.log); `docs/doctor-*.txt` |
| Saque e ataques pela CLI | `ctg invoke aid.claim` entre `ctg read --expect`: um saque válido ([`e3b75a01...`](https://stellar.expert/explorer/testnet/tx/e3b75a01b20c6bc6952ae56b6fab8d36b6c408d2b4fef9d22590a7357f304eec)) e três ataques recusados | [`docs/evidencias/saque-ctg-cli-testnet.log`](docs/evidencias/saque-ctg-cli-testnet.log); [`docs/evidencias/ataques-ctg-cli-testnet.log`](docs/evidencias/ataques-ctg-cli-testnet.log) |
| CI | A cada push na `main` e em cada pull request, `ctg regression` (build e smoke, sem deploy) e `ctg ci run` (doctor e smoke), com uma identidade descartável financiada pelo friendbot | `.github/workflows/ci.yml` |

Onde usamos o `@stellar/stellar-sdk` ou outra ferramenta, e por quê:

- **Scripts em Node** (`scripts/relayer/submit.ts`, `scripts/orgao/`, `scripts/demo.ts`, `scripts/verify-root.ts`, `scripts/attack/`): simulam e enviam transações no mesmo processo com o stellar-sdk, pelo cliente dinâmico (`contract.Client.from`, que lê a interface do contrato na rede) ou, no `orgao/extend.ts` e nos ataques de transação crua, pelo `TransactionBuilder`. Quem gera a prova é a família (`scripts/familia/prove.ts`; na demonstração, o `demo.ts`); o relayer recebe o pacote pronto. O mesmo saque também é enviado só com `ctg invoke aid.claim`, em `npm run relayer:submit:ctg`.
- **Renovação de prazo (TTL)**: o Caatinga não tem `ctg extend` (issue #359), então o `npm run orgao:extend` renova as entradas com o stellar-sdk.
- **Código implantado**: o `ctg inspect` compara o WASM local com o artefato, mas na rede só confere que a interface responde. O `npm run check:wasm` lê da testnet o hash do código de cada contrato e compara com o WASM compilado.
- **Circuito no CI**: o CI recompila o circuito com o mesmo binário do circom que o Caatinga fixa (2.1.9, mesmo SHA-256) e compara byte a byte com os artefatos versionados. Não roda `ctg zk build`, porque ele refaz a cerimônia de desenvolvimento a cada execução e geraria chaves diferentes das que o verifier implantado usa.

A lista completa, com os comandos que não usamos e por quê, os tempos e os custos medidos, está em [`docs/METRICS.md`](docs/METRICS.md). Os atritos, com horário e tempo perdido, estão em [`docs/FRICTION_LOG.md`](docs/FRICTION_LOG.md).

## O que já existe e o que é novo

O padrão não é novo: compromisso numa árvore, nullifier por rodada, destinatário amarrado na prova e relayer vêm do Tornado Cash e do Semaphore, já foram estudados para ajuda humanitária (EPFL e CICV em 2023, EthSystems em 2026) e aparecem em projetos de hackathon de auxílio com ZK na própria Stellar. A tabela diz o que cada um faz, conferido no código de cada repositório em 5/12/2026.

| Trabalho | Relação com o Mandacaru |
|---|---|
| Tornado Cash | Origem do padrão compromisso + nullifier + destinatário amarrado na prova (o quadrado do sinal) + relayer: saque sem assinatura para um endereço novo, no Ethereum. |
| Semaphore (PSE) e zkdrops (a16z) | Mesmo desenho de circuito: compromisso numa árvore de grupo, nullifier por escopo e uma mensagem pública amarrada; os zkdrops usam isso para um saque único de uma lista fechada. O Stealthdrop chega ao mesmo resultado provando, por assinatura dentro do circuito, a posse de um endereço da lista. |
| Wang, Lueks, Sukaitis, Graf Narbel e Troncoso, ["Not Yet Another Digital ID: Privacy-Preserving Humanitarian Aid Distribution"](https://arxiv.org/abs/2303.17343), IEEE S&P 2023 (EPFL e CICV) | A referência mais antiga que conhecemos para distribuir ajuda humanitária com privacidade e "uma vez por rodada", com requisitos levantados com o CICV. Sem blockchain: smartcard e celular. |
| [Resilient Disbursement Rails](https://ethsystems.org/writeups/resilient-disbursement-rails/) (EthSystems, antes IPTF na Ethereum Foundation, maio de 2026; [código](https://github.com/ethsystems/pocs/tree/master/pocs/private-payment/resilient-disbursement-rails)) | Desembolso humanitário na EVM com Noir: nullifier por rodada, contrato e cadeia; relay amarrado na prova; destino stealth derivado no circuito e pool blindado. É mais forte que o Mandacaru na saída: lá a carteira de destino não liga à pessoa nem na hora de gastar. Roda numa cadeia local de teste. |
| Post "Prototyping Privacy Pools on Stellar", publicado no blog da Stellar por Yan Michalevsky, e o código dele, [`ymcrcat/soroban-privacy-pools`](https://github.com/ymcrcat/soroban-privacy-pools) (MIT) | Mesmo núcleo em Soroban e origem do Poseidon255 em Circom que usamos. O post diz: "The Zero-Knowledge proof must include the recipient address. This is not yet implemented in main.circom." O contrato exige a assinatura de quem recebe (`to.require_auth()`). A árvore é calculada no próprio contrato, o que é mais forte que o nosso `open_campaign` (ver modelo de ameaças). |
| [Stellar Private Payments](https://github.com/NethermindEth/stellar-private-payments) (Nethermind, developer preview publicado pela Stellar) | Pool privado na testnet com Groth16, que amarra o destinatário na prova (pelo `extDataHash`). É um pool de depósitos e saques; o Mandacaru não é um pool. |
| Auxílio com ZK na Stellar, de hackathons de junho e julho de 2026: [AidOs](https://github.com/Kingnanaweb3/AidOs), [zk-aidshield](https://github.com/cyberrockng/zk-aidshield), [stellar-zk-aidpass](https://github.com/Carlys17/stellar-zk-aidpass), [attestless-aid](https://github.com/gabrielantonyxaviour/attestless-aid) | AidOs (Noir, BN254): carteira como entrada pública, saque sem assinatura, paga XLM; o nullifier não tem escopo de campanha no circuito. zk-aidshield (Circom, Groth16 BLS12-381): carteira e campanha amarradas, mas o saque exige a assinatura do beneficiário; tem revogação de emissor, expiração e governança, que o Mandacaru não tem. stellar-zk-aidpass (Circom, Groth16 BLS12-381): nullifier com escopo, sem destinatário na prova e sem pagamento. attestless-aid: só a especificação (Groth16 BN254, USDC), sem circuito nem contrato no repositório. |

O que este projeto entrega:

- **Saque sem assinatura nenhuma, para uma carteira escolhida na hora, que ainda não existe na rede.** O destinatário vai amarrado na prova e o contrato calcula o hash a partir do endereço da chamada, então o relayer (ou quem copiar a transação) não consegue desviar, e a família não precisa de conta nem de XLM. Isso vale para o BRLt, um token SEP-41; com uma stablecoin clássica pela SAC (USDC, BRZ), uma carteira G precisaria existir e ter trustline, e um endereço de contrato (C...) receberia sem isso.
- **Um auxílio público, não um pool:** lista fechada financiada pelo órgão, um saque por família em cada campanha, contas abertas (quantas sacaram e quanto saiu). O escopo do nullifier junta o endereço do contrato e a campanha, então o mesmo segredo dá números diferentes em cada campanha e em cada implantação.
- **Lista publicada e auditável** pelo `verify-root`, que também acusa mais saques que famílias cadastradas (a raiz não é calculada pelo contrato; ver modelo de ameaças).
- **Checagem `nullifier < R` no aid** (issue #339): os verificadores que o snarkjs gera para Solidity já recusam entradas fora do campo, mas o verificador do template do Caatinga não; por isso a checagem fica no aid, testada e demonstrada contra o contrato da testnet (em simulação).
- **Ligação conferível do circuito até o código na rede**: a zkey deriva do r1cs e do powers of tau versionados (confirmado por `snarkjs zkey verify`), a VK sai da zkey e é a embutida no verifier, o WASM implantado é reproduzível byte a byte, e o `check:wasm` confere contra a rede o código dos três contratos e que o aid chama esse verifier e esse token. Prova forjada recusada também como transação FAILED no ledger. Tudo construído com o Caatinga.
- **O caso de uso brasileiro**: auxílio de seca no semiárido, o bioma que dá nome ao hackathon.

## Por que conhecimento zero, e por que on-chain

Sem a prova, há duas saídas ruins. Pagar direto na carteira conhecida de cada família expõe a lista de beneficiários e tudo o que cada uma faz com o dinheiro. Pagar fora da cadeia volta a exigir confiar no órgão para dizer quem recebeu e quanto. A prova de conhecimento zero separa as duas coisas: a regra (só quem está na lista, uma vez só, para a carteira que escolher) é verificada por todos, e a prova não revela qual família sacou (os limites, como os metadados de rede, estão no modelo de ameaças, seção 5).

A blockchain é o que torna a regra pública: o contrato guarda a lista e os nullifiers gastos, e qualquer doador ou auditor confere os totais sem pedir planilha ao órgão. O token SEP-41 de teste permite pagar uma carteira que nunca existiu (com uma stablecoin clássica pela SAC, a carteira precisaria existir e ter trustline), e o relayer permite que a família saque sem ter conta nem XLM.

## Limitações

Resumo; o detalhe está em [`docs/THREAT_MODEL.md`](docs/THREAT_MODEL.md):

- Cerimônia de desenvolvimento de uma parte só (`dev-single-party`): quem a rodou poderia forjar provas. Produção exigiria cerimônia multipartes.
- O órgão decide quem entra na lista, publica a raiz sem o contrato conferir (o `verify-root` confere fora), é admin do verifier (que tem `upgrade`) e do token de teste, e pode encerrar uma campanha a qualquer momento. O pool é um saldo único para todas as campanhas.
- O anonimato é do tamanho da lista; IP e horário ficam com o relayer e com o nó RPC que a família consulta; para gastar, a carteira nova precisa virar uma conta (reserva em XLM), e quem a cria fica ligado a ela.
- Teto de 1.024 cadastros por campanha no contrato (testado com orçamento ilimitado; na testnet, exercitado com 64). Testnet apenas, sem auditoria.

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

# Métricas de uso do Caatinga

Medições feitas em 5/12/2026, numa VM Ubuntu 24.04 x86_64 (8 vCPU, 31 GB) no Google Cloud, contra a testnet da Stellar. Os horários estão em UTC. As fontes estão em `docs/setup-timing.log`, `docs/evidencias/` e no histórico do git.

## Versões

| Ferramenta | Versão |
|---|---|
| `@caatinga/cli`, `@caatinga/core`, `@caatinga/zk` | 3.14.1 |
| circom (baixado e conferido pelo próprio ctg) | 2.1.9 |
| snarkjs (instalado pelo ctg em `~/.caatinga/zk-tools`; a mesma versão é dependência de teste do projeto) | 0.7.5 |
| Stellar CLI | 28.0.0 (começamos com a 30.0.1 e fixamos a 28.0.0, a última testada pelo Caatinga; ver friction log) |
| `@stellar/stellar-sdk` | 16.0.1 (fixado; o range do template resolvia 16.4.1, que o doctor marca como não testada) |
| Node.js / npm | 22.23.5 / 10.9.9 |
| Rust | 1.100.1, alvo `wasm32v1-none` |
| `soroban-sdk` / `soroban-token-sdk` | 27.0.6 |
| `soroban-poseidon` (só para gerar os vetores de teste) | 27.0.0 |

Saídas do `ctg doctor`: [`doctor-first.txt`](doctor-first.txt) (primeira execução, antes de existir projeto) e [`doctor-last.txt`](doctor-last.txt) (no fim, com o projeto implantado).

## Tempo até o primeiro deploy

Do início da instalação (máquina Ubuntu vazia) até o primeiro `ctg deploy` na testnet: **cerca de 5 minutos**.

| Horário (UTC) | Etapa | Duração |
|---|---|---|
| 06:18:15 | início do setup (apt, Node 22, Rust, Stellar CLI, `@caatinga/cli`) | |
| 06:19:35 | ferramentas instaladas e identidade de testnet financiada | 1 min 20 s |
| 06:20:47 | `ctg zk init` (zk-starter de teste) | |
| 06:22:05 | `npm install` | 70 s |
| 06:22:15 | `ctg zk build main` (circuito de exemplo) | 10 s |
| 06:22:50 | `ctg build verifier` | 35 s |
| 06:23:16 | **`ctg deploy verifier` na testnet** | 15 s |
| 06:23:17 | `ctg zk prove main` | 1 s |
| 06:23:18 | `ctg zk invoke main` (prova aceita pelo verifier implantado, numa simulação no RPC: o `zk invoke` não cria transação) | 1 s |

As transações desse teste estão na conta da identidade [`alice`](https://stellar.expert/explorer/testnet/account/GBYYVBC24UDOZMEGWTGY54NDK4U6FXIDO24PQCYWVGT4A2GWQAWYA6H7): criação da conta às 06:19:33, upload do WASM às 06:23:08 e criação do verifier às 06:23:13 (horário do ledger, segundos antes do fim do comando). O projeto real começou depois, de um `ctg zk init --minimal` novo (commit `7736cd7`, 07:05 UTC). O grafo dos três contratos foi implantado às 07:41 UTC e o primeiro saque anônimo confirmado na testnet às 07:46 UTC.

**Template de partida:** no ensaio, o zk-starter; no projeto, `ctg zk init --minimal`, que usa o scaffold do verifier ZK (commit `7736cd7`). **Do primeiro comando do Caatinga no projeto ao deploy do grafo:** cerca de 36 minutos (07:05 a 07:41 UTC), com o circuito escrito nesse intervalo.

## O circuito e a verificação

| Medida | Valor | Fonte |
|---|---|---|
| Restrições do circuito `claim` (árvore de profundidade 16) | 4.299 | saída do circom |
| Sinais públicos | 4 (`nullifierHash`, `root`, `scope`, `recipientHash`) | `main.sym`, teste de ordem |
| Custo estimado da verificação | 54.740.000 instruções de CPU, 13,7% do teto de 400M; 294 KB de memória (0,7%) | `ctg estimate verify claim`, [`evidencias/estimate-verify-claim.txt`](evidencias/estimate-verify-claim.txt) |
| `claim` inteiro na testnet (verificação + cheques + transferência do token) | limite de 58.052.908 instruções declarado pela simulação (inclui a margem que a simulação acrescenta); taxa cobrada 674.153 stroops (0,067 XLM) | transação [`208631bf...`](https://stellar.expert/explorer/testnet/tx/208631bf2bf47f3ebd78635f129b14b9fbace14e505210c6823c8aabb55126f7), lida do Horizon |
| Taxa cobrada de uma transação FAILED (prova recusada na execução; igual para prova forjada e para ponto fora da curva) | 26.643 stroops (0,0027 XLM) | transação [`794aede8...`](https://stellar.expert/explorer/testnet/tx/794aede8fe1dd38f18ad8b5671d4be992a429ae04996ce3c21c3e835ec16ac54) |
| Tempo para gerar a prova (witness + Groth16, `familia:prove`) | 1,4 a 3,3 s | saída do script; 1,4 s no primeiro saque (família 7); 1,5 s no clone limpo ([`evidencias/clone-limpo.log`](evidencias/clone-limpo.log)); 3,3 s no primeiro clone limpo ([`evidencias/clone-limpo-antes-das-revisoes.log`](evidencias/clone-limpo-antes-das-revisoes.log)) |
| `ctg zk build claim --embed-vk` com o powers of tau já em cache | 22 s | medido numa cópia descartável do repositório |
| `ctg zk build claim --embed-vk` na primeira vez (gera o powers of tau do tamanho do circuito) | cerca de 4 min (254 s) | medido no build que gerou as chaves versionadas |
| Deploy do grafo `token` + `verifier` + `aid` com wire e leituras pós-deploy | 41 s (medido no terminal; no ledger, as transações vão de 07:40:23 a 07:40:53) | [`evidencias/deploy-testnet.log`](evidencias/deploy-testnet.log) |
| Renovar o TTL de 9 entradas (código e instância dos 3 contratos, lista, campanha, saldo do pool) por cerca de 180 dias | uma transação, 102,04 XLM de teste cobrados (1.020.449.448 stroops; a taxa máxima oferecida foi 117,36 XLM), quase tudo aluguel do código dos três contratos. Num grafo novo com o mesmo WASM (clone limpo), 1,0 XLM: as entradas de código são compartilhadas por hash e já estavam renovadas | [`evidencias/ttl-extend-testnet.log`](evidencias/ttl-extend-testnet.log) |
| `snarkjs zkey verify` (r1cs + ptau 2^14 contra a zkey), no teste `keys` | 18 s | saída do vitest |

A estimativa do Caatinga para 4 sinais (54,7M) e o limite declarado para o `claim` completo (58,1M, com a margem da simulação) ficam próximos: a diferença cobre o que o aid faz além da verificação (dois sha256, leituras e escritas de armazenamento e a transferência do token) e a margem.

## Tamanho dos contratos

WASM de release (`wasm32v1-none`), os mesmos arquivos cujo hash está em `caatinga.artifacts.json`:

| Contrato | Tamanho | Hash implantado |
|---|---|---|
| `token` | 7.038 bytes | `00d3a917...87d9` |
| `verifier` (com a VK embutida) | 8.175 bytes | `98d624e5...5429` |
| `aid` | 9.409 bytes | `24ff26fd...2d28` |

Esses bytes são reproduzíveis: num clone limpo, `npx ctg build` (1 min 28 s na VM) gera os três WASM com exatamente esses hashes, e o job `wasm-implantado` do CI faz o mesmo e confere com `npm run check:wasm`, que compara cada arquivo com o hash registrado e com o código que a própria testnet devolve para aquele contractId, e confere que o aid implantado chama esse verifier e esse token (saída em [`evidencias/check-wasm-testnet.log`](evidencias/check-wasm-testnet.log)). Um `cargo build` puro gera bytes diferentes (o `ctg build` passa pelo `stellar contract build`, que pós-processa o WASM), por isso a conferência usa o `ctg build`.

`ctg inspect <contrato> --network testnet` confirma, para os três, que o WASM local é o registrado no artefato e que o contrato responde na rede ([`evidencias/inspect-testnet.log`](evidencias/inspect-testnet.log)).

## Comandos do Caatinga usados

| Comando ou recurso | Onde entra |
|---|---|
| `ctg zk init --minimal` | Ponto de partida do projeto (commit `7736cd7`). O circuito `main` virou `claim`. |
| `ctg zk build claim --embed-vk` (`npm run zk:rebuild-keys-PERIGO`) | Compila o circuito, roda a cerimônia de dev e grava a VK em `contracts/verifier/src/vk.rs`. Rodado uma vez; o nome do script avisa que rodar de novo troca as chaves. |
| `ctg estimate verify claim` | Custo estimado da verificação com 4 sinais (54,74M instruções), conferido depois contra o `claim` real na testnet. |
| API `proveCircuit` e `serializeProof` do `@caatinga/zk` (o `ctg zk prove` de linha de comando só no zk-starter, às 06:23) | Prova da família (`scripts/lib/proof.ts`), com o input numa pasta temporária fora do repositório: o `ctg zk prove claim` lê `circuits/claim/input.json`, o que poria os segredos da família dentro do projeto. Serialização dos pontos no formato do host Soroban. |
| `ctg zk invoke claim --embed-vk` | Verificação direta no verifier implantado, em simulação no RPC (sem transação): prova aceita, e recusada com `public.json` adulterado ([`evidencias/smoke-e-zk-invoke-testnet.log`](evidencias/smoke-e-zk-invoke-testnet.log); com o comando e a data em [`evidencias/zk-invoke-testnet.log`](evidencias/zk-invoke-testnet.log)). |
| `caatinga.config.ts` com `dependsOn` e `deployArgs` | Grafo de três contratos: `token` e `verifier` primeiro, `aid` recebe `${contracts.verifier.contractId}`, `${contracts.token.contractId}` e `${source.address}`. |
| `ctg build` / `ctg deploy --network testnet --source orgao` | Build e deploy do grafo inteiro, com `postDeployRead` conferindo os três contratos. |
| `ctg smoke` | Seis leituras com o DSL de expect: os três contratos respondem, e o verifier implantado verifica uma prova real do circuito (`verify_proof_embedded` dá `true`) e recusa a mesma prova com o hash do destinatário + 1 (`false`). A prova é a dos testes do aid, e `tests/smoke-config.test.ts` confere que é a mesma ([`evidencias/ctg-smoke-zk-testnet.log`](evidencias/ctg-smoke-zk-testnet.log)). |
| `ctg regression` e `ctg ci run` | No CI (GitHub Actions), a cada push na `main` e em cada pull request, com uma identidade descartável criada e financiada pelo friendbot na hora: `ctg regression --skip-test --skip-deploy --skip-generate` (build e smoke) e `ctg ci run` (doctor e smoke). Nenhum segredo no repositório. O `--skip-test` é porque a receita chama `pnpm test`, e os testes já rodam nos outros jobs. |
| `ctg read <contrato.método> --expect` | Confere o estado depois do primeiro saque (`is_spent`, saldo) e antes e depois de cada ataque pela CLI (`stats`, `is_spent`, saldo). |
| `ctg invoke aid.claim` | Um saque válido enviado só com este comando (`npm run relayer:submit:ctg`; o script usa ainda `stellar keys address` e o Horizon para achar o hash; transação [`e3b75a01...`](https://stellar.expert/explorer/testnet/tx/e3b75a01b20c6bc6952ae56b6fab8d36b6c408d2b4fef9d22590a7357f304eec), [`evidencias/saque-ctg-cli-testnet.log`](evidencias/saque-ctg-cli-testnet.log)) e os ataques pela CLI (`npm run attack:cli`): replay (#7), `nullifier + R` (#5) e destinatário trocado (#8). |
| `ctg inspect <contrato>` | WASM local contra o artefato; na rede, confere que a interface responde. O hash do código implantado é conferido pelo `npm run check:wasm`. |
| `ctg status` | Estado do grafo por rede. |
| `ctg doctor` | Primeira e última execução, salvas em `docs/`. |

## Comandos que não usamos, e por quê

| Comando | Motivo |
|---|---|
| `ctg generate` / `@caatinga/client` e bindings | Sem frontend. Os scripts usam o cliente dinâmico do `@stellar/stellar-sdk` (`contract.Client.from`), que lê a interface do contrato na rede. Não editamos bindings à mão. O `@caatinga/client`, que veio do template, saiu das dependências. |
| `ctg sync-env` | Só escreve variáveis de ambiente de frontend. |
| `ctg upgrade` / `ctg rollback` | A VK foi embutida antes do primeiro deploy do grafo, então nenhum contrato precisou ser trocado. |
| `ctg zk import-ceremony` / `ctg zk verify-ceremony` | Não houve cerimônia multipartes. A cerimônia de dev está declarada no modelo de ameaças. O `verify-ceremony` tem a issue #330 aberta. |
| `ctg identity` (export/import) | O CI cria uma identidade descartável a cada execução (`stellar keys generate` e friendbot), então não há chave para exportar nem importar. Exportar identidade também tem a issue #360 aberta. |
| `ctg wire` | Rodou dentro do `ctg deploy`; não precisamos chamá-lo à parte. |
| `ctg dev` | Reservado, indisponível antes da v1. |
| `ctg init` (sem zk) e `ctg migrate` | O projeto nasceu do template ZK, na versão atual. |

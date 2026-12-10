# Métricas de uso do Caatinga

Medições feitas em 5/12/2026 (v1), 7/12/2026 (v2) e 10/12/2026 (v3), numa VM Ubuntu 24.04 x86_64 (8 vCPU, 31 GB) no Google Cloud, contra a testnet da Stellar. Os horários estão em UTC. As fontes estão em `docs/setup-timing.log`, `docs/evidencias/` (v1), `docs/evidencias/v2/`, `docs/evidencias/v3/` (a implantação atual da v3), `docs/evidencias/v3-chave-dev/` (a primeira, com a chave de desenvolvimento) e no histórico do git. As seções "Versão 3" e "Versão 2" reúnem o que mudou com cada uma; o resto vale para todas ou está marcado como v1.

## Versões

| Ferramenta | Versão |
|---|---|
| `@caatinga/cli`, `@caatinga/core`, `@caatinga/zk` | 3.14.1 |
| circom (baixado e conferido pelo próprio ctg) | 2.1.9 |
| snarkjs (instalado pelo ctg em `~/.caatinga/zk-tools`; a mesma versão é dependência de teste do projeto) | 0.7.5 |
| Stellar CLI | 28.0.0 (começamos com a 30.0.1 e fixamos a 28.0.0, a última testada pelo Caatinga; ver friction log) |
| `@stellar/stellar-sdk` | 16.0.1 (fixado; o range do template resolvia 16.4.1, que o doctor marca como não testada) |
| Node.js / npm | 22.23.5 / 10.9.9 (no clone limpo da v3, o passo 1 do README instalou o 22.24.0) |
| Rust | 1.100.1, alvo `wasm32v1-none` |
| `soroban-sdk` / `soroban-token-sdk` | 27.0.6 |
| `soroban-poseidon` (na v1, só para gerar os vetores de teste; na v2, também dentro do contrato aid, com a feature `hazmat-crypto` do `soroban-sdk`) | 27.0.0 |

Saídas do `ctg doctor`: [`doctor-first.txt`](doctor-first.txt) (primeira execução, antes de existir projeto) e [`doctor-last.txt`](doctor-last.txt) (a última, de 10/12, com os contratos da v3, num clone limpo e só de leitura; os três ✗ são das bindings de frontend do Caatinga, que não estão configuradas porque o site e os scripts leem os contratos pelo `contract.Client` do `@stellar/stellar-sdk`; a da v2 fica no histórico do git, e a da v1, na tag `v1-testnet`).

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

## Versão 3 (10/12)

### O circuito

| Medida | v3 | v2 | Fonte |
|---|---|---|---|
| Restrições do circuito `claim` (árvore de profundidade 16) | 6.772 | 4.299 | `snarkjs r1cs info` no build das primeiras chaves da v3, de desenvolvimento e depois descartadas ([`evidencias/v3/cerimonia-claim-v3.log`](evidencias/v3/cerimonia-claim-v3.log)); o `main.r1cs` é o mesmo da cerimônia MPC ([`evidencias/v3/cerimonia-mpc.log`](evidencias/v3/cerimonia-mpc.log)) |
| Sinais públicos | 5 (`nullifierHash`, `root`, `scope`, `recipientHash`, `criteriaHash`) | 4 | `main.sym`, teste de ordem |
| Prova isolada (witness + Groth16, `proveRegistryClaim` pelo `proveCircuit` do Caatinga) | 2,3 s (2,36, 2,30 e 2,30 s em três provas) | cerca de 1,5 s | [`evidencias/v3/fixtures-v3.log`](evidencias/v3/fixtures-v3.log) |
| Prova e gravação do pacote no `npm run familia:prove` (witness, Groth16 e conferência dos sinais; o tempo que o script imprime, sem as leituras na rede, que vêm antes) | 2,3 s no `familia:prove` e no `npm run demo`, que usa o mesmo `makeClaim` (na primeira implantação da v3, 2,5 a 2,7 s) | 1,4 a 1,6 s | saídas dos saques em [`evidencias/v3/`](evidencias/v3/) |
| Custo estimado da verificação | 58.300.000 instruções (14,6% do teto), 294 KB de memória | 54.740.000 (4 sinais) | `ctg estimate verify claim`, [`evidencias/v3/estimate-verify-claim.txt`](evidencias/v3/estimate-verify-claim.txt) |

O que o circuito v3 acrescenta: a folha com os atributos (`P2(familyCommit, P2(município, renda))`, dois Poseidon a mais), a árvore de 8 folhas sobre os municípios e o hash dos critérios (8 Poseidon), a pertença do município à lista (um produto de 8 diferenças) e a comparação `renda <= rendaMax` com as duas decomposições de 32 bits.

### Custo das transações

Lido da própria transação na testnet por `npm run tx:costs` ([`evidencias/v3/custos-testnet.log`](evidencias/v3/custos-testnet.log)). Instruções: o valor declarado pela simulação, que inclui a margem dela; limite por transação da testnet, 400.000.000.

| Operação | Instruções (% do limite) | Taxa cobrada | Transação |
|---|---|---|---|
| `enroll` de 32 folhas no cadastro único (lote 1; lote do site, com o cadastro em 42) | 39.839.365 (10,0%) e 41.013.175 (10,3%) | 2,59 e 2,22 XLM, quase tudo aluguel das entradas novas | [`094dd513...`](https://stellar.expert/explorer/testnet/tx/094dd5137bf77468ad156db4090270b3c3fbab81051e4b550c62e1515cc0ebe3), [`3c1ce0e7...`](https://stellar.expert/explorer/testnet/tx/3c1ce0e74948595fe478681fba6e36b16fcf41ba6906ec4f08795ec6b53ad414) |
| `enroll` de 10 folhas (lote 2) | 11.847.005 (3,0%) | 0,70 XLM | [`2d492921...`](https://stellar.expert/explorer/testnet/tx/2d492921a5753d0dae9487176534cbeef6b643f1d4e5b86609f4b1368a513b5d) |
| `open_campaign`, 4 municípios, cadastro com 32 (raiz e hash dos critérios, 7 + 1 Poseidon) | 22.497.222 (5,6%) | 0,23 XLM | [`bd983d36...`](https://stellar.expert/explorer/testnet/tx/bd983d369a1a5e2eb419be899b94165edddf26d1913bc55c36c3bfca88d6d13f) |
| `open_campaign`, 8 municípios, cadastro com 32 e com 42 | 22.512.051 (5,6%) e 26.811.958 (6,7%) | 0,24 XLM | [`120f130b...`](https://stellar.expert/explorer/testnet/tx/120f130ba54a1d51cdc7292b437c8e8bfcfe0cc0dd70909a4c2ce7c578f8abe4), [`699089c7...`](https://stellar.expert/explorer/testnet/tx/699089c75ca14adc67e2b3c1b3c8969e58681053d79f6d828fb25e62fff841ef) |
| `fund` (o primeiro, que cria o saldo do aid no token; os seguintes) | 1.499.246 (0,4%) e 1.527.688 (0,4%) | 0,016 XLM e 0,00086 XLM | [`dcb55ddc...`](https://stellar.expert/explorer/testnet/tx/dcb55ddc37c59cd6332daacb089d48a4cc9ab373a9e84bc8aaffb89fd2aa0024), [`0e535ec6...`](https://stellar.expert/explorer/testnet/tx/0e535ec673b07506ef51bef76a1300cc0ef7f5bc1f80c74d67c0bb5d6dc7d41b) |
| `claim` válido (5 sinais, verificação, checagens e transferência) | 62.344.685 (15,6%) | 760.893 stroops (0,076 XLM) | [`4806a852...`](https://stellar.expert/explorer/testnet/tx/4806a852ce2effec6ab9ee3aa169b62cb0b2dd97cf70a538ff754b075d556e50) |
| `claim` com prova forjada (FAILED) | 62.344.685 (15,6%) | 28.037 stroops (0,0028 XLM) | [`54382728...`](https://stellar.expert/explorer/testnet/tx/543827287ab797af41750a56debb0bfda1dc89acb9b50feb61c12d9514da67f4) |
| `claim` com a prova de outra campanha (FAILED; o script declarou 20% a mais que a simulação do saque válido) | 74.813.622 (18,7%) | 31.778 stroops (0,0032 XLM) | [`bda1d3a6...`](https://stellar.expert/explorer/testnet/tx/bda1d3a65d4fbbeb1e5565fc5b322974bb8f2bbc45af66e0e9e86b77ceb73168) |

O `claim` da v3 declara cerca de 4,3 milhões de instruções a mais que o da v2 (58.070.402): o quinto sinal público no verifier, perto do que a estimativa do Caatinga prevê para 5 sinais (58,3M contra 54,7M). O hash dos critérios não é recalculado no saque: o contrato o calcula uma vez, na abertura, e o lê do registro da campanha. A abertura custa mais que na v2 (12,7M) por esse hash; nos testes, com o código nativo, a pior abertura (cadastro com 65.535 folhas, 8 municípios) mediu 24,8 milhões de instruções. Cada `enroll` de 32 escreve 34 entradas (as 32 marcas de folha cadastrada, a página e a árvore).

### Deploy, TTL e tamanho dos contratos

| Medida | Valor | Fonte |
|---|---|---|
| `ctg deploy --force` do grafo da v3 (token, verifier e aid novos, com wire e leituras pós-deploy; o WASM do token e o do aid já estavam na rede) | 4 transações em 15 s de ledger (21:35:56 a 21:36:11 UTC); na primeira implantação da v3, que enviou também o WASM do aid, 5 transações em 25 s | [`evidencias/v3/deploy-v3.log`](evidencias/v3/deploy-v3.log), [`evidencias/v3/horizon-registros.log`](evidencias/v3/horizon-registros.log) |
| Reprodução da v3 num clone limpo (HOME vazio, Rust instalado pelo rustup do passo 1, cargo e npm sem cache), do passo 1 do README às conferências do Caatinga sobre o grafo novo | 16 min 27 s: ferramentas em 45 s, `npm test` em 5 min 47 s, `ctg deploy` concluído 7 min 55 s depois do início e o passo 4 inteiro (cadastro, campanhas, saques, ataques, TTL e o site) em 7 min | [`evidencias/v3/clone-limpo.log`](evidencias/v3/clone-limpo.log) |
| Renovar o TTL de 13 entradas (código e instância dos 3 contratos, árvore e página do cadastro, 4 campanhas, saldo do aid) por cerca de 180 dias | uma transação, 36,08 XLM de teste cobrados (taxa máxima oferecida: 41,50 XLM), quase tudo aluguel do código novo do verifier: o do token e o do aid são os mesmos da primeira implantação da v3 e já estavam renovados (as entradas de código são compartilhadas por hash), que pagou 148,61 XLM | [`evidencias/v3/orgao-extend-ttl.log`](evidencias/v3/orgao-extend-ttl.log) |

WASM de release (`wasm32v1-none`) da v3, conferidos contra a rede por `npm run check:wasm` ([`evidencias/v3/check-wasm-v3.log`](evidencias/v3/check-wasm-v3.log)):

| Contrato | Tamanho | Hash implantado |
|---|---|---|
| `token` (igual ao da v1 e da v2) | 7.038 bytes | `00d3a917...87d9` |
| `verifier` (VK da cerimônia MPC embutida, sem `admin` e sem `upgrade`; o da primeira implantação, com a VK de desenvolvimento, era o `f550f550...1aa5`, do mesmo tamanho) | 7.119 bytes | `ceb76c29...abd1` |
| `aid` (cadastro único, critérios e Poseidon on-chain) | 35.293 bytes | `9a9e8013...022e` |

## Versão 2 (7/12)

### Custo das transações

Lido da própria transação na testnet por `npm run tx:costs` ([`evidencias/v2/custos-testnet.log`](evidencias/v2/custos-testnet.log)); as taxas da campanha 2 vêm do registro do Horizon (`evidencias/horizon/`). Instruções: o valor declarado pela simulação, que inclui a margem dela; o limite por transação da testnet é 400.000.000 (`tx_max_instructions`, lido com `stellar network settings` e salvo em [`evidencias/v2/limites-testnet.json`](evidencias/v2/limites-testnet.json)).

| Operação | Instruções (% do limite) | Taxa cobrada | Transação |
|---|---|---|---|
| `enroll` de 32 famílias (o contrato insere cada uma na árvore, cerca de um Poseidon por folha) | 40.165.005 (10,0%) e 41.425.645 (10,4%) | 2,34 e 2,02 XLM, quase tudo aluguel das entradas novas | [`5e4c8765...`](https://stellar.expert/explorer/testnet/tx/5e4c8765f63d2fc72d3d8dd88a9eec405d57dce72ecdcffded205545c605094e), [`fcecd8eb...`](https://stellar.expert/explorer/testnet/tx/fcecd8eb80e35ec0e74626c4bb6a24f9010406d55ae5d99340c7a30de98fa71c) |
| `open_campaign` (calcula a raiz: no máximo 16 Poseidon, qualquer que seja o tamanho da lista) | 12.674.126 (3,2%) | 0,13 XLM | [`512736b6...`](https://stellar.expert/explorer/testnet/tx/512736b6c08f96dfb2b82bfe81f6819b2bd8e6fe747e2bcc5979c5425c070cce) |
| `fund` | 1.460.504 (0,4%) | 0,014 XLM | [`ea540a5f...`](https://stellar.expert/explorer/testnet/tx/ea540a5fd711f239c15f45e05d07c9ba9e7ce36490f8c28ddb93259370971719) |
| `claim` válido (verificação, checagens e transferência) | 58.070.402 (14,5%) | 662.943 stroops (0,066 XLM) | [`4e5154c7...`](https://stellar.expert/explorer/testnet/tx/4e5154c70a8300c1b78b1bc60bc1d87138492e84575f1ad7561c4f9369e633c5) |
| `claim` com prova forjada (FAILED) | 58.070.402 (14,5%) | 26.678 stroops (0,0027 XLM) | [`cb090fa7...`](https://stellar.expert/explorer/testnet/tx/cb090fa73b5896e2d7a87b1b223d7cba57b1e41f60e4099d2c8fc8fe6ecfddbe) |
| `reclaim` (devolve a sobra) | | 8.189 stroops | [`25dc686e...`](https://stellar.expert/explorer/testnet/tx/25dc686e5d0a4b924f367fea8149373175b3e03727c93c35c7190dbbcde20165) |

O `claim` da v2 custa praticamente o mesmo que o da v1 (58.052.908 instruções declaradas): as checagens novas (prazo, vagas e saldo) são leituras do mesmo registro da campanha. O custo novo está no cadastro, que agora calcula a árvore: o `orgao:setup` cadastra em lotes de 32, com folga grande para o limite (o teste `enroll_of_32_families_fits_the_network_limit` exige menos de 60 milhões de instruções no primeiro lote; o último lote da árvore, o mais caro, gasta 45,7 milhões no teste, contra 34,3 milhões do primeiro, e `the_most_expensive_enroll_of_32_fits_the_network_limit` exige menos de 100 milhões; saída em [`evidencias/v2/custo-cadastro-teste.log`](evidencias/v2/custo-cadastro-teste.log)). Esses são números medidos no teste, com o código nativo, e não se comparam direto com os da tabela, que a simulação do WASM declarou. Cada lote de 32 escreve 34 entradas (os 32 compromissos, a página da lista e a árvore), de um limite de 200 por transação. Uma lista cheia, de 65.536 famílias, levaria 2.048 transações de `enroll`; o custo do saque e da abertura não cresce com a lista.

### Deploy, TTL e tamanho dos contratos

| Medida | Valor | Fonte |
|---|---|---|
| `ctg deploy --force` do grafo da v2 (token, verifier e aid novos, com wire e leituras pós-deploy) | 28 s, medido no terminal | [`evidencias/v2/deploy-testnet.log`](evidencias/v2/deploy-testnet.log) |
| Renovar o TTL de 9 entradas (código e instância dos 3 contratos, campanha 1, página da lista, saldo do aid) por cerca de 180 dias | uma transação, 125,49 XLM de teste cobrados (taxa máxima oferecida: 144,32 XLM), quase tudo aluguel do código, que na v2 é maior por causa do aid | [`evidencias/v2/ttl-extend-testnet.log`](evidencias/v2/ttl-extend-testnet.log) |
| Tempo para gerar a prova na demo | 1,6 s | [`evidencias/v2/demo-testnet.log`](evidencias/v2/demo-testnet.log) |

WASM de release (`wasm32v1-none`) da v2, cujos hashes estão no `history` de `caatinga.artifacts.json` desde a v3; o `check:wasm` os conferiu contra a rede em 7/12 ([`evidencias/v2/check-wasm-testnet.log`](evidencias/v2/check-wasm-testnet.log)) e hoje confere os da v3:

| Contrato | Tamanho | Hash implantado |
|---|---|---|
| `token` (igual ao da v1) | 7.038 bytes | `00d3a917...87d9` |
| `verifier` (com a VK embutida, sem `admin` e sem `upgrade`) | 7.007 bytes | `a59e79d1...416a` |
| `aid` (com a árvore e o Poseidon on-chain) | 32.158 bytes | `0ea4cb97...b725` |

## O circuito e a verificação (medido na v1)

| Medida | Valor | Fonte |
|---|---|---|
| Restrições do circuito `claim` (árvore de profundidade 16) | 4.299 | saída do circom |
| Sinais públicos | 4 (`nullifierHash`, `root`, `scope`, `recipientHash`) | `main.sym`, teste de ordem |
| Custo estimado da verificação | 54.740.000 instruções de CPU, 13,7% do teto de 400M; 294 KB de memória (0,7%) | `ctg estimate verify claim`, [`evidencias/estimate-verify-claim.txt`](evidencias/estimate-verify-claim.txt) |
| `claim` inteiro na testnet (verificação + cheques + transferência do token) | limite de 58.052.908 instruções declarado pela simulação (inclui a margem que a simulação acrescenta); taxa cobrada 674.153 stroops (0,067 XLM) | transação [`208631bf...`](https://stellar.expert/explorer/testnet/tx/208631bf2bf47f3ebd78635f129b14b9fbace14e505210c6823c8aabb55126f7), lida do Horizon |
| Taxa cobrada de uma transação FAILED (prova recusada na execução; igual para prova forjada e para ponto fora da curva) | 26.643 stroops (0,0027 XLM) | transação [`794aede8...`](https://stellar.expert/explorer/testnet/tx/794aede8fe1dd38f18ad8b5671d4be992a429ae04996ce3c21c3e835ec16ac54) |
| Tempo para gerar a prova (witness + Groth16, `familia:prove`) | 1,4 a 3,3 s | saída do script; 1,4 s no primeiro saque (família 7); 1,5 s no clone limpo ([`evidencias/clone-limpo.log`](evidencias/clone-limpo.log)); 3,3 s no primeiro clone limpo ([`evidencias/clone-limpo-antes-das-revisoes.log`](evidencias/clone-limpo-antes-das-revisoes.log)); na v2, 1,4 s no clone limpo ([`evidencias/v2/clone-limpo.log`](evidencias/v2/clone-limpo.log)) e 1,6 s na demo ([`evidencias/v2/demo-testnet.log`](evidencias/v2/demo-testnet.log)) |
| `ctg zk build claim --embed-vk` com o powers of tau já em cache | 22 s | medido numa cópia descartável do repositório |
| `ctg zk build claim --embed-vk` na primeira vez (gera o powers of tau do tamanho do circuito) | cerca de 4 min (254 s) | medido no build que gerou as chaves da v1 |
| Deploy do grafo `token` + `verifier` + `aid` com wire e leituras pós-deploy | 41 s (medido no terminal; o `ctg inspect` registra os três deploys entre 07:40:34 e 07:40:55, no relógio do cliente) | [`FRICTION_LOG.md`](FRICTION_LOG.md), linha de 2026-12-05 07:41 (os 41 s); saída do deploy, sem horários, em [`evidencias/deploy-testnet.log`](evidencias/deploy-testnet.log); horários em [`evidencias/inspect-testnet.log`](evidencias/inspect-testnet.log) |
| Renovar o TTL de 9 entradas (código e instância dos 3 contratos, lista, campanha, saldo do pool) por cerca de 180 dias | uma transação, 102,04 XLM de teste cobrados (1.020.449.448 stroops; a taxa máxima oferecida foi 117,36 XLM), quase tudo aluguel do código dos três contratos. Num grafo novo com o mesmo WASM (clone limpo), 1,0 XLM: as entradas de código são compartilhadas por hash e já estavam renovadas | [`evidencias/ttl-extend-testnet.log`](evidencias/ttl-extend-testnet.log) |
| `snarkjs zkey verify` (r1cs + ptau 2^14 contra a zkey), no teste `keys` | 18 s | saída do vitest |

A estimativa do Caatinga para 4 sinais (54,7M) e o limite declarado para o `claim` completo (58,1M, com a margem da simulação) ficam próximos: a diferença cobre o que o aid faz além da verificação (dois sha256, leituras e escritas de armazenamento e a transferência do token) e a margem.

## Tamanho dos contratos na v1

WASM de release (`wasm32v1-none`) da v1, cujos hashes estão no `history` de `caatinga.artifacts.json`:

| Contrato | Tamanho | Hash implantado |
|---|---|---|
| `token` | 7.038 bytes | `00d3a917...87d9` |
| `verifier` (com a VK embutida) | 8.175 bytes | `98d624e5...5429` |
| `aid` | 9.409 bytes | `24ff26fd...2d28` |

Os três WASM saem do `npx ctg build` (1 min 28 s na VM). Em 5/12, no commit `ea0e382` com as correções da segunda revisão (que viraram o commit `6505ec9`), o build gerou exatamente esses hashes, conferidos por `npm run check:wasm`, que compara cada arquivo com o hash registrado e com o código que a própria testnet devolve para aquele contractId, e confere que o aid implantado chama esse verifier e esse token (saída em [`evidencias/check-wasm-testnet.log`](evidencias/check-wasm-testnet.log)). A tag `v1-testnet` (commit `9ad0979`, de 7/12) só difere disso, no código dos contratos, num comentário do aid e nos testes, então deve gerar os mesmos bytes, mas o `check:wasm` não foi rodado num clone da tag. Hoje o job `wasm-implantado` do CI faz a mesma conferência com os WASM da v3 (o script lê só os contratos atuais do `caatinga.artifacts.json`, não o `history`). Um `cargo build` puro gera bytes diferentes (o `ctg build` passa pelo `stellar contract build`, que pós-processa o WASM), por isso a conferência usa o `ctg build`.

`ctg inspect <contrato> --network testnet` confirma, para os três, que o WASM local é o registrado no artefato e que o contrato responde na rede ([`evidencias/inspect-testnet.log`](evidencias/inspect-testnet.log)).

## Comandos do Caatinga usados

| Comando ou recurso | Onde entra |
|---|---|
| `ctg zk init --minimal` | Ponto de partida do projeto (commit `7736cd7`). O circuito `main` virou `claim`. |
| `ctg zk build claim --embed-vk` (`npm run zk:rebuild-keys-PERIGO`) | Compila o circuito e grava a VK em `contracts/verifier/src/vk.rs`. Sem cerimônia importada, roda uma cerimônia de dev e gera chaves novas: foi assim em 5/12, para a v1 (chaves reaproveitadas na v2, hoje em `.artifacts/zk/claim-v2/`), e em 10/12, para as primeiras chaves da v3 ([`evidencias/v3/cerimonia-claim-v3.log`](evidencias/v3/cerimonia-claim-v3.log), com o powers of tau em cache), depois descartadas. Com o `ceremony.json` do tipo `mpc-multi-party`, reaproveita as chaves importadas e só reescreve o `vk.rs`, desde que os `.circom` não mudem: foi o que fez em 10/12, logo depois do `ctg zk import-ceremony` ([`evidencias/v3/cerimonia-mpc.log`](evidencias/v3/cerimonia-mpc.log)). O nome do script é de quando rodar de novo trocava as chaves. |
| `ctg zk import-ceremony` e `ctg zk verify-ceremony` | Trouxeram as chaves da cerimônia MPC (commit `4c57802`): o `.artifacts/zk/claim/ceremony.json` ficou do tipo `mpc-multi-party`, com o sha256 da zkey, da VK, do `main.r1cs`, do `main.wasm` e do powers of tau; o `verify-ceremony` confere esses hashes e, com o ptau importado junto, roda o `snarkjs zkey verify` ([`evidencias/v3/cerimonia-mpc.log`](evidencias/v3/cerimonia-mpc.log)). Os atritos do import estão no [`FRICTION_LOG.md`](FRICTION_LOG.md). |
| `ctg estimate verify claim` | Custo estimado da verificação com 4 sinais (54,74M instruções) e, na v3, com 5 (58,3M, [`evidencias/v3/estimate-verify-claim.txt`](evidencias/v3/estimate-verify-claim.txt)), conferido depois contra o `claim` real na testnet. |
| API `proveCircuit` e `serializeProof` do `@caatinga/zk` (o `ctg zk prove` de linha de comando só no zk-starter, às 06:23) | Prova da família (`scripts/lib/proof.ts`), com o input numa pasta temporária fora do repositório: o `ctg zk prove claim` lê `circuits/claim/input.json`, o que poria os segredos da família dentro do projeto. Serialização dos pontos no formato do host Soroban. |
| `ctg zk invoke claim --embed-vk` | Verificação direta no verifier implantado, em simulação no RPC (sem transação): prova aceita, e recusada com `public.json` adulterado (v3 em [`evidencias/v3/zk-invoke-testnet.log`](evidencias/v3/zk-invoke-testnet.log), com o `criteriaHash` + 1; v2 em [`evidencias/v2/zk-invoke-testnet.log`](evidencias/v2/zk-invoke-testnet.log); v1 em [`evidencias/zk-invoke-testnet.log`](evidencias/zk-invoke-testnet.log)). |
| `caatinga.config.ts` com `dependsOn` e `deployArgs` | Grafo de três contratos: `token` e `verifier` primeiro, `aid` recebe `${contracts.verifier.contractId}`, `${contracts.token.contractId}` e `${source.address}`. Na v2, o verifier não recebe mais argumento (não tem admin). |
| `ctg build` / `ctg deploy --network testnet --source orgao` | Build e deploy do grafo inteiro, com `postDeployRead` conferindo os contratos. Na v2, `ctg deploy --force` criou três contratos novos e guardou os da v1 no `history` do `caatinga.artifacts.json` (motivo `force-redeploy`); na v3, `ctg deploy --network testnet --source orgao --force --no-sync-env`, num clone limpo, fez o mesmo, e o `history` guarda a primeira implantação da v3, a v2 e a v1 ([`evidencias/v3/deploy-v3.log`](evidencias/v3/deploy-v3.log)). |
| `ctg smoke` | Cinco leituras com o DSL de expect na v2 (seis na v1, que lia também o admin do verifier): token e aid respondem, e o verifier implantado verifica uma prova real do circuito (`verify_proof_embedded` dá `true`) e recusa a mesma prova com o hash do destinatário + 1 (`false`). A prova é a dos testes do aid: `tests/smoke-config.test.ts` confere que a do smoke é a da fixture do verifier e, no teste "a prova do verifier e do smoke é a CLAIM_A_FAMILY_0 dos testes do aid", que essa fixture é a `CLAIM_A_FAMILY_0` de `contracts/aid/src/test_fixtures.rs` (na v3, uma prova de 5 sinais, [`evidencias/v3/smoke-v3.log`](evidencias/v3/smoke-v3.log); v2 em [`evidencias/v2/ctg-smoke-testnet.log`](evidencias/v2/ctg-smoke-testnet.log); v1 em [`evidencias/ctg-smoke-zk-testnet.log`](evidencias/ctg-smoke-zk-testnet.log)). |
| `ctg regression` e `ctg ci run` | No CI (GitHub Actions), a cada push na `main` e em cada pull request, com uma identidade descartável criada e financiada pelo friendbot na hora: `ctg regression --skip-test --skip-deploy --skip-generate` (build e smoke) e `ctg ci run` (doctor e smoke). Nenhum segredo no repositório. O `--skip-test` é porque a receita chama `pnpm test`, e os testes já rodam nos outros jobs. |
| `ctg read <contrato.método> --expect` | Confere o estado depois do primeiro saque (`is_spent`, saldo) e antes e depois de cada ataque pela CLI (`stats`, `is_spent`, saldo). |
| `ctg invoke aid.claim` | Um saque válido enviado só com este comando (`npm run relayer:submit:ctg`; o script usa ainda `stellar keys address` e o Horizon para achar o hash; na v2, transação [`ed6a1a8e...`](https://stellar.expert/explorer/testnet/tx/ed6a1a8e781c354a32418ae878e5070e3675ff5747f808267abe9a4fe4ff0ff8), [`evidencias/v2/saque-ctg-cli-testnet.log`](evidencias/v2/saque-ctg-cli-testnet.log); na v3, [`b3675b98...`](https://stellar.expert/explorer/testnet/tx/b3675b984d58c891aa6737574980cd46779fa673d980abf23a561e2b3a209950), [`evidencias/v3/saque-ctg-familia-22-campanha-2.log`](evidencias/v3/saque-ctg-familia-22-campanha-2.log)) e os ataques pela CLI (`npm run attack:cli`): replay (#7), `nullifier + R` (#5) e destinatário trocado (#8). |
| `ctg inspect <contrato>` | WASM local contra o artefato; na rede, confere que a interface responde. O hash do código implantado é conferido pelo `npm run check:wasm`. |
| `ctg status` | Estado do grafo por rede. |
| `ctg doctor` | Primeira e última execução, salvas em `docs/` (a última, de 10/12, contra os contratos da v3); também dentro do `ctg ci run`, no CI. |

## Comandos que não usamos, e por quê

| Comando | Motivo |
|---|---|
| `ctg generate` / `@caatinga/client` e bindings | O site (`web/`) e os scripts usam o cliente dinâmico do `@stellar/stellar-sdk` (`contract.Client`), que lê a interface do contrato na rede; não há bindings geradas, e por isso o `ctg doctor` e o `ctg status` marcam as bindings de frontend como não configuradas. Não editamos bindings à mão. O `@caatinga/client`, que veio do template, saiu das dependências. |
| `ctg sync-env` | Só escreve variáveis de ambiente de frontend. No deploy da v3 usamos `--no-sync-env`, para o deploy não escrever nada no site. |
| `ctg upgrade` / `ctg rollback` | Na v1, a VK foi embutida antes do primeiro deploy, então nenhum contrato precisou ser trocado. Na v2, nenhum dos três contratos tem `upgrade` (tiramos o do verifier do template): uma versão nova é um deploy novo, como foi a própria v2 (`ctg deploy --force`). |
| `ctg identity` (export/import) | O CI cria uma identidade descartável a cada execução (`stellar keys generate` e friendbot), então não há chave para exportar nem importar. Exportar identidade também tem a issue #360 aberta. |
| `ctg wire` | Rodou dentro do `ctg deploy`; não precisamos chamá-lo à parte. |
| `ctg dev` | Reservado, indisponível antes da v1. |
| `ctg init` (sem zk) e `ctg migrate` | O projeto nasceu do template ZK, na versão atual. |

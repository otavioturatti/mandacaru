# Transações da demo na testnet

Tudo abaixo aconteceu na testnet da Stellar. As transações podem ser conferidas no stellar.expert; os ataques recusados na simulação não viram transação, e a saída deles está em [`evidencias/v3/`](evidencias/v3/) (v3), [`evidencias/v3-chave-dev/`](evidencias/v3-chave-dev/) (a primeira implantação da v3), [`evidencias/v2/`](evidencias/v2/) (v2) e [`evidencias/`](evidencias/) (v1).

A testnet é reiniciada de tempos em tempos, e aí esses links deixam de abrir. Por isso guardamos o registro do Horizon de cada transação citada aqui e no README (envelope, resultado, taxa cobrada, ledger e horário) em [`evidencias/horizon/`](evidencias/horizon/), um arquivo `<hash>.json` por transação.

Há quatro grafos implantados. A **v3** (10/12, 21:36 UTC), descrita primeiro, é a atual: um cadastro único com município e renda de cada família, e campanhas com critérios que a prova confere sem revelar nada disso, com as chaves do circuito vindas da cerimônia MPC. A **primeira implantação da v3** (10/12, 13:33 UTC), com as chaves de uma cerimônia de desenvolvimento de uma parte só, ficou como histórico: o verifier dela só aceita provas daquela chave, que foi descartada. A **v2** (7/12) continua na testnet e foi a que o site usou até a v3. A **v1** (5/12) também continua na testnet, documentada no fim; o código dela está na tag `v1-testnet`.

## Versão 3 (atual, 10/12)

A v3 troca a lista por campanha por um **cadastro único** que só cresce. Cada folha é `P2(P2(nullifierKey, secret), P2(município, renda))`: o órgão registra o código IBGE do município e a renda mensal por pessoa (em centavos) de cada família, e na rede fica só o hash. Cada campanha é aberta com **critérios** (de 1 a 8 municípios e uma renda máxima por pessoa), grava a raiz do cadastro naquele momento e um teto de saques (`max_claims`), e a prova diz "estou no cadastro da abertura, meu município está na lista, minha renda está no limite", sem dizer qual família, nem o município, nem a renda. O hash dos critérios é o 5º sinal público, calculado pelo próprio contrato.

Tudo nesta seção saiu de um teste de reprodução: um clone do branch `r3` (commit `bacb8bb`) num HOME vazio, seguindo o README e o [`RODAR_DO_ZERO.md`](RODAR_DO_ZERO.md) do passo 1 ao 4, das 21:28 às 21:44 UTC de 10/12 ([`evidencias/v3/clone-limpo.log`](evidencias/v3/clone-limpo.log)). Saídas completas de cada passo em [`evidencias/v3/`](evidencias/v3/); registros do Horizon em [`evidencias/horizon/`](evidencias/horizon/) (lista em [`evidencias/v3/horizon-registros.log`](evidencias/v3/horizon-registros.log)).

### Contratos

Implantados em 10/12 pelo `npx ctg deploy --network testnet --source orgao --force --no-sync-env` (grafo completo; o `caatinga.artifacts.json` guarda a primeira implantação da v3, a v2 e a v1 no `history` de cada contrato; saída em [`evidencias/v3/deploy-v3.log`](evidencias/v3/deploy-v3.log)).

| Contrato | ID | WASM (sha256) |
|---|---|---|
| token (BRLt) | [`CB7QYBIMURDI2P7L3CNFB75IJY3BCIMSJYTCZWTTQSN74K4CJMXRFS5J`](https://stellar.expert/explorer/testnet/contract/CB7QYBIMURDI2P7L3CNFB75IJY3BCIMSJYTCZWTTQSN74K4CJMXRFS5J) | `00d3a917...87d9` (o mesmo código da v1 e da v2, contrato novo) |
| verifier (VK da cerimônia MPC embutida, sem admin e sem upgrade) | [`CDAALTLOWTGTFE6QAESTETBCKYLKZAEROEX2JYLKXCZD4F75PX25PIQR`](https://stellar.expert/explorer/testnet/contract/CDAALTLOWTGTFE6QAESTETBCKYLKZAEROEX2JYLKXCZD4F75PX25PIQR) | `ceb76c29...abd1` |
| aid | [`CBVD3HSJCQAIZCZS2HT4MQPR42E42HVIWGCPMV2PEDIEDA7KPYIVQBJB`](https://stellar.expert/explorer/testnet/contract/CBVD3HSJCQAIZCZS2HT4MQPR42E42HVIWGCPMV2PEDIEDA7KPYIVQBJB) | `9a9e8013...022e` (o mesmo código da primeira implantação da v3, contrato novo) |

| Passo do deploy | Transação |
|---|---|
| token: cria o contrato (o WASM já estava na rede) | [`8979d62f...`](https://stellar.expert/explorer/testnet/tx/8979d62f4d344162cd988c28e8fe0f4d97f3403509b4e9d05e698f4010bafaef) |
| verifier: envia o WASM | [`fa1aabfb...`](https://stellar.expert/explorer/testnet/tx/fa1aabfb67a62f22c4329056e18250f965956e1b46fe63a045129b7e585acfe7) |
| verifier: cria o contrato | [`78db294d...`](https://stellar.expert/explorer/testnet/tx/78db294da94f9deb84b211ebc394dc960eba436ead8bb4c90750163aacb2e3b3) |
| aid: cria o contrato (o WASM já estava na rede; construtor com admin, verifier e token) | [`9cb62642...`](https://stellar.expert/explorer/testnet/tx/9cb626428f1459def82ea17ed373593a5c5fa44fa4123393ca71ffe4c7a5afc7) |

Identidades novas, criadas e financiadas pelo friendbot no HOME do teste: órgão `orgao` `GCBVRXUGT626F3GBKEIPRU6XIGXVLG5EGEJHSXZHODFSHVHUFROZSKIE` (admin do aid e do token de teste), relayer `relayer` `GCFY54B4KVNMKFII65ALFHIM5H5UOYCISMWXZV7COAR7FUFGVSE6AIP2`, doador `doador` `GDLGNYUP5UCCFNEUMQF44FSJNVS7C27EDN3WFMQDPWD5RIVP4CTLEHJY`. São os nomes padrão dos scripts, sem `MANDACARU_ORGAO` e afins.

Conferências depois do deploy, sem chave nenhuma do projeto:

- `npm run check:wasm`: o código que a testnet executa para os três IDs é, byte a byte, o WASM compilado deste repositório, e o aid tem gravados exatamente esse verifier e esse token ([`evidencias/v3/check-wasm-v3.log`](evidencias/v3/check-wasm-v3.log)).
- `npx ctg smoke --network testnet --source relayer`: o verifier implantado verifica a prova real de 5 sinais do `caatinga.config.ts` (`true`) e recusa a mesma prova com o hash do destinatário + 1 (`false`) ([`evidencias/v3/smoke-v3.log`](evidencias/v3/smoke-v3.log)).
- `npx ctg zk invoke claim --embed-vk`: a prova do saque da família 43 (campanha 4) aceita pelo verifier, e recusada com o `criteriaHash` + 1 ([`evidencias/v3/zk-invoke-testnet.log`](evidencias/v3/zk-invoke-testnet.log)); `ctg status` e `ctg inspect` em [`evidencias/v3/ctg-status-testnet.log`](evidencias/v3/ctg-status-testnet.log) e [`evidencias/v3/inspect-testnet.log`](evidencias/v3/inspect-testnet.log).

### As famílias e as campanhas

O cadastro tem 142 famílias sintéticas em três lotes (`scripts/lib/demo-v3.ts`; segredos em `.secrets/registry-v3.json`, fora do git, gerados de novo nesta implantação). Códigos IBGE conferidos na API de localidades do IBGE em 10/12; os oito municípios da campanha 2 estão na lista oficial de municípios do Semiárido do IBGE (Situação 2022, 1.477 municípios), conferida em [`evidencias/v3/semiarido-ibge-2022.log`](evidencias/v3/semiarido-ibge-2022.log). Os limites de renda são escolhas da demonstração.

| Campanha | Municípios (na ordem gravada) | Renda máxima por pessoa | Abre depois de | Famílias na raiz | Teto de saques | Valor |
|---|---|---|---|---|---|---|
| 1, Enchente RS | Canoas, Eldorado do Sul, São Leopoldo, Porto Alegre | R$ 800 | lote 1 (32) | 32 | 8 | 500 BRLt |
| 2, Seca no sertão | Crateús, Quixadá, Tauá (CE), Patos, Sousa (PB), Arcoverde, Salgueiro, Serra Talhada (PE) | R$ 600 | lote 1 | 32 | 9 | 300 BRLt |
| 3, Reconstrução RS | as 4 da campanha 1, Novo Hamburgo, Lajeado, Encantado, Cruzeiro do Sul | R$ 1.000 | lote 2 (10) | 42 | 17 | 250 BRLt |
| 4, Demonstração do site | Canoas, Porto Alegre, Lajeado, Patos, Quixadá, Recife | R$ 500 | lote do site (100) | 142 | 80 | 10 BRLt |

O teto é o número de famílias da raiz que se encaixam nos critérios, que o órgão conhece (é ele quem registra município e renda). No lote 1 há famílias que não se encaixam em nenhuma das campanhas 1 a 3, por município (Gramado, Petrolina, Juazeiro, Fortaleza, Recife, Salvador, Curitiba, São Paulo) ou por renda (Canoas com R$ 1.800, Porto Alegre com R$ 2.500, Quixadá com R$ 610, Patos com R$ 1.200); dessas, só a de Recife (R$ 400) entra na campanha 4; as de Patos (R$ 1.200) e Quixadá (R$ 610) estão em municípios da lista dela, mas passam do limite de R$ 500. Prazo de saque de 60 dias em todas (até 8/2/2027, por volta das 21:37 UTC).

### Cadastro, abertura e doação (`npm run orgao:setup`)

Antes de qualquer escrita, o script confere que `scope_of` e `recipient_hash_of` do contrato dão o mesmo valor que os scripts. Cada abertura é simulada antes do envio, e o script compara a raiz, o total, o hash dos critérios, o teto, os municípios e a renda que o contrato gravaria com o que ele mesmo calcula; só então envia, e confere de novo o gravado.

O setup rodou em duas passadas, para a campanha 4 receber a doação de um terceiro antes de o órgão cobrir o teto: `npm run orgao:setup -- --site --demonstracao --no-fund` cadastrou os três lotes e abriu as quatro campanhas sem doar ([`evidencias/v3/orgao-setup.log`](evidencias/v3/orgao-setup.log)); o doador doou 300 BRLt à campanha 4 ([`evidencias/v3/doacao-doador3-campanha-4.log`](evidencias/v3/doacao-doador3-campanha-4.log)); e `npm run orgao:setup -- --site --demonstracao`, o comando do README, retomou, conferiu o que já estava na rede e doou o que faltava em cada campanha ([`evidencias/v3/orgao-setup-site.log`](evidencias/v3/orgao-setup-site.log)). Depois disso, o `doar` recusa a campanha 4, já coberta, sem emitir nada ([`evidencias/v3/clone-limpo.log`](evidencias/v3/clone-limpo.log)).

| Passo | Transação |
|---|---|
| enroll do lote 1 (32 folhas; cadastro com 32) | [`094dd513...`](https://stellar.expert/explorer/testnet/tx/094dd5137bf77468ad156db4090270b3c3fbab81051e4b550c62e1515cc0ebe3) |
| open_campaign 1 (raiz `4f5a287d...`, critérios `0bd20096...`, teto 8) | [`bd983d36...`](https://stellar.expert/explorer/testnet/tx/bd983d369a1a5e2eb419be899b94165edddf26d1913bc55c36c3bfca88d6d13f) |
| open_campaign 2 (mesma raiz, critérios `3099fcf6...`, 8 municípios, teto 9) | [`120f130b...`](https://stellar.expert/explorer/testnet/tx/120f130ba54a1d51cdc7292b437c8e8bfcfe0cc0dd70909a4c2ce7c578f8abe4) |
| enroll do lote 2 (10 folhas; cadastro com 42) | [`2d492921...`](https://stellar.expert/explorer/testnet/tx/2d492921a5753d0dae9487176534cbeef6b643f1d4e5b86609f4b1368a513b5d) |
| open_campaign 3 (raiz `4b4604d1...`, critérios `4b7c2878...`, teto 17) | [`699089c7...`](https://stellar.expert/explorer/testnet/tx/699089c75ca14adc67e2b3c1b3c8969e58681053d79f6d828fb25e62fff841ef) |
| enroll do lote do site, em 4 transações (cadastro com 74, 106, 138 e 142) | [`3c1ce0e7...`](https://stellar.expert/explorer/testnet/tx/3c1ce0e74948595fe478681fba6e36b16fcf41ba6906ec4f08795ec6b53ad414), [`a1d178ef...`](https://stellar.expert/explorer/testnet/tx/a1d178ef91c274b7bf4398b2779087ba39089ca4518328ae37ff59e5ad2fad0c), [`279b8184...`](https://stellar.expert/explorer/testnet/tx/279b81845660077910122d66d67d4b4a29149f05c9f41fcbef2a031ffd13ecbe), [`95d192c4...`](https://stellar.expert/explorer/testnet/tx/95d192c48ac1ec5a17ec6b7e52e154a6ea67c78cfa969e17de283c5f05a60d02) |
| open_campaign 4 (raiz `11f75585...`, critérios `052aa348...`, teto 80) | [`e7d6afb8...`](https://stellar.expert/explorer/testnet/tx/e7d6afb8160b781e82f64c9bb106d09e13509c75ce6a94cb06631c1ae1b7e184) |
| `npm run doar`: o órgão emite 300 BRLt de teste para o `doador`, que doa à campanha 4 assinando só a própria transferência | [`fd5d7451...`](https://stellar.expert/explorer/testnet/tx/fd5d7451702c5aaee33a114509b45324a7e4bd1b0f1e8d3e08e353e8a1fedc54), [`dcb55ddc...`](https://stellar.expert/explorer/testnet/tx/dcb55ddc37c59cd6332daacb089d48a4cc9ab373a9e84bc8aaffb89fd2aa0024) |
| órgão emite 4.000 BRLt de teste para si e doa à campanha 1 | [`2ce497f7...`](https://stellar.expert/explorer/testnet/tx/2ce497f7199c11a5c6e3217f44879541bfe29587c720c334496330878627c9a4), [`0e535ec6...`](https://stellar.expert/explorer/testnet/tx/0e535ec673b07506ef51bef76a1300cc0ef7f5bc1f80c74d67c0bb5d6dc7d41b) |
| órgão emite 2.700 BRLt e doa à campanha 2 | [`6c2d5b86...`](https://stellar.expert/explorer/testnet/tx/6c2d5b868b665e6b55c7243443d5347bc781e50c582092658a0fa6dc1271ebe3), [`78c09c38...`](https://stellar.expert/explorer/testnet/tx/78c09c386a5df6e1fd7b36a29929a30c73f845b8c437ae9cdc2794963f72c27e) |
| órgão emite 4.250 BRLt e doa à campanha 3 | [`9785e3da...`](https://stellar.expert/explorer/testnet/tx/9785e3da011dc200cc6ac48d8e407abc008731fd670645c900a06470114bc27b), [`ff73132f...`](https://stellar.expert/explorer/testnet/tx/ff73132f4f2b8092e1fc4ee38c1cb2c65991f4993bd4f5c734213ce5fb49d233) |
| órgão completa o teto da campanha 4 (500 BRLt) | [`7cfffb4c...`](https://stellar.expert/explorer/testnet/tx/7cfffb4c0cf40a6d565b77d31f9deb305b47068e543f5adaa07adead68570fa6), [`7a358714...`](https://stellar.expert/explorer/testnet/tx/7a358714b958bfe0fd56e2d57110fa22119cc84e4cad7ad14155994434d65836) |

A raiz das campanhas 1 e 2 é a mesma (as duas abriram sobre o lote 1); a campanha 3 tem outra (o lote 2 entrou no meio), e as famílias do lote 2 não estão nas raízes de 1 e 2. As famílias do site entraram depois da abertura de 1, 2 e 3 e não estão na raiz delas. Mas o cadastro só cresce: os segredos delas, publicados, valem na campanha 4 e valeriam em qualquer campanha aberta depois neste aid cujos critérios cumpram. Por isso este aid é só de demonstração ([`THREAT_MODEL.md`](THREAT_MODEL.md), seção 0); um uso real teria um aid próprio, sem credenciais publicadas, e o `orgao:setup` recusa abrir campanha com folhas públicas na raiz sem `--demonstracao`.

### Saques válidos (relayer `relayer`, carteira nova a cada saque)

A família não assina nada; o relayer envia e paga a taxa. O número da família só é conhecido porque a demonstração gerou os segredos de todas; a transação não o revela, nem o município, nem a renda.

| Saque | Família (lote, município, renda) | Destinatário (carteira criada na hora) | Valor | Transação | Saída |
|---|---|---|---|---|---|
| campanha 1 | 1 (lote 1, Canoas, R$ 450) | `GCKZUBOMXH2CCHMDKD44LTQFP4CD43NKXWSNROL4QHFNZQM6NTT4DEIS` | 500 BRLt | [`4806a852...`](https://stellar.expert/explorer/testnet/tx/4806a852ce2effec6ab9ee3aa169b62cb0b2dd97cf70a538ff754b075d556e50) | [`saque-familia-1-campanha-1.log`](evidencias/v3/saque-familia-1-campanha-1.log) |
| campanha 3, a **mesma família** em outra campanha | 1 | `GBQPNHGZMXNJE7K6FRMXV3GKW3UZST7YZWHHCZPRWXYF73IBJLBHU5LH` | 250 BRLt | [`c84b65b1...`](https://stellar.expert/explorer/testnet/tx/c84b65b174c80e6e4ab7f6da7933998a0951883c2be578e406b6ee4dee0753bb) | [`saque-familia-1-campanha-3.log`](evidencias/v3/saque-familia-1-campanha-3.log) |
| campanha 3, família **cadastrada depois** de 1 e 2 (das campanhas 1 a 3, recebe só na 3; também se encaixa na 4) | 37 (lote 2, Canoas, R$ 380) | `GD6KR2W3LXL3JMUMJVNMAAOIVZQBU2OOLR5HXMQAZDZ5Y6MMC5KLYYR3` | 250 BRLt | [`7920a154...`](https://stellar.expert/explorer/testnet/tx/7920a154ae705aea60424c1128a36bedac438a1ec9de72b6bf20dfe1964305c2) | [`saque-familia-37-campanha-3.log`](evidencias/v3/saque-familia-37-campanha-3.log) |
| campanha 2 | 16 (lote 1, Quixadá, R$ 320) | `GAFNKMEZDWJQW7LNHY23XF4ADQBRVRUEC52BUDABKAAZFFCKK2IHAOQZ` | 300 BRLt | [`53dc79c4...`](https://stellar.expert/explorer/testnet/tx/53dc79c4f3e8ee2ff021943965e38b60f99abcacecca4ea5e821df8d6a3176aa) | [`saque-familia-16-campanha-2.log`](evidencias/v3/saque-familia-16-campanha-2.log) |
| campanha 2, só com `ctg invoke aid.claim` entre `ctg read --expect` | 22 (lote 1, Arcoverde, R$ 210) | `GD3ZHAVG5HEB3GM7UH33M56VLSVLEFDXKPOWS4LBXCCT3YFW5DGVQJJ6` | 300 BRLt | [`b3675b98...`](https://stellar.expert/explorer/testnet/tx/b3675b984d58c891aa6737574980cd46779fa673d980abf23a561e2b3a209950) | [`saque-ctg-familia-22-campanha-2.log`](evidencias/v3/saque-ctg-familia-22-campanha-2.log) |
| campanha 1, `npm run demo` | 2 (lote 1, Canoas, R$ 120) | `GBXZRYNV5V6FNA2XA36RAOEGAV5L4TZFIPRSTN7XAQPO3HOQ6DOTS7KU` | 500 BRLt | [`395630fc...`](https://stellar.expert/explorer/testnet/tx/395630fccad894bb6af2a6da1d838bad77246f39b03d80a2307ca18ed70e68e5) | [`demo.log`](evidencias/v3/demo.log) |
| campanha 4 (site) | 43 (lote do site, Canoas, R$ 80) | `GARMQQ3FH7JHMMUXH7VVUAKHSV2GN36PHOKHL4HH4KYMXPS74MXGTQOU` | 10 BRLt | [`c61e1e51...`](https://stellar.expert/explorer/testnet/tx/c61e1e51dd4d860e1b0a1687632804f9a613499a0c74fd498622ed174218f530) | [`saque-familia-43-campanha-4-site.log`](evidencias/v3/saque-familia-43-campanha-4-site.log) |

Cada família gerou a prova pelo `npm run familia:prove`, menos a 2, cuja prova saiu do `npm run demo`, que chama a mesma função `makeClaim`; todas em 2,3 s na VM (o tempo da prova e da gravação do pacote, sem as leituras na rede, que vêm antes). Os dois leem as folhas publicadas (`leaves`) e o `stats` da campanha, montam a árvore com as `enrolled` primeiras folhas (o cadastro na abertura), conferem a raiz e o hash dos critérios gravados e usam os municípios na ordem do `stats`. A família 37 pedida na campanha 1 foi recusada pelo `familia:prove` antes da prova ("cadastrada depois da abertura da campanha 1: não está na raiz dela").

### Ataques

| Ataque | Resultado | Onde se vê |
|---|---|---|
| Família de município fora da lista (Novo Hamburgo, R$ 400) tenta a campanha 1 | **sem prova**: o witness falha em `AssertInList` (`criteria.circom:20`); mentindo o município (Canoas), falha em `root === merkle.root` (`main.circom:62`) | [`ataque-municipio-fora-da-lista.log`](evidencias/v3/ataque-municipio-fora-da-lista.log) |
| Família com renda acima do limite (Quixadá, R$ 610) tenta a campanha 2 (até R$ 600) | **sem prova**: o witness falha em `AssertLessEqThan` (`criteria.circom:34`); mentindo a renda (R$ 600), falha na raiz | [`ataque-renda-acima-do-limite.log`](evidencias/v3/ataque-renda-acima-do-limite.log) |
| Família cadastrada depois da abertura (37) tenta a campanha 1 | o `familia:prove` para antes de provar; com a prova gerada à força sobre a raiz atual do cadastro, o contrato recusa: `InvalidProof` (#8), simulação | [`ataque-familia-cadastrada-depois.log`](evidencias/v3/ataque-familia-cadastrada-depois.log) |
| **Prova válida da campanha 1 enviada à campanha 3** (família 3, reservada para as fraudes, elegível nas duas) | simulação: `InvalidProof`; depois, **transação FAILED no ledger** [`bda1d3a6...`](https://stellar.expert/explorer/testnet/tx/bda1d3a65d4fbbeb1e5565fc5b322974bb8f2bbc45af66e0e9e86b77ceb73168), `invokeHostFunctionTrapped`, erro `contrato #8` nos eventos de diagnóstico; campanha 3 continua com 2 saques e o nullifier livre | [`ataque-prova-de-outra-campanha.log`](evidencias/v3/ataque-prova-de-outra-campanha.log) |
| Saque repetido (pacote do saque da demo, campanha 1) | `AlreadyClaimed` (#7), simulação | [`ataque-saque-repetido.log`](evidencias/v3/ataque-saque-repetido.log) |
| Relayer troca o destinatário (família 3, campanha 1) | `InvalidProof` (#8), simulação | [`ataque-destinatario-trocado.log`](evidencias/v3/ataque-destinatario-trocado.log) |
| Prova adulterada (C trocado por A; pontos válidos da curva), campanha 2 (família 15, reservada) | `InvalidProof` (#8), simulação | [`ataque-prova-adulterada.log`](evidencias/v3/ataque-prova-adulterada.log) |
| Prova forjada enviada sem simulação, campanha 1 (família 3) | **transação FAILED** [`54382728...`](https://stellar.expert/explorer/testnet/tx/543827287ab797af41750a56debb0bfda1dc89acb9b50feb61c12d9514da67f4), `contrato #8`; e outra na demo, [`40edad5e...`](https://stellar.expert/explorer/testnet/tx/40edad5eba70f3c71cf86235a44b58c019901d38998d86133b3cb64158d983e9) | [`ataque-tx-failed-prova-forjada.log`](evidencias/v3/ataque-tx-failed-prova-forjada.log), [`demo.log`](evidencias/v3/demo.log) |
| `nullifier + R` (pacote do saque da demo) | `NonCanonicalNullifier` (#5), simulação | [`ataque-nullifier-alias.log`](evidencias/v3/ataque-nullifier-alias.log) |
| Replay, `nullifier + R` e troca de destinatário pela CLI do Caatinga (`ctg invoke` entre `ctg read --expect`; pacotes das famílias 22, já sacado, e 24, que não sacou) | #7, #5 e #8, estado igual antes e depois | [`ataques-ctg-cli.log`](evidencias/v3/ataques-ctg-cli.log) |

Na transação FAILED da prova de outra campanha, o script simula o saque válido na campanha 1 e troca no footprint as chaves `Campaign(1)` e `Spent(1, n)` por `Campaign(3)` e `Spent(3, n)`, com 20% de folga em instruções e taxa, e envia sem nova simulação (`retargetCampaign` em `scripts/attack/common.ts`). Os sinais que o aid monta para a campanha 3 (raiz, escopo e critérios dela) não são os da prova.

As três transações FAILED desta implantação publicaram o nullifier da família 3 na campanha 1 (com carteiras que nunca receberam nada), e a família 3 não sacou em campanha nenhuma: os saques acima são das famílias 1, 2, 16, 22, 37 e 43, e o do site, da 44. É a regra que saiu da lição da primeira implantação (seção [histórico](#versão-3-com-a-chave-de-desenvolvimento-histórico-1012)): as fraudes usam, sem `--family`, famílias reservadas que nunca sacam (a 3, nas campanhas 1 e 3, e a 15, na 2; `ATTACK_FAMILIES` em `scripts/lib/demo-v3.ts`), e o `familia:prove` recusa essas famílias ([`THREAT_MODEL.md`](THREAT_MODEL.md), seção 0).

### Auditoria e validade das entradas

`npm run verify-root`, sem chave nenhuma, recalcula a raiz do cadastro inteiro e, para cada campanha, a raiz da abertura (as `enrolled` primeiras folhas publicadas) e o hash dos critérios a partir dos municípios e da renda publicados, e confere saques, teto e total pago. Sem `--campaign`, audita todas as campanhas existentes, de 1 até a primeira que não existe (os ids são sequenciais, e o contrato não tem contador de campanhas); com `--campaign N`, só a N. A auditoria final rodou sem `--campaign`, depois de todos os saques ([`evidencias/v3/auditoria-verify-root.log`](evidencias/v3/auditoria-verify-root.log)). Situação no fim: campanha 1 com 2 de 8 saques (1.000 BRLt pagos, saldo 3.000 BRLt), campanha 2 com 2 de 9 (600 BRLt, saldo 2.100 BRLt), campanha 3 com 2 de 17 (500 BRLt, saldo 3.750 BRLt), campanha 4 com 2 de 80 (20 BRLt, saldo 780 BRLt).

`npm run orgao:extend -- --campaigns 4` renovou numa transação o código e a instância dos três contratos, a árvore e a página do cadastro, as quatro campanhas e o saldo do aid no token, até o ledger 9.293.062 (cerca de 180 dias, começo de junho de 2027): [`e1b918ab...`](https://stellar.expert/explorer/testnet/tx/e1b918abca88bdfd5798811ea263684ee041929d2cad8a23d3a238d33a1b40e5), 36,08 XLM de teste cobrados ([`evidencias/v3/orgao-extend-ttl.log`](evidencias/v3/orgao-extend-ttl.log)). Custou menos que os 148,61 XLM da primeira implantação porque o código do token e o do aid são os mesmos e já estavam renovados até o ledger 9.287.319 (as entradas de código são compartilhadas por hash); a parte cara foi o código novo do verifier.

### Campanha 4 e o site

O site ([`web/`](../web/), publicado em <https://otavioturatti.github.io/mandacaru/>) roda a v3 sobre a campanha 4. As 100 credenciais do lote do site (segredos, município, renda, folha, se a família se encaixa e por quê não) e tudo o que o navegador precisa para provar (contratos, critérios na ordem gravada, raiz e folhas da abertura, fórmulas e ordem dos sinais) estão em [`../web/public/demo/v3/credenciais-campanha-4.json`](../web/public/demo/v3/credenciais-campanha-4.json), gravado por `npm run site:credentials:v3` ([`evidencias/v3/site-credenciais-v3.log`](evidencias/v3/site-credenciais-v3.log)), que confere tudo contra o contrato e recusa publicar se alguma família do site estiver na raiz de qualquer outra campanha existente (lidas de 1 até a primeira que não existe, porque os ids da demonstração são sequenciais; uma campanha aberta com um id fora da sequência não seria vista). 70 das 100 se encaixam; as outras 30 estão em município fora da lista ou acima de R$ 500. O teto da campanha 4 é 80: as outras 10 elegíveis são dos lotes 1 e 2, com segredos privados, e quem calcula os 70 nullifiers públicos sabe que um saque com outro nullifier é de uma dessas 10. Com os segredos públicos, o site (e qualquer pessoa) vê quais das 100 já sacaram, e a página diz isso logo abaixo do campo de flores; a rede, sozinha, não liga um saque a uma flor. O que limita os saques de demonstração são as 70 credenciais públicas que se encaixam, porque cada uma saca uma vez só (o nullifier dela fica gasto); o teto de 80 conta também as 10 famílias privadas e só seria atingido se todas elas sacassem. Quando as 70 tiverem sacado, o site avisa que não há credencial livre. O pacote do saque da família 43 (credencial nº 1), sem segredo nenhum, está em [`../web/public/demo/v3/saque-ja-feito.json`](../web/public/demo/v3/saque-ja-feito.json), e o site o usa na fraude do saque repetido quando o visitante ainda não sacou.

**Essas credenciais são públicas, de propósito, e por causa delas este aid da testnet é só de demonstração.** Como o cadastro só cresce, elas valem em qualquer campanha deste aid aberta depois delas cujas regras cumpram, não só na 4. As famílias dos lotes 1 e 2 têm os segredos fora do repositório. Os scripts recusam abrir campanha com folhas públicas na raiz sem `--demonstracao` ([`THREAT_MODEL.md`](THREAT_MODEL.md), seção 0).

#### Saque válido pelo código do site

O `npm run site:e2e` usa os módulos de `web/src/lib/`: a prova é gerada pelos módulos do site, sem chave nem segredo do projeto, a carteira que recebe é criada na hora, e quem assina e paga a taxa é uma conta descartável criada pelo friendbot no mesmo momento e jogada fora depois (nenhuma chave do projeto). O número da família só é conhecido porque a demonstração publicou os segredos; a transação não o revela. Para poupar credenciais públicas, nesta implantação só esse saque saiu pelo código do site; os saques pelo navegador foram feitos na primeira implantação da v3 ([`evidencias/v3-chave-dev/site/navegador-testnet.log`](evidencias/v3-chave-dev/site/navegador-testnet.log)).

| Onde | Credencial (família, município, renda) | Prova | Enviada pela conta descartável | Destinatário (carteira criada na hora) | Transação |
|---|---|---|---|---|---|
| `npm run site:e2e` (Node, VM) | nº 2 (44, Porto Alegre/RS, R$ 150) | 2,3 s | `GAHGGKZPKB4G5LMEMUAYGYDZZU5LID4I26KAFB7CRVM5R75G7P4Y3RVO` | `GCNN4YP4YZXJQIEEHHOINJT5VWWASCVMCEA5QSRBACIQV7ELLRUFBNLJ` | [`c70ff732...`](https://stellar.expert/explorer/testnet/tx/c70ff732b16f1f294fb872038372ea4d2438e008bf39a03c3c2dba7a5653e0b4) |

Saída em [`evidencias/v3/site/e2e-testnet.log`](evidencias/v3/site/e2e-testnet.log); registro do Horizon em `evidencias/horizon/` (lista em [`evidencias/v3/site/horizon-registros.log`](evidencias/v3/site/horizon-registros.log)). Depois dele (21:43:11 UTC de 10/12/2026), a campanha 4 ficou com 2 de 80 saques (contando o da família 43), 20 BRLt pagos e 780 BRLt de saldo. **Esses números mudam com o uso do site:** em 12/12/2026 às 22:28 UTC, `stats(4)` dava 3 de 80 saques, 30 BRLt pagos e 770 BRLt de saldo; o terceiro é o saque da credencial nº 3 (família 45), às 23:06:41 UTC de 10/12, gravado para o vídeo ([`8a470817...`](https://stellar.expert/explorer/testnet/tx/8a4708170fe38d233398d1e543d1ba938a263a7557f9b8669dddc102d7306f45)). O site (na linha de números abaixo do campo de flores) e o `npm run verify-root` mostram sempre o valor atual.

#### Fraudes

No `site:e2e`, as cinco fraudes da seção "Tentar enganar" deram o resultado esperado, com o estado conferido antes e depois (nullifier e saldo de quem receberia):

| Fraude | Resultado |
|---|---|
| Sacar duas vezes com a mesma credencial | `AlreadyClaimed` (#7), simulação; nada muda |
| Desviar o dinheiro para outra carteira | `InvalidProof` (#8), simulação, com controle: o pacote original seria aceito |
| Adulterar a prova (o ponto C vira o ponto A) | `InvalidProof` (#8), com o mesmo controle |
| Família de fora da regra tenta sacar | **sem prova**: o witness falha em `AssertInList` (`criteria.circom:20`) com o município fora da lista (nº 8, Curitiba/PR) ou em `AssertLessEqThan` (`criteria.circom:34`) com a renda acima do limite (nº 4, Patos/PB, R$ 790); nenhuma transação |
| Usar a prova numa campanha com outras regras (a 1, Enchente RS) | `InvalidProof` (#8), simulação, com controle; o site aponta a transação FAILED real [`bda1d3a6...`](https://stellar.expert/explorer/testnet/tx/bda1d3a65d4fbbeb1e5565fc5b322974bb8f2bbc45af66e0e9e86b77ceb73168), uma prova válida da campanha 1 enviada à 3 |

A prova válida usada nas fraudes do `site:e2e` (credencial nº 3) não foi enviada naquele momento. A credencial nº 3 sacou depois, às 23:06:41 UTC de 10/12/2026, no saque gravado para o vídeo ([`8a470817...`](https://stellar.expert/explorer/testnet/tx/8a4708170fe38d233398d1e543d1ba938a263a7557f9b8669dddc102d7306f45)); desde então, o nullifier dela na campanha 4 está gasto.

## Versão 3 com a chave de desenvolvimento (histórico, 10/12)

A primeira implantação da v3, às 13:33 UTC de 10/12, com o mesmo código do aid e do token e um verifier com a VK de uma cerimônia de desenvolvimento de uma parte só ([`evidencias/v3/cerimonia-claim-v3.log`](evidencias/v3/cerimonia-claim-v3.log)). Quando as chaves do circuito passaram a vir da cerimônia MPC, aquela VK foi descartada; como nenhum contrato tem `upgrade`, a chave nova pediu o grafo novo acima. Os contratos continuam na testnet, sem mudança: token [`CBGFYIYQ...W4GP`](https://stellar.expert/explorer/testnet/contract/CBGFYIYQ7LU7WPURJYLIZ7MGSA46DZEB4VDJNXFQPCF4B5IHAS7RW4GP), verifier [`CARTMNTQ...RA5A`](https://stellar.expert/explorer/testnet/contract/CARTMNTQQZ4LL2C26QIENVUHXEP3A53MOFATM3GNWXGQNIRSW2RQRA5A) (WASM `f550f550...1aa5`) e aid [`CANNMRP6...Y7UP`](https://stellar.expert/explorer/testnet/contract/CANNMRP6YNTNG4T5DDKJHMRAILRH2V7ZGGOOUTZCDCLADHTLY6EAY7UP), implantados com as identidades `orgao3`, `relayer3` e `doador3` (no `history` do `caatinga.artifacts.json`). Teve as mesmas quatro campanhas e lotes, sete saques pelos scripts (entre eles [`a554e678...`](https://stellar.expert/explorer/testnet/tx/a554e678032d9c00e9a23351ad8132f604ddf2305efcec947f4379ddac3c5cab), da família 1 na campanha 1), cinco pelo código do site (um no `site:e2e` e quatro no Chrome), as mesmas fraudes, com as FAILED [`52458d35...`](https://stellar.expert/explorer/testnet/tx/52458d357f2f69f116531b350fb2ffb1fcc5dcd8ef093b2a146f17b60996ebd3) (prova da campanha 1 enviada à 3) e [`c12643e3...`](https://stellar.expert/explorer/testnet/tx/c12643e37d6babcd9789c0d13d9004b9cf9869e381902c5de0b43c97973c8345) (prova forjada), e a renovação de TTL [`acadef13...`](https://stellar.expert/explorer/testnet/tx/acadef135a854e63bb949481b39daff2b556e6e1d2841f786a3d7d4c3a1c8d62) (148,61 XLM). Todas as saídas, com os links de cada transação, estão em [`evidencias/v3-chave-dev/`](evidencias/v3-chave-dev/), e os registros do Horizon, em [`evidencias/horizon/`](evidencias/horizon/) (lista em [`evidencias/v3-chave-dev/horizon-registros.log`](evidencias/v3-chave-dev/horizon-registros.log)).

**Lição: uma fraude daquela implantação ligou duas carteiras à mesma família.** A `52458d35...` (13:39:05 UTC) publicou o nullifier da família 2 na campanha 1, com a carteira `GDIGXLG5...`; 65 segundos depois, a demo pagou esse mesmo nullifier à carteira `GC2F75EC...` ([`05ace88b...`](https://stellar.expert/explorer/testnet/tx/05ace88bab04eacf45618380d5f09f69c0715ce54c9244cbfb001502252d152a)). O nullifier da família 3 na campanha 1 também ficou na rede, nas duas transações FAILED da prova forjada. As famílias são sintéticas, então ninguém foi exposto. Desde então, as fraudes usam famílias reservadas que nunca sacam, e a implantação atual seguiu essa regra ([`THREAT_MODEL.md`](THREAT_MODEL.md), seção 0).

## Versão 2 (histórico, 7/12)

### Contratos

Implantados em 7/12 pelo `npx ctg deploy --network testnet --source orgao --force` (grafo completo, ver `caatinga.artifacts.json`, que guarda os endereços da v1 no `history` de cada contrato; saída em [`evidencias/v2/deploy-testnet.log`](evidencias/v2/deploy-testnet.log)).

| Contrato | ID |
|---|---|
| token (BRLt) | [`CCAWBZVFFRW7GKTHMCDXS7JZQSN3TUC55UNYNOJEPJ2JTQDZW6YUL4XA`](https://stellar.expert/explorer/testnet/contract/CCAWBZVFFRW7GKTHMCDXS7JZQSN3TUC55UNYNOJEPJ2JTQDZW6YUL4XA) |
| verifier (VK do circuito claim embutida, sem admin e sem upgrade) | [`CCO2HGKZ3VANRGX3JA45XFUPDBBSHBR4BURZCBIGMA7OP3SGAKD6M6FB`](https://stellar.expert/explorer/testnet/contract/CCO2HGKZ3VANRGX3JA45XFUPDBBSHBR4BURZCBIGMA7OP3SGAKD6M6FB) |
| aid | [`CCRAI5HHNRTMWBTL4WZIXAO7LAWXITYBCIBFAPUNJVNCEC47SIANDT6J`](https://stellar.expert/explorer/testnet/contract/CCRAI5HHNRTMWBTL4WZIXAO7LAWXITYBCIBFAPUNJVNCEC47SIANDT6J) |

Identidades: órgão `GDRZLSS7PIF2GYWJOFETXZIG2BFCBATNDP3SNHV3OBFOT63U2FQS6HOG` (admin do aid e do token de teste; o verifier não tem admin), relayer `GACXQ3XBYRQGUHQ5F54UC4SUA62FRZHFQ27R5SP7WW3QBCJJJIAMV2TH`, doador `GBPKQNU7VH76263LNJVAD2WB6NMY2G3BJNMRTMD2222FHM7S3QR3OGAT`.

Em 7/12, o `npm run check:wasm` conferiu que o código que a testnet executa para cada um desses IDs era, byte a byte, o WASM compilado do repositório, e que o aid tinha gravados exatamente esse verifier e esse token ([`evidencias/v2/check-wasm-testnet.log`](evidencias/v2/check-wasm-testnet.log)); desde a v3, esses IDs ficam no `history` do `caatinga.artifacts.json`, e o `check:wasm` confere os da v3. No stellar.expert os três contratos aparecem como "unverified": o explorador não recompila o código, e essa é a conferência equivalente. Como nenhum dos três tem `upgrade`, o resultado não muda depois.

### Validade das entradas (TTL)

Em 7/12, `npm run orgao:extend` renovou numa transação só o código e a instância dos três contratos, a campanha 1, a página da lista dela e o saldo do aid no token:

| Transação | Entradas | Valem até | Taxa |
|---|---|---|---|
| [`2b70bf54...`](https://stellar.expert/explorer/testnet/tx/2b70bf54358772404b2433163ebb1f98ea3ffc2363d7282638b89592550df1b8) | 9 | ledger 9.234.563 (cerca de 180 dias, início de junho de 2027) | 125,49 XLM de teste cobrados (taxa máxima oferecida: 144,32 XLM; quase tudo aluguel do código) |

Saída completa, com o prazo de cada entrada antes e depois, em [`evidencias/v2/ttl-extend-testnet.log`](evidencias/v2/ttl-extend-testnet.log). Os saldos das carteiras (30 dias) e os nullifiers gastos (120 dias) não entram nessa renovação; um nullifier arquivado continua bloqueando o saque.

### Campanha 1: cadastro, abertura e doação (`npm run orgao:setup`)

64 famílias sintéticas, 500 BRLt cada, saque até 5/2/2027 12:24 UTC. Antes de qualquer escrita, o script confere que `scope_of` e `recipient_hash_of` do contrato implantado dão o mesmo valor que os scripts. Saída em [`evidencias/v2/setup-testnet.log`](evidencias/v2/setup-testnet.log).

| Passo | Transação |
|---|---|
| enroll 1 a 32 (o contrato põe cada compromisso na árvore) | [`5e4c8765...`](https://stellar.expert/explorer/testnet/tx/5e4c8765f63d2fc72d3d8dd88a9eec405d57dce72ecdcffded205545c605094e) |
| enroll 33 a 64 | [`fcecd8eb...`](https://stellar.expert/explorer/testnet/tx/fcecd8eb80e35ec0e74626c4bb6a24f9010406d55ae5d99340c7a30de98fa71c) |
| open_campaign (500 BRLt, prazo; a raiz `13007c99...b1ce` é calculada pelo contrato e devolvida) | [`512736b6...`](https://stellar.expert/explorer/testnet/tx/512736b6c08f96dfb2b82bfe81f6819b2bd8e6fe747e2bcc5979c5425c070cce) |
| órgão emite 32.000 BRLt de teste para si | [`5ac03626...`](https://stellar.expert/explorer/testnet/tx/5ac036261c9d4ec7e7ffa132791ef020a094fdf97f1234111139366caa562421) |
| fund: órgão doa 32.000 BRLt para a campanha 1 | [`ea540a5f...`](https://stellar.expert/explorer/testnet/tx/ea540a5fd711f239c15f45e05d07c9ba9e7ce36490f8c28ddb93259370971719) |

O `orgao:setup` confere que a raiz que o contrato devolveu é a da árvore que as famílias montam, e `npm run verify-root` refaz a conta a partir dos 64 compromissos publicados: `13007c99c10b7e960fd409c89dd721daaf0cb288f69504e6cd49d99db368b1ce` ([`evidencias/v2/verify-root-testnet.log`](evidencias/v2/verify-root-testnet.log), depois dos dois primeiros saques abaixo, o da demo e o do `ctg invoke`: 2 de 64, 1.000 BRLt pagos, saldo 31.000 BRLt; o saque gravado para o vídeo veio depois e levou a campanha a 3 de 64, com 30.500 BRLt de saldo, como mostra a retomada da campanha 1 em [`evidencias/v2/scripts-horario-ledger-testnet.log`](evidencias/v2/scripts-horario-ledger-testnet.log)).

### Saques válidos

| | `npm run demo` | só com `ctg invoke` | `npm run demo` gravado para o vídeo |
|---|---|---|---|
| Transação | [`4e5154c7...`](https://stellar.expert/explorer/testnet/tx/4e5154c70a8300c1b78b1bc60bc1d87138492e84575f1ad7561c4f9369e633c5) | [`ed6a1a8e...`](https://stellar.expert/explorer/testnet/tx/ed6a1a8e781c354a32418ae878e5070e3675ff5747f808267abe9a4fe4ff0ff8) | [`53b762e7...`](https://stellar.expert/explorer/testnet/tx/53b762e72368733e2de9d2c5164ee97b017850f49343787ae3b73158d06c2c9c) |
| Família (só sabemos porque a demo gerou os segredos de todas; a transação não revela) | 20 | 50 | 21 |
| Enviada por | relayer `GACXQ3XB...V2TH` | relayer `GACXQ3XB...V2TH` | relayer `GACXQ3XB...V2TH` |
| Destinatário (carteira criada na hora, sem conta prévia na rede) | `GCEC6RC6AM4M64VMUG4UBEC4PGJDLESG3XODFARGBY5AK2UWUTIG3RX6` | `GDEKRCIQEBWAUBYWJUWHLJE6ELZVMDYEQAIS7SNQR3SX6YHMLPE3ZAJL` | `GAHGAPMRQWHBVBFXHOJUK7TV2FIKWDQKVZOMQW226GASYICQ547YVFJH` |
| Valor | 500 BRLt | 500 BRLt | 500 BRLt |
| Saída | [`evidencias/v2/demo-testnet.log`](evidencias/v2/demo-testnet.log) | [`evidencias/v2/saque-ctg-cli-testnet.log`](evidencias/v2/saque-ctg-cli-testnet.log) | [`evidencias/v2/demo-video-testnet.log`](evidencias/v2/demo-video-testnet.log) |

No saque pela CLI, o envio é só `ctg invoke aid.claim`, entre leituras `ctg read --expect` que provam o efeito: antes, campanha com 1 saque, nullifier livre, carteira com saldo 0; depois, 2 saques, nullifier gasto, carteira com 500 BRLt.

### Ataques recusados pelo contrato

Cada ataque mostra o estado antes e depois (nullifier gasto e saldo do destinatário) e espera um erro específico do contrato. São recusados na simulação, então nada chega a ser cobrado nem gravado. Saída em [`evidencias/v2/ataques-testnet.log`](evidencias/v2/ataques-testnet.log) e, pela CLI, em [`evidencias/v2/ataques-ctg-cli-testnet.log`](evidencias/v2/ataques-ctg-cli-testnet.log).

| Ataque | Pelos scripts | Pela CLI (`ctg invoke` entre `ctg read --expect`) |
|---|---|---|
| Prova forjada (o ponto C vira o ponto A) | `InvalidProof` (#8) | |
| Relayer troca o destinatário | `InvalidProof` (#8), com controle: o pacote original seria aceito | `Error(Contract, #8)`, com o mesmo controle |
| Replay do saque da família 20 (scripts) ou 50 (CLI) | `AlreadyClaimed` (#7) | `Error(Contract, #7)` |
| O mesmo saque com `nullifier + R` (issue #339) | `NonCanonicalNullifier` (#5) | `Error(Contract, #5)` |

### Transações FAILED no ledger

Prova forjada bem formada, enviada sem simulação: a rede aceita a transação, o verifier devolve `false`, o aid responde `InvalidProof` (#8) e ela fica registrada como FAILED, com taxa de 26.678 stroops. O nullifier continua livre e a família pode sacar depois.

| Transação | Origem |
|---|---|
| [`cb090fa7...`](https://stellar.expert/explorer/testnet/tx/cb090fa73b5896e2d7a87b1b223d7cba57b1e41f60e4099d2c8fc8fe6ecfddbe) | `npm run demo`, passo 3 |
| [`4ad844a8...`](https://stellar.expert/explorer/testnet/tx/4ad844a8566ae2def250eb1430ee1e7b7c87e049c3adc7b7b94df3b8bceacfd4) | `npm run demo` gravado para o vídeo, passo 3 |
| [`f5c95bda...`](https://stellar.expert/explorer/testnet/tx/f5c95bdaa22ce315f82a2accba363b42d221d61f1e0ab5970c8959e5370e8c60) | `npm run attack:failed-tx` (nos eventos de diagnóstico: contrato #8) |

### Campanha 2: prazo, doação e devolução da sobra

Um ensaio numa campanha separada, com 4 famílias e prazo de 8 minutos (até 7/12 12:36:19 UTC), para mostrar na rede o que só os testes mostravam. Saída completa, com o horário de cada passo, em [`evidencias/v2/prazo-e-devolucao-testnet.log`](evidencias/v2/prazo-e-devolucao-testnet.log).

| Quando | Passo | Resultado |
|---|---|---|
| antes do prazo | enroll de 4 famílias e open_campaign | [`e51d8b62...`](https://stellar.expert/explorer/testnet/tx/e51d8b627a12e4b55bab95bfe972a78049a18780210fd0493f8633d62eb57b08), [`b9fdf5d8...`](https://stellar.expert/explorer/testnet/tx/b9fdf5d8e04754be1ce3b6a4b9f11cdc2aa00be12f80e0859da5bddbb94a9c2b); raiz `1d2f67e1...259c`, calculada pelo contrato |
| | órgão emite e doa 2.000 BRLt | [`6fb5e35c...`](https://stellar.expert/explorer/testnet/tx/6fb5e35cf9b0b8d0cd852e3649c4cb98230bbeedc507afa92d725a2603a99abf), [`9f3a878a...`](https://stellar.expert/explorer/testnet/tx/9f3a878a83c2e1cbd551de18113586b6b67ff0681163bcb244ed5009857670f1) |
| | o doador (outra conta) doa 300 BRLt, assinando só a própria transferência | [`f8c67568...`](https://stellar.expert/explorer/testnet/tx/f8c675686b3d8968343de71a5f18c748d77c6038b327d2a056c8e53ab4299001) (os BRLt de teste foram emitidos para ele em [`dc713959...`](https://stellar.expert/explorer/testnet/tx/dc71395943718b01ab2241f116022aa6b185a011febb56cb78988a5dab74e2a9)); saldo 2.300 BRLt |
| | saque da família 1 | [`8092d802...`](https://stellar.expert/explorer/testnet/tx/8092d802e861aef59eabc84c0a9bd4aee8127c2e37ecec9ac704eba521b25339); saldo 1.800 BRLt |
| | órgão tenta pegar a sobra | recusado na simulação: `ClaimWindowOpen` (#18) |
| | saque da família 2 | [`9d345770...`](https://stellar.expert/explorer/testnet/tx/9d34577017bae712855b060a39312a8b18219a83bd5c5d019ac270fc5efd7e5b); saldo 1.300 BRLt |
| | o doador põe mais 100 BRLt | [`07ce1cf1...`](https://stellar.expert/explorer/testnet/tx/07ce1cf1f4c367f3357ae89212584aadba2a375ef32b2250fc9fe3d91d4dad12) (emissão em [`104209fd...`](https://stellar.expert/explorer/testnet/tx/104209fd3bffe9757c8d0e56060664fead2f9e79cde824c24a8e11a29baf2381)); saldo 1.400 BRLt |
| | órgão tenta de novo pegar a sobra | recusado: `ClaimWindowOpen` (#18) |
| depois do prazo | saque da família 3 | recusado na simulação: `ClaimWindowOver` (#15) |
| | o doador tenta doar mais 100 BRLt | recusado: `ClaimWindowOver` (#15); só a emissão dos BRLt de teste para ele aconteceu ([`60f48e71...`](https://stellar.expert/explorer/testnet/tx/60f48e7164546916af571b3d10085ffc3ede3a3e2c00dad1d1b82ec0f2f1e871)) |
| | reclaim | [`25dc686e...`](https://stellar.expert/explorer/testnet/tx/25dc686e5d0a4b924f367fea8149373175b3e03727c93c35c7190dbbcde20165): 1.400 BRLt devolvidos ao órgão; saldo 0 |
| | reclaim de novo | [`3a89ddcc...`](https://stellar.expert/explorer/testnet/tx/3a89ddcc9036b73e37b1fcfa2dcba2e168edd3fdab2f6eaacc53193ddd606aba): 0 BRLt; a sobra volta uma vez só |
| | verify-root da campanha 2 | raiz confere, 2 de 4 saques, 1.000 BRLt pagos, saldo 0 |

Os 400 BRLt do doador chegaram com as 4 famílias já cobertas pelo órgão e voltaram ao órgão no `reclaim`: o contrato não limita a doação ao que falta pagar (modelo de ameaças, G5). Desde a revisão de 7/12, o `npm run doar` doa só o que falta e recusa campanha já coberta ([`evidencias/v2/doar-limite-testnet.log`](evidencias/v2/doar-limite-testnet.log)).

O roteiro do ensaio errou a leitura do prazo e seguiu sem esperar, então o saque da família 2 e a doação de 100 BRLt rodaram antes do prazo (estão anotados assim no log, e os horários mostram); a parte depois do prazo foi rodada em seguida, com a família 3.

### Campanha 3: abertura conferida antes do envio (revisão de 7/12)

Depois da segunda revisão técnica, o `orgao:setup` passou a simular o `open_campaign` e só enviá-lo se a raiz que o contrato calcularia for a da árvore das famílias, e os scripts passaram a usar o horário do ledger nos prazos. A campanha 3 (4 famílias, prazo de 30 minutos) foi aberta assim. Saída em [`evidencias/v2/scripts-horario-ledger-testnet.log`](evidencias/v2/scripts-horario-ledger-testnet.log), que também mostra a retomada conferindo a raiz gravada das campanhas 1 e 3 sem enviar nada, e o `doar` recusando a campanha 2, já vencida, antes de emitir os BRLt de teste (na tabela acima, a tentativa depois do prazo ainda emitiu os BRLt antes de o contrato recusar).

| Passo | Transação |
|---|---|
| enroll de 4 famílias | [`a31ccd9f...`](https://stellar.expert/explorer/testnet/tx/a31ccd9ff5c3e89c6c092be6797d5624f61b57a58c6c40e3fd96d26981306f82) |
| open_campaign, enviado depois de a simulação dar a raiz da árvore das famílias (`16fee7cc9bd4c648...`) | [`6857e756...`](https://stellar.expert/explorer/testnet/tx/6857e756ed068aeb1d407f2b430ff4529d0f8679487b36ee63b6d363c128e40d) |
| órgão emite 600 BRLt de teste e doa 2.000 BRLt | [`018956e2...`](https://stellar.expert/explorer/testnet/tx/018956e2a99d9913f7cafbf77c9a913d34c337ad8d8279ee9739415a1ae77c37), [`cc6f9328...`](https://stellar.expert/explorer/testnet/tx/cc6f932825020f1493d5b5619d0272788005f7fecb8983ff9948ae766ead8e15) |

### Campanha 4: a do site de demonstração (10/12)

O site ([`web/`](../web/), publicado em <https://otavioturatti.github.io/mandacaru/>) usou, até passar para a v3, uma campanha própria, aberta em 10/12 com `npm run orgao:setup -- --campaign 4 --families 100 --days 60 --batch 32 --amount 10`: 100 famílias sintéticas, 10 BRLt cada, saque até 8/2/2027 12:15 UTC, 1.000 BRLt doados pelo órgão (a campanha inteira coberta). Como na campanha 3, o `open_campaign` só foi enviado depois de a simulação dar a raiz da árvore das famílias. Saída em [`evidencias/v2/site/setup-campanha-4-testnet.log`](evidencias/v2/site/setup-campanha-4-testnet.log).

| Passo | Transação |
|---|---|
| enroll 1 a 32 | [`a44be5d2...`](https://stellar.expert/explorer/testnet/tx/a44be5d234f05f5dc6070183bc744aa9162fbdf48b050fd79d5e4b415e1c7a61) |
| enroll 33 a 64 | [`8e46f96f...`](https://stellar.expert/explorer/testnet/tx/8e46f96f8d4795775bf499934547e0675c9fbb9f92dc3228e2814a7060b90e19) |
| enroll 65 a 96 | [`d7ae6f2b...`](https://stellar.expert/explorer/testnet/tx/d7ae6f2ba7ab2cbfb5268da583863cef73ea6b8243212edd2dcbd06a6ded96b2) |
| enroll 97 a 100 | [`13b70228...`](https://stellar.expert/explorer/testnet/tx/13b702289f106330423b18d58c721750251417923eaf81b25af295c5ee5e4292) |
| open_campaign (10 BRLt, prazo; a raiz `2b75afdccd8bc6c1...f61e` é calculada pelo contrato) | [`f1556b39...`](https://stellar.expert/explorer/testnet/tx/f1556b39720179a03148b15f772356a6a271ca3322889992e91204ae09397d23) |
| órgão emite 1.000 BRLt de teste para si | [`8779c668...`](https://stellar.expert/explorer/testnet/tx/8779c668ff63b947a5fa09bc0055911684e5b7d4b1af23d0e9148d6195a16e7c) |
| fund: órgão doa 1.000 BRLt para a campanha 4 | [`41ed660b...`](https://stellar.expert/explorer/testnet/tx/41ed660bcb042e55152fc91dca397f6f1d71ada7c507b8937db61abfcd1b1185) |
| `npm run orgao:extend -- --ledgers 1036800 --campaigns 4` | [`33149a3a...`](https://stellar.expert/explorer/testnet/tx/33149a3ad096e8717e06d9d735b27062f78cc9eb5c4261a7c96eaaea3cecedda): nada mudou, porque a campanha e a lista recém-criadas já valiam 120 dias, mais que o prazo de saque (taxa cobrada 0,0001149 XLM; [`evidencias/v2/site/ttl-campanha-4-testnet.log`](evidencias/v2/site/ttl-campanha-4-testnet.log)) |

`npm run verify-root -- --campaign 4` refez a raiz a partir dos 100 compromissos publicados, antes de qualquer saque: `2b75afdccd8bc6c1aa217d4b901de9f9a39e7624f821176eec4be0b5da99f61e` ([`evidencias/v2/site/verify-root-campanha-4-testnet.log`](evidencias/v2/site/verify-root-campanha-4-testnet.log)). O painel do site da v2 fazia a mesma conta no navegador de quem o abria.

**As credenciais desta campanha são públicas, de propósito, e só as dela.** `npm run site:credentials` grava os segredos das 100 famílias em [`web/public/demo/credenciais-campanha-4.json`](../web/public/demo/credenciais-campanha-4.json), marcados como credenciais de demonstração, depois de conferir que a lista publicada no contrato é a das famílias geradas, na mesma ordem, e que a raiz gravada é a da árvore dela ([`evidencias/v2/site/credenciais-testnet.log`](evidencias/v2/site/credenciais-testnet.log)). O script recusa qualquer outra campanha; os segredos das campanhas 1 a 3 continuam só em `.secrets/`. Com as credenciais públicas, qualquer pessoa saca os 10 BRLt de teste de uma família ainda livre (é para isso que servem) e calcula o nullifier de cada credencial, então os saques da campanha 4 não são anônimos para ninguém: a demonstração mostra o fluxo e as recusas, não a privacidade.

#### Saques válidos pelo código do site

Os dois saques usam os módulos de `web/src/lib/`: a prova é gerada pelos módulos do site, sem chave nem segredo do projeto (no Node do e2e, na VM, e no navegador), a carteira que recebe é criada na hora, e quem assina e paga a taxa é uma conta descartável criada pelo friendbot no mesmo momento e jogada fora depois (nenhuma chave do projeto).

| | `npm run site:e2e` (Node, VM) | site no Google Chrome |
|---|---|---|
| Transação | [`0be34205...`](https://stellar.expert/explorer/testnet/tx/0be342052ac1e98809c2239a68a1aa821a397219a52ca78e1a4f8f046916c115) | [`b6451769...`](https://stellar.expert/explorer/testnet/tx/b6451769b13b18c6083a5d326208a2b582bbbb54d5ed84ea932b744f3b6a6717) |
| Credencial de demonstração | nº 1 | nº 5 |
| Enviada pela conta descartável | `GBDXQ5U5WJIBRBHSIN3JQA3SAMFFJNCFJLII44JYDELBCPW7N5VXZ6BO` | `GCSBS5MGPCSNES6K6MRRJJ7PD5EASG7LSX7F57RIQGO3M2N6Q2ZCNWEH` |
| Destinatário (carteira criada na hora) | `GD3QSHLQJFBH5JIQKSZ3BJN52RASR3IZQWSKSC2EGJZDRBLQD5S5G6YC` | `GCQ7PR2KT7HGQIDH56NAFQSIANXJW6YBSAIPL7JPCJDYCMPCF36G2GPL` |
| Prova Groth16 gerada em | 2,1 s | 1,1 s |
| Valor | 10 BRLt | 10 BRLt |
| Saída | [`evidencias/v2/site/e2e-testnet.log`](evidencias/v2/site/e2e-testnet.log) | [`evidencias/v2/site/navegador-testnet.log`](evidencias/v2/site/navegador-testnet.log) |

Depois dos dois, a campanha 4 ficou com 2 de 100 saques, 20 BRLt pagos e 980 BRLt de saldo, conferidos por leituras independentes no fim do log do navegador. O pacote do saque do e2e (sem segredo nenhum: campanha, destinatário, nullifier e prova) está em [`web/public/demo/saque-ja-feito.json`](../web/public/demo/saque-ja-feito.json), e o site da v2 o usava na fraude (a) quando o visitante ainda não tinha sacado; desde a v3, o site usa o pacote de `web/public/demo/v3/`.

Depois do redesenho visual do site, mais dois saques pelo Google Chrome, com o mesmo código de `web/src/lib/` e a mesma conta descartável criada na hora para enviar cada um:

| | Credencial | Prova gerada em | Transação |
|---|---|---|---|
| Saque e fraudes conferidos na nova interface | nº 22 | 2,0 s | [`2ac4b549...`](https://stellar.expert/explorer/testnet/tx/2ac4b549bd812d0b120f40d16d2346d828e8b716c10f327314c39a4a4144483c) |
| Saque das capturas de tela finais | nº 52 | 2,6 s | [`91f7483e...`](https://stellar.expert/explorer/testnet/tx/91f7483e0e8e66df284bb8cb38216fd1d3c8ef659a74a31830b28eaf1db3e9b5) |

Com eles, a campanha 4 ficou com 4 de 100 saques, 40 BRLt pagos e 960 BRLt de saldo, conferidos por leituras independentes no fim de [`evidencias/v2/site/navegador-redesenho-testnet.log`](evidencias/v2/site/navegador-redesenho-testnet.log); os registros das duas transações estão em `evidencias/horizon/`.

#### Fraudes, só simuladas

Nos dois casos, as três fraudes da seção 3 do site foram recusadas pelo contrato na simulação, com o estado conferido antes e depois:

| Fraude | Resultado |
|---|---|
| (a) repetir um saque já feito | `AlreadyClaimed` (#7) |
| (b) trocar o destinatário de uma prova válida e ainda não usada | `InvalidProof` (#8), com controle: o pacote original seria aceito |
| (c) adulterar a prova (o ponto C vira o ponto A) | `InvalidProof` (#8), com o mesmo controle |

As versões enviadas de verdade, que viram transações FAILED no ledger, estão na seção [Transações FAILED no ledger](#transações-failed-no-ledger), acima; o site da v2 apontava para elas (o da v3 aponta para as FAILED da v3).

## Versão 1 (histórico, 5/12)

O grafo abaixo continua na testnet. O `check:wasm` atual confere os contratos da v3 (os da primeira implantação da v3, da v2 e da v1 ficam no `history` do `caatinga.artifacts.json`, que o script não lê); a conferência da v1 está em [`evidencias/check-wasm-testnet.log`](evidencias/check-wasm-testnet.log), de 5/12, e o código está na tag `v1-testnet`. Na v1, o órgão informava a raiz em `open_campaign`, havia um saldo único (pool) para todas as campanhas, sem prazo, e o verifier tinha `admin` e `upgrade`, com o órgão como admin.

### Contratos

Implantados pelo `npx ctg deploy --network testnet --source orgao` (grafo completo, ver `caatinga.artifacts.json`).

| Contrato | ID |
|---|---|
| token (BRLt) | [`CAN5WIAWCNRDEWHGIYPDM7TU66NA4XFPE3EL5J3PEYS5TNOFAPRWGLLC`](https://stellar.expert/explorer/testnet/contract/CAN5WIAWCNRDEWHGIYPDM7TU66NA4XFPE3EL5J3PEYS5TNOFAPRWGLLC) |
| verifier (VK do circuito claim embutida) | [`CBGZS5JAICM5FO3F5K3YZYVX5LIRDEKNXSW2XYW3RQTZ5IKGURG5FHPX`](https://stellar.expert/explorer/testnet/contract/CBGZS5JAICM5FO3F5K3YZYVX5LIRDEKNXSW2XYW3RQTZ5IKGURG5FHPX) |
| aid | [`CCJXDVSJ3IV2H5JAFEIB3QEPV3NWIDWBP2R5R7FEWXMTOUHKAR7LI4PL`](https://stellar.expert/explorer/testnet/contract/CCJXDVSJ3IV2H5JAFEIB3QEPV3NWIDWBP2R5R7FEWXMTOUHKAR7LI4PL) |

Identidades: órgão `GDRZLSS7PIF2GYWJOFETXZIG2BFCBATNDP3SNHV3OBFOT63U2FQS6HOG` (admin dos três contratos), relayer `GACXQ3XBYRQGUHQ5F54UC4SUA62FRZHFQ27R5SP7WW3QBCJJJIAMV2TH`.

Em 5/12, no commit `ea0e382` com as correções da segunda revisão (que viraram o commit `6505ec9`), o `npm run check:wasm` conferiu que o código que a testnet executa para cada um desses IDs era, byte a byte, o WASM compilado do repositório, e que o aid tinha gravados exatamente esse verifier e esse token ([`evidencias/check-wasm-testnet.log`](evidencias/check-wasm-testnet.log)). A tag `v1-testnet` (commit `9ad0979`, de 7/12) veio depois: no código dos contratos, ela só difere de `6505ec9` num comentário do `contracts/aid/src/lib.rs` e nos testes. Não rodamos o `check:wasm` num clone da tag.

No stellar.expert os três contratos aparecem como "unverified": o explorador não recompila o código. A conferência equivalente foi esse `npm run check:wasm` de 5/12, que comparou o WASM compilado com o que a testnet executa ([`evidencias/check-wasm-testnet.log`](evidencias/check-wasm-testnet.log)).

#### Validade das entradas (TTL)

Na testnet, toda entrada persistente tem prazo. O verifier nasceu com o mínimo da rede (cerca de 7 dias, até o ledger 6.207.518) e nenhuma chamada o renova. Em 5/12, `npm run orgao:extend` renovou numa transação só o código e a instância dos três contratos, a lista e a campanha 1 e o saldo do pool:

| Transação | Entradas | Valem até | Taxa |
|---|---|---|---|
| [`3bced58b...`](https://stellar.expert/explorer/testnet/tx/3bced58b3dbb4c9332a0f1309f27f6c8b20cc66bcbcfd68d3aeaa5b72b3f3ff9) | 9 | ledger 9.197.338 (cerca de 180 dias, início de junho de 2027) | 102,04 XLM de teste cobrados (taxa máxima oferecida: 117,36 XLM; quase tudo aluguel do armazenamento) |

Saída completa, com o prazo de cada entrada antes e depois, em [`evidencias/ttl-extend-testnet.log`](evidencias/ttl-extend-testnet.log). Os saldos das carteiras (30 dias) e os nullifiers gastos (120 dias) não entram nessa renovação.

### Campanha 1: cadastro, abertura e pool (`npm run orgao:setup`)

64 famílias sintéticas, 500 BRLt cada. Antes de qualquer escrita, o script confere que `scope_of` e `recipient_hash_of` do contrato implantado dão o mesmo valor que os scripts.

| Passo | Transação |
|---|---|
| enroll 1 a 16 | [`f2bc89c5...`](https://stellar.expert/explorer/testnet/tx/f2bc89c59e9f2cdc88ab8fbb072cdc27e90c198e9549ade03b42436bbffbb22d) |
| enroll 17 a 32 | [`de105f90...`](https://stellar.expert/explorer/testnet/tx/de105f90520eb59e0d713c7a6ce95007cfa84ea1e534ca5ee90533c7571674a3) |
| enroll 33 a 48 | [`9704fba1...`](https://stellar.expert/explorer/testnet/tx/9704fba1249d7740d149d8004df186d684d598963a566c3f8145fe739c6bd312) |
| enroll 49 a 64 | [`29f8688c...`](https://stellar.expert/explorer/testnet/tx/29f8688c2dd2a1206f928345fd530bb43877016d64464f75da1420f1184973f7) |
| open_campaign (raiz `1f3a0834...f078`, 500 BRLt) | [`b4a496d8...`](https://stellar.expert/explorer/testnet/tx/b4a496d8a91d0e74a9ccb786ae64a3f9d8bb0b34d4fcf99e34873f22321de1cb) |
| mint de 32.000 BRLt para o aid | [`d7aaa0d7...`](https://stellar.expert/explorer/testnet/tx/d7aaa0d7c2304f881136bde84f04de91bf98c775f455fd265bf389f2a1bf0808) |

`npm run verify-root` recalcula a raiz a partir dos 64 compromissos publicados e confere: `1f3a0834b6e2739239637f3ae256ab7b1e3a421b741e2abf404bc14c778cf078`.

### Primeiro saque válido

A família 7 gerou uma carteira nova, provou que é uma das 64 sem dizer qual, e entregou o pacote ao relayer, que enviou o saque. Nem a família nem a carteira assinaram nada. Só sabemos que foi a família 7 porque a demo gerou os segredos de todas; a transação não revela isso.

| | |
|---|---|
| Transação | [`208631bf...`](https://stellar.expert/explorer/testnet/tx/208631bf2bf47f3ebd78635f129b14b9fbace14e505210c6823c8aabb55126f7) |
| Enviada por | relayer `GACXQ3XB...V2TH` |
| Destinatário | `GCN72WLVYZL3MOJXG3JV7DIVHR7MZVVX5KB5V2EESXSQN5UH4NHHQYG3` (carteira criada na hora, sem conta prévia na rede) |
| Valor | 500 BRLt |
| Nullifier | `21262579418305310824243154191103799390503940142861144045484245125879572426946` (hex `2f023187941db5aa30c10d21b858cc7ead2a3dd12e1a9881d3dff2bb445b70c2`) |

Conferência pelo Caatinga, depois do saque:

```text
$ npx ctg read aid.is_spent --network testnet --source relayer --no-resolve-aliases --expect true -- --campaign_id 1 --nullifier_hash 21262579418305310824243154191103799390503940142861144045484245125879572426946
✔ Expect passed for aid.is_spent
$ npx ctg read token.balance --network testnet --source relayer --no-resolve-aliases --expect '"5000000000"' -- --id GCN72WLVYZL3MOJXG3JV7DIVHR7MZVVX5KB5V2EESXSQN5UH4NHHQYG3
✔ Expect passed for token.balance
```

#### Um saque válido enviado só com `ctg invoke`

`npm run relayer:submit:ctg` faz o mesmo saque do relayer, e o envio é só `ctg invoke aid.claim`, entre leituras `ctg read --expect` que provam o efeito (o script usa ainda `stellar keys address` e o Horizon, para achar o hash da transação). A família 50 gerou uma carteira nova e a prova; o relayer enviou; ninguém da família assinou.

| | |
|---|---|
| Transação | [`e3b75a01...`](https://stellar.expert/explorer/testnet/tx/e3b75a01b20c6bc6952ae56b6fab8d36b6c408d2b4fef9d22590a7357f304eec) |
| Enviada por | relayer `GACXQ3XB...V2TH` |
| Destinatário | `GDMTBCEIVNGDZOKRQGFWDLZGNEEYEG2SPSHCHL5CR5IAST4HGQZJ7XTT` (carteira criada na hora) |
| Antes | campanha 1 com 7 saques, nullifier livre, carteira com saldo 0 |
| Depois | campanha 1 com 8 saques, nullifier gasto, carteira com 500 BRLt |

Saída completa em [`evidencias/saque-ctg-cli-testnet.log`](evidencias/saque-ctg-cli-testnet.log). O `ctg invoke` não imprime o hash da transação, então o script o busca no Horizon (naquela versão, a transação mais recente do relayer, que tinha de ser daquele momento; hoje, entre as últimas transações bem-sucedidas do relayer, a que chama `aid.claim` com a campanha e o nullifier do pacote).

### Ataques recusados pelo contrato

Cada ataque mostra o estado antes e depois (nullifier gasto e saldo do destinatário) e espera um erro específico do contrato. Os quatro são recusados na simulação, então nada chega a ser cobrado nem gravado. Saída completa em [`evidencias/ataques-testnet.log`](evidencias/ataques-testnet.log) (o trecho do `attack:failed-tx` nesse arquivo é da versão anterior, com ponto fora da curva, e a atual está na seção das transações FAILED; o rótulo do `attack:tampered` ali era "prova adulterada", com o mesmo ataque: C vira A).

| Ataque | O que o atacante faz | Resposta do contrato |
|---|---|---|
| `npm run attack:tampered` | Forja a prova de uma família que ainda não sacou: o ponto C vira o ponto A (pontos válidos da curva, mas a equação do Groth16 não fecha) | `InvalidProof` (#8) |
| `npm run attack:swap-recipient` | Relayer desonesto mantém a prova e troca o destinatário por outro endereço (uma carteira aleatória do atacante) | `InvalidProof` (#8), o ladrão não recebe |
| `npm run attack:replay` | Reenvia o saque da família 7, que já aconteceu | `AlreadyClaimed` (#7) |
| `npm run attack:alias` | Reenvia o saque da família 7 com `nullifier + R` (na conversão para `Fr` feita pelo aid, `n + R` vira `n` e o verifier aceita a prova; issue #339 do Caatinga) | `NonCanonicalNullifier` (#5) |

Nos dois primeiros, o mesmo pacote sem alteração é simulado antes como controle e seria aceito.

#### Os mesmos ataques pela CLI do Caatinga

`npm run attack:cli -- <pacote já sacado> <pacote ainda não sacado>` repete três ataques só com a CLI: cada um é um `ctg invoke aid.claim` que falha com o erro esperado, entre dois `ctg read --expect` (número de saques da campanha, nullifier gasto ou não, saldo de quem receberia) que provam que nada mudou. Antes, o script exige que o primeiro pacote esteja gasto e o segundo livre, e confere com `ctg read aid.claim` (só simulação) que o segundo, com o destinatário original, seria aceito: assim a recusa do terceiro ataque vem da troca do destinatário, não de um pacote inválido. Leitura vazia conta como falha. Saída completa em [`docs/evidencias/ataques-ctg-cli-testnet.log`](evidencias/ataques-ctg-cli-testnet.log).

| Ataque | `ctg invoke aid.claim` |
|---|---|
| Replay do saque da família 7 (destinatário `GCN72WLV...QYG3`) | `Error(Contract, #7)` `AlreadyClaimed` |
| Mesmo saque com `nullifier + R` | `Error(Contract, #5)` `NonCanonicalNullifier` |
| Relayer troca o destinatário pelo próprio endereço (família que ainda não sacou) | `Error(Contract, #8)` `InvalidProof` |

### Transações FAILED no ledger

`npm run attack:failed-tx` simula um saque válido de uma família que ainda não sacou, monta a mesma transação com a prova adulterada e envia sem simular de novo. A rede aceita a transação, o contrato recusa durante a execução e ela fica registrada como FAILED, com taxa de 26.643 stroops. O nullifier continua livre e a família pode sacar depois. Há dois tipos no ledger.

**Prova forjada bem formada** (versão atual do `attack:failed-tx` e da demo): o ponto C vira o ponto A. Os três continuam pontos válidos da curva, então o host aceita a codificação; a equação de verificação do Groth16 não fecha, o verifier devolve `false` e o aid responde `InvalidProof`. Nos eventos aparece só o erro do aid. Saída do script em [`evidencias/failed-tx-prova-forjada.log`](evidencias/failed-tx-prova-forjada.log).

| Transação | Origem | Erros nos eventos |
|---|---|---|
| [`bfe9ef2f...`](https://stellar.expert/explorer/testnet/tx/bfe9ef2fbfd18b8af2bef4837459d5b54080ead1599ac09e607bb4ca3fe14747) | `attack:failed-tx` | contrato #8 |
| [`1a9ad7e8...`](https://stellar.expert/explorer/testnet/tx/1a9ad7e8d03691827c213121ace49f45fb777535c638250941fe24ea589e5966) | demo, passo 3 | contrato #8 |
| [`45a16149...`](https://stellar.expert/explorer/testnet/tx/45a16149e1e19db2863f2ed169bf8094969ae971bdfc68f5cb951794db60a925) | demo, passo 3 | contrato #8 |
| [`01a329b9...`](https://stellar.expert/explorer/testnet/tx/01a329b91e1cd8f5fe5dd36627e1e9eb491f235461bbee40a71ec378f92e7a14) | demo, passo 3 | contrato #8 |

**Ponto fora da curva** (versão anterior): um byte da prova trocado tira o ponto da curva. O host recusa a codificação (`Crypto/InvalidInput`) antes de qualquer pairing, e o aid devolve o próprio erro (`contrato #8`).

| Transação | Origem | Status | Erros nos eventos |
|---|---|---|---|
| [`794aede8...`](https://stellar.expert/explorer/testnet/tx/794aede8fe1dd38f18ad8b5671d4be992a429ae04996ce3c21c3e835ec16ac54) | `attack:failed-tx` | FAILED (`invokeHostFunctionTrapped`) | `sceCrypto/scecInvalidInput`, contrato #8 |
| [`a6ddc801...`](https://stellar.expert/explorer/testnet/tx/a6ddc801ae8e6ef7e0b597f67648ebcf7fdffc09a0003581c3df7f26bfe5f4ed) | `attack:failed-tx` | FAILED (`invokeHostFunctionTrapped`) | `sceCrypto/scecInvalidInput`, contrato #8 |
| [`3218524f...`](https://stellar.expert/explorer/testnet/tx/3218524f2380c06553b91b8a43a88f7b8b0119980daac8701db1e851db701dd0) | `attack:failed-tx` | FAILED (`invokeHostFunctionTrapped`) | `sceCrypto/scecInvalidInput`, contrato #8 |

### `npm run demo` (o roteiro do vídeo)

`npm run demo` faz, em sequência e com pausas: um saque real de uma família que ainda não sacou, uma prova forjada enviada direto para a rede (vira transação FAILED), o relayer trocando o destinatário (recusado na simulação), o replay do saque (recusado) e a auditoria dos totais, que o script confere (exatamente um saque e um valor a mais). Antes de enviar qualquer coisa, ele acha duas famílias que ainda não sacaram. As três primeiras execuções usaram a versão anterior do passo 3 (ponto fora da curva).

| Execução | Saque | Passo 3 (FAILED) |
|---|---|---|
| 5/12, teste da demo (família 20) | [`32022563...`](https://stellar.expert/explorer/testnet/tx/32022563a9af5d2242e3d3cf3232c8ac2cb32fcc35356482c44d1b2fceb4f594) | [`ddd1ab81...`](https://stellar.expert/explorer/testnet/tx/ddd1ab81898ddc9e1a224f9ac50e5e15e1b348492647dad6689a46221f18ebc9) |
| 5/12, primeira gravação de terminal (família 21) | [`2931e456...`](https://stellar.expert/explorer/testnet/tx/2931e456bc0893ffe4eedf3f7f46561a29abaa11ff1a4744c83d23a7e8794b84) | [`53425c9c...`](https://stellar.expert/explorer/testnet/tx/53425c9cfd8ae6a051354b79a1e9c0229ccaf1f99d23de992adc57d97d78953f) |
| 5/12, gravação de backup do vídeo (família 22) | [`88cc1f9d...`](https://stellar.expert/explorer/testnet/tx/88cc1f9d140b41c413f8e20b8047630b0ec08f679013fbb6dccdbd8b3c4740d0) | [`9da88804...`](https://stellar.expert/explorer/testnet/tx/9da88804775c0a761b970fc06cef71df3cc40e9d7781d5cb35c5eb6940f460ab) |
| 5/12, verificação depois das correções (prova forjada bem formada) | [`e986511f...`](https://stellar.expert/explorer/testnet/tx/e986511fbbbcda6ce36d54a47befa53ef00e5950d210cb8528d533675e6ba38e) | [`1a9ad7e8...`](https://stellar.expert/explorer/testnet/tx/1a9ad7e8d03691827c213121ace49f45fb777535c638250941fe24ea589e5966) |
| 5/12, segunda verificação | [`a8e291f8...`](https://stellar.expert/explorer/testnet/tx/a8e291f8ecc6a10aae692c2ef88840386864355cc7e28d15bc85915b6e969ae1) | [`45a16149...`](https://stellar.expert/explorer/testnet/tx/45a16149e1e19db2863f2ed169bf8094969ae971bdfc68f5cb951794db60a925) |
| 5/12, gravação do vídeo reserva, versão final da demo (família 25) | [`2e3e8bee...`](https://stellar.expert/explorer/testnet/tx/2e3e8bee0e648decaa7bd3c6a0299345be823b67535738fc95f66855b4fe9dee) | [`01a329b9...`](https://stellar.expert/explorer/testnet/tx/01a329b91e1cd8f5fe5dd36627e1e9eb491f235461bbee40a71ec378f92e7a14) |

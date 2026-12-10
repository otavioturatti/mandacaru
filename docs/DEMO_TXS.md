# Transações da demo na testnet

Tudo abaixo aconteceu na testnet da Stellar. As transações podem ser conferidas no stellar.expert; os ataques recusados na simulação não viram transação, e a saída deles está em [`evidencias/v2/`](evidencias/v2/) (v2) e em [`evidencias/`](evidencias/) (v1).

A testnet é reiniciada de tempos em tempos, e aí esses links deixam de abrir. Por isso guardamos o registro do Horizon de cada transação citada aqui e no README (envelope, resultado, taxa cobrada, ledger e horário) em [`evidencias/horizon/`](evidencias/horizon/), um arquivo `<hash>.json` por transação.

Há duas versões implantadas. A **v2** (7/12), descrita primeiro, é a atual: o contrato calcula a raiz, cada campanha tem saldo e prazo, e o verifier não tem `upgrade`. A **v1** (5/12) continua na testnet e está documentada no fim, como histórico; o código dela está na tag `v1-testnet`.

## Versão 2 (atual)

### Contratos

Implantados em 7/12 pelo `npx ctg deploy --network testnet --source orgao --force` (grafo completo, ver `caatinga.artifacts.json`, que guarda os endereços da v1 no `history` de cada contrato; saída em [`evidencias/v2/deploy-testnet.log`](evidencias/v2/deploy-testnet.log)).

| Contrato | ID |
|---|---|
| token (BRLt) | [`CCAWBZVFFRW7GKTHMCDXS7JZQSN3TUC55UNYNOJEPJ2JTQDZW6YUL4XA`](https://stellar.expert/explorer/testnet/contract/CCAWBZVFFRW7GKTHMCDXS7JZQSN3TUC55UNYNOJEPJ2JTQDZW6YUL4XA) |
| verifier (VK do circuito claim embutida, sem admin e sem upgrade) | [`CCO2HGKZ3VANRGX3JA45XFUPDBBSHBR4BURZCBIGMA7OP3SGAKD6M6FB`](https://stellar.expert/explorer/testnet/contract/CCO2HGKZ3VANRGX3JA45XFUPDBBSHBR4BURZCBIGMA7OP3SGAKD6M6FB) |
| aid | [`CCRAI5HHNRTMWBTL4WZIXAO7LAWXITYBCIBFAPUNJVNCEC47SIANDT6J`](https://stellar.expert/explorer/testnet/contract/CCRAI5HHNRTMWBTL4WZIXAO7LAWXITYBCIBFAPUNJVNCEC47SIANDT6J) |

Identidades: órgão `GDRZLSS7PIF2GYWJOFETXZIG2BFCBATNDP3SNHV3OBFOT63U2FQS6HOG` (admin do aid e do token de teste; o verifier não tem admin), relayer `GACXQ3XBYRQGUHQ5F54UC4SUA62FRZHFQ27R5SP7WW3QBCJJJIAMV2TH`, doador `GBPKQNU7VH76263LNJVAD2WB6NMY2G3BJNMRTMD2222FHM7S3QR3OGAT`.

`npm run check:wasm` confere que o código que a testnet executa para cada um desses IDs é, byte a byte, o WASM compilado deste repositório, e que o aid tem gravados exatamente esse verifier e esse token ([`evidencias/v2/check-wasm-testnet.log`](evidencias/v2/check-wasm-testnet.log)). No stellar.expert os três contratos aparecem como "unverified": o explorador não recompila o código, e essa é a conferência equivalente. Como nenhum dos três tem `upgrade`, o resultado não muda depois.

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

O site ([`web/`](../web/), publicado em <https://otavioturatti.github.io/mandacaru/>) usa uma campanha própria, aberta em 10/12 com `npm run orgao:setup -- --campaign 4 --families 100 --days 60 --batch 32 --amount 10`: 100 famílias sintéticas, 10 BRLt cada, saque até 8/2/2027 12:15 UTC, 1.000 BRLt doados pelo órgão (a campanha inteira coberta). Como na campanha 3, o `open_campaign` só foi enviado depois de a simulação dar a raiz da árvore das famílias. Saída em [`evidencias/v2/site/setup-campanha-4-testnet.log`](evidencias/v2/site/setup-campanha-4-testnet.log).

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

`npm run verify-root -- --campaign 4` refez a raiz a partir dos 100 compromissos publicados, antes de qualquer saque: `2b75afdccd8bc6c1aa217d4b901de9f9a39e7624f821176eec4be0b5da99f61e` ([`evidencias/v2/site/verify-root-campanha-4-testnet.log`](evidencias/v2/site/verify-root-campanha-4-testnet.log)). O painel do site faz a mesma conta no navegador de quem o abre.

**As credenciais desta campanha são públicas, de propósito, e só as dela.** `npm run site:credentials` grava os segredos das 100 famílias em [`web/public/demo/credenciais-campanha-4.json`](../web/public/demo/credenciais-campanha-4.json), marcados como credenciais de demonstração, depois de conferir que a lista publicada no contrato é a das famílias geradas, na mesma ordem, e que a raiz gravada é a da árvore dela ([`evidencias/v2/site/credenciais-testnet.log`](evidencias/v2/site/credenciais-testnet.log)). O script recusa qualquer outra campanha; os segredos das campanhas 1 a 3 continuam só em `.secrets/`. Com as credenciais públicas, qualquer pessoa saca os 10 BRLt de teste de uma família ainda livre (é para isso que servem) e calcula o nullifier de cada credencial, então os saques da campanha 4 não são anônimos para ninguém: a demonstração mostra o fluxo e as recusas, não a privacidade.

#### Saques válidos pelo código do site

Os dois saques usam os módulos de `web/src/lib/`: a prova é gerada fora de qualquer máquina do projeto (no Node do teste e no navegador), a carteira que recebe é criada na hora, e quem assina e paga a taxa é uma conta descartável criada pelo friendbot no mesmo momento e jogada fora depois (nenhuma chave do projeto).

| | `npm run site:e2e` (Node, VM) | site no Google Chrome |
|---|---|---|
| Transação | [`0be34205...`](https://stellar.expert/explorer/testnet/tx/0be342052ac1e98809c2239a68a1aa821a397219a52ca78e1a4f8f046916c115) | [`b6451769...`](https://stellar.expert/explorer/testnet/tx/b6451769b13b18c6083a5d326208a2b582bbbb54d5ed84ea932b744f3b6a6717) |
| Credencial de demonstração | nº 1 | nº 5 |
| Enviada pela conta descartável | `GBDXQ5U5WJIBRBHSIN3JQA3SAMFFJNCFJLII44JYDELBCPW7N5VXZ6BO` | `GCSBS5MGPCSNES6K6MRRJJ7PD5EASG7LSX7F57RIQGO3M2N6Q2ZCNWEH` |
| Destinatário (carteira criada na hora) | `GD3QSHLQJFBH5JIQKSZ3BJN52RASR3IZQWSKSC2EGJZDRBLQD5S5G6YC` | `GCQ7PR2KT7HGQIDH56NAFQSIANXJW6YBSAIPL7JPCJDYCMPCF36G2GPL` |
| Prova Groth16 gerada em | 2,1 s | 1,1 s |
| Valor | 10 BRLt | 10 BRLt |
| Saída | [`evidencias/v2/site/e2e-testnet.log`](evidencias/v2/site/e2e-testnet.log) | [`evidencias/v2/site/navegador-testnet.log`](evidencias/v2/site/navegador-testnet.log) |

Depois dos dois, a campanha 4 ficou com 2 de 100 saques, 20 BRLt pagos e 980 BRLt de saldo, conferidos por leituras independentes no fim do log do navegador. O pacote do saque do e2e (sem segredo nenhum: campanha, destinatário, nullifier e prova) está em [`web/public/demo/saque-ja-feito.json`](../web/public/demo/saque-ja-feito.json), e o site o usa na fraude (a) quando o visitante ainda não sacou.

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

As versões enviadas de verdade, que viram transações FAILED no ledger, estão na seção [Transações FAILED no ledger](#transações-failed-no-ledger), acima; o site aponta para elas.

## Versão 1 (histórico, 5/12)

O grafo abaixo continua na testnet. O `check:wasm` atual confere os contratos da v2; a conferência da v1 está em [`evidencias/check-wasm-testnet.log`](evidencias/check-wasm-testnet.log), de 5/12, e o código está na tag `v1-testnet`. Na v1, o órgão informava a raiz em `open_campaign`, havia um saldo único (pool) para todas as campanhas, sem prazo, e o verifier tinha `admin` e `upgrade`, com o órgão como admin.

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

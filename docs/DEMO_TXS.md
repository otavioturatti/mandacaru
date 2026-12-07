# Transações da demo na testnet

Tudo abaixo aconteceu na testnet da Stellar. As transações podem ser conferidas no stellar.expert; os ataques recusados na simulação não viram transação, e a saída deles está em [`evidencias/`](evidencias/).

A testnet é reiniciada de tempos em tempos, e aí esses links deixam de abrir. Por isso guardamos o registro do Horizon de cada transação citada aqui e no README (envelope, resultado, taxa cobrada, ledger e horário) em [`evidencias/horizon/`](evidencias/horizon/), um arquivo `<hash>.json` por transação.

## Contratos

Implantados pelo `npx ctg deploy --network testnet --source orgao` (grafo completo, ver `caatinga.artifacts.json`).

| Contrato | ID |
|---|---|
| token (BRLt) | [`CAN5WIAWCNRDEWHGIYPDM7TU66NA4XFPE3EL5J3PEYS5TNOFAPRWGLLC`](https://stellar.expert/explorer/testnet/contract/CAN5WIAWCNRDEWHGIYPDM7TU66NA4XFPE3EL5J3PEYS5TNOFAPRWGLLC) |
| verifier (VK do circuito claim embutida) | [`CBGZS5JAICM5FO3F5K3YZYVX5LIRDEKNXSW2XYW3RQTZ5IKGURG5FHPX`](https://stellar.expert/explorer/testnet/contract/CBGZS5JAICM5FO3F5K3YZYVX5LIRDEKNXSW2XYW3RQTZ5IKGURG5FHPX) |
| aid | [`CCJXDVSJ3IV2H5JAFEIB3QEPV3NWIDWBP2R5R7FEWXMTOUHKAR7LI4PL`](https://stellar.expert/explorer/testnet/contract/CCJXDVSJ3IV2H5JAFEIB3QEPV3NWIDWBP2R5R7FEWXMTOUHKAR7LI4PL) |

Identidades: órgão `GDRZLSS7PIF2GYWJOFETXZIG2BFCBATNDP3SNHV3OBFOT63U2FQS6HOG` (admin dos três contratos), relayer `GACXQ3XBYRQGUHQ5F54UC4SUA62FRZHFQ27R5SP7WW3QBCJJJIAMV2TH`.

`npm run check:wasm` confere que o código que a testnet executa para cada um desses IDs é, byte a byte, o WASM compilado deste repositório, e que o aid tem gravados exatamente esse verifier e esse token ([`evidencias/check-wasm-testnet.log`](evidencias/check-wasm-testnet.log)).

No stellar.expert os três contratos aparecem como "unverified": o explorador não recompila o código. A conferência equivalente é o `npm run check:wasm`, que compara o WASM compilado deste repositório com o que a testnet executa ([`evidencias/check-wasm-testnet.log`](evidencias/check-wasm-testnet.log)).

### Validade das entradas (TTL)

Na testnet, toda entrada persistente tem prazo. O verifier nasceu com o mínimo da rede (cerca de 7 dias, até o ledger 6.207.518) e nenhuma chamada o renova. Em 5/12, `npm run orgao:extend` renovou numa transação só o código e a instância dos três contratos, a lista e a campanha 1 e o saldo do pool:

| Transação | Entradas | Valem até | Taxa |
|---|---|---|---|
| [`3bced58b...`](https://stellar.expert/explorer/testnet/tx/3bced58b3dbb4c9332a0f1309f27f6c8b20cc66bcbcfd68d3aeaa5b72b3f3ff9) | 9 | ledger 9.197.338 (cerca de 180 dias, início de junho de 2027) | 102,04 XLM de teste cobrados (taxa máxima oferecida: 117,36 XLM; quase tudo aluguel do armazenamento) |

Saída completa, com o prazo de cada entrada antes e depois, em [`evidencias/ttl-extend-testnet.log`](evidencias/ttl-extend-testnet.log). Os saldos das carteiras (30 dias) e os nullifiers gastos (120 dias) não entram nessa renovação.

## Campanha 1: cadastro, abertura e pool (`npm run orgao:setup`)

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

## Primeiro saque válido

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

### Um saque válido enviado só com `ctg invoke`

`npm run relayer:submit:ctg` faz o mesmo saque do relayer, e o envio é só `ctg invoke aid.claim`, entre leituras `ctg read --expect` que provam o efeito (o script usa ainda `stellar keys address` e o Horizon, para achar o hash da transação). A família 50 gerou uma carteira nova e a prova; o relayer enviou; ninguém da família assinou.

| | |
|---|---|
| Transação | [`e3b75a01...`](https://stellar.expert/explorer/testnet/tx/e3b75a01b20c6bc6952ae56b6fab8d36b6c408d2b4fef9d22590a7357f304eec) |
| Enviada por | relayer `GACXQ3XB...V2TH` |
| Destinatário | `GDMTBCEIVNGDZOKRQGFWDLZGNEEYEG2SPSHCHL5CR5IAST4HGQZJ7XTT` (carteira criada na hora) |
| Antes | campanha 1 com 7 saques, nullifier livre, carteira com saldo 0 |
| Depois | campanha 1 com 8 saques, nullifier gasto, carteira com 500 BRLt |

Saída completa em [`evidencias/saque-ctg-cli-testnet.log`](evidencias/saque-ctg-cli-testnet.log). O `ctg invoke` não imprime o hash da transação, então o script o busca no Horizon (a transação mais recente do relayer, que tem de ser daquele momento).

## Ataques recusados pelo contrato

Cada ataque mostra o estado antes e depois (nullifier gasto e saldo do destinatário) e espera um erro específico do contrato. Os quatro são recusados na simulação, então nada chega a ser cobrado nem gravado. Saída completa em [`evidencias/ataques-testnet.log`](evidencias/ataques-testnet.log) (o trecho do `attack:failed-tx` nesse arquivo é da versão anterior, com ponto fora da curva, e a atual está na seção das transações FAILED; o rótulo do `attack:tampered` ali era "prova adulterada", com o mesmo ataque: C vira A).

| Ataque | O que o atacante faz | Resposta do contrato |
|---|---|---|
| `npm run attack:tampered` | Forja a prova de uma família que ainda não sacou: o ponto C vira o ponto A (pontos válidos da curva, mas a equação do Groth16 não fecha) | `InvalidProof` (#8) |
| `npm run attack:swap-recipient` | Relayer desonesto mantém a prova e troca o destinatário por outro endereço (uma carteira aleatória do atacante) | `InvalidProof` (#8), o ladrão não recebe |
| `npm run attack:replay` | Reenvia o saque da família 7, que já aconteceu | `AlreadyClaimed` (#7) |
| `npm run attack:alias` | Reenvia o saque da família 7 com `nullifier + R` (na conversão para `Fr` feita pelo aid, `n + R` vira `n` e o verifier aceita a prova; issue #339 do Caatinga) | `NonCanonicalNullifier` (#5) |

Nos dois primeiros, o mesmo pacote sem alteração é simulado antes como controle e seria aceito.

### Os mesmos ataques pela CLI do Caatinga

`npm run attack:cli -- <pacote já sacado> <pacote ainda não sacado>` repete três ataques só com a CLI: cada um é um `ctg invoke aid.claim` que falha com o erro esperado, entre dois `ctg read --expect` (número de saques da campanha, nullifier gasto ou não, saldo de quem receberia) que provam que nada mudou. Antes, o script exige que o primeiro pacote esteja gasto e o segundo livre, e confere com `ctg read aid.claim` (só simulação) que o segundo, com o destinatário original, seria aceito: assim a recusa do terceiro ataque vem da troca do destinatário, não de um pacote inválido. Leitura vazia conta como falha. Saída completa em [`docs/evidencias/ataques-ctg-cli-testnet.log`](evidencias/ataques-ctg-cli-testnet.log).

| Ataque | `ctg invoke aid.claim` |
|---|---|
| Replay do saque da família 7 (destinatário `GCN72WLV...QYG3`) | `Error(Contract, #7)` `AlreadyClaimed` |
| Mesmo saque com `nullifier + R` | `Error(Contract, #5)` `NonCanonicalNullifier` |
| Relayer troca o destinatário pelo próprio endereço (família que ainda não sacou) | `Error(Contract, #8)` `InvalidProof` |

## Transações FAILED no ledger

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

## `npm run demo` (o roteiro do vídeo)

`npm run demo` faz, em sequência e com pausas: um saque real de uma família que ainda não sacou, uma prova forjada enviada direto para a rede (vira transação FAILED), o relayer trocando o destinatário (recusado na simulação), o replay do saque (recusado) e a auditoria dos totais, que o script confere (exatamente um saque e um valor a mais). Antes de enviar qualquer coisa, ele acha duas famílias que ainda não sacaram. As três primeiras execuções usaram a versão anterior do passo 3 (ponto fora da curva).

| Execução | Saque | Passo 3 (FAILED) |
|---|---|---|
| 5/12, teste da demo (família 20) | [`32022563...`](https://stellar.expert/explorer/testnet/tx/32022563a9af5d2242e3d3cf3232c8ac2cb32fcc35356482c44d1b2fceb4f594) | [`ddd1ab81...`](https://stellar.expert/explorer/testnet/tx/ddd1ab81898ddc9e1a224f9ac50e5e15e1b348492647dad6689a46221f18ebc9) |
| 5/12, primeira gravação de terminal (família 21) | [`2931e456...`](https://stellar.expert/explorer/testnet/tx/2931e456bc0893ffe4eedf3f7f46561a29abaa11ff1a4744c83d23a7e8794b84) | [`53425c9c...`](https://stellar.expert/explorer/testnet/tx/53425c9cfd8ae6a051354b79a1e9c0229ccaf1f99d23de992adc57d97d78953f) |
| 5/12, gravação de backup do vídeo (família 22) | [`88cc1f9d...`](https://stellar.expert/explorer/testnet/tx/88cc1f9d140b41c413f8e20b8047630b0ec08f679013fbb6dccdbd8b3c4740d0) | [`9da88804...`](https://stellar.expert/explorer/testnet/tx/9da88804775c0a761b970fc06cef71df3cc40e9d7781d5cb35c5eb6940f460ab) |
| 5/12, verificação depois das correções (prova forjada bem formada) | [`e986511f...`](https://stellar.expert/explorer/testnet/tx/e986511fbbbcda6ce36d54a47befa53ef00e5950d210cb8528d533675e6ba38e) | [`1a9ad7e8...`](https://stellar.expert/explorer/testnet/tx/1a9ad7e8d03691827c213121ace49f45fb777535c638250941fe24ea589e5966) |
| 5/12, segunda verificação | [`a8e291f8...`](https://stellar.expert/explorer/testnet/tx/a8e291f8ecc6a10aae692c2ef88840386864355cc7e28d15bc85915b6e969ae1) | [`45a16149...`](https://stellar.expert/explorer/testnet/tx/45a16149e1e19db2863f2ed169bf8094969ae971bdfc68f5cb951794db60a925) |
| 5/12, gravação do vídeo reserva, versão final da demo (família 25) | [`2e3e8bee...`](https://stellar.expert/explorer/testnet/tx/2e3e8bee0e648decaa7bd3c6a0299345be823b67535738fc95f66855b4fe9dee) | [`01a329b9...`](https://stellar.expert/explorer/testnet/tx/01a329b91e1cd8f5fe5dd36627e1e9eb491f235461bbee40a71ec378f92e7a14) |

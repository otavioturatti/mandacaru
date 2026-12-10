# Transcrição da cerimônia MPC v3 do circuito `claim`

Registro de cada passo, na ordem em que aconteceu. Horários em UTC. Os registros completos (saída do snarkjs, conferências) estão em `registros/`. O commit e o run do Actions de cada passo aparecem a partir do passo seguinte, porque um commit não pode conter o próprio hash.

## Parâmetros

- Repositório: https://github.com/otavioturatti/mandacaru, branch `cerimonia-v3` (órfão).
- Circuito: `fase2/main.r1cs`, cópia de `.artifacts/zk/claim/main.r1cs` do commit `4afd2ffcb44e5b94157c4f14ffad717946e90902` da `main`; sha256 `46fcde1884a22a3c25c1e891a4b7d337a2063153c9d3b5e55d3f822c638b15c5`; 6.772 restrições, 4 entradas públicas, 1 saída. Recompilado com circom 2.1.9 a partir de `circuits/claim/*.circom` do mesmo commit, o r1cs saiu idêntico.
- Ferramenta: snarkjs 0.7.5, com a árvore de dependências fixada com integridade em `ferramentas/package-lock.json`.
- Curva e tamanho: BLS12-381, 2^14 (o circuito precisa de 2^13; o ctg usa 2^14 para este número de restrições).
- Beacon: hash de ledger da rede principal da Stellar (`https://horizon.stellar.org/ledgers/<N>`), 2^10 iterações.

## Fase 1 (powers of tau)

### Passo 1.0: arquivo inicial

- Onde: VM dos autores no Google Cloud.
- Quando: 2026-12-10T20:26:08Z.
- Comando: `snarkjs powersoftau new bls12-381 14 fase1/pot14_0000.ptau` (determinístico, sem entropia; o runner confere recriando o arquivo).
- Saída: `fase1/pot14_0000.ptau`, sha256 `07c098825f787f7c45e503034ba2cc5bc22a3a870a17a9690dcac08288800135`.
- Registro: `registros/pot14_0000.ptau.log`.
- Commit: `a529dbe` (abre a cerimônia: workflow, ferramentas, `fase2/main.r1cs` e este arquivo).
- Run do Actions que conferiu o arquivo recriando-o: https://github.com/otavioturatti/mandacaru/actions/runs/48640086428 (sucesso).

### Passo 1.1: contribuição 1 de 3, VM dos autores

- Onde: VM dos autores no Google Cloud (região southamerica-east1), Linux x86_64, node v22.23.5.
- Quando: 2026-12-10T20:27:50Z a 20:28:50Z.
- Nome gravado no arquivo: `Mandacaru claim v3, fase 1, contribuidor 1 de 3: VM dos autores no Google Cloud`.
- Entropia: 64 bytes de `/dev/urandom`, passados pelo pipe ao snarkjs (`ferramentas/comum.sh`), não impressos nem gravados.
- Entrada: `fase1/pot14_0000.ptau`, sha256 `07c098825f787f7c45e503034ba2cc5bc22a3a870a17a9690dcac08288800135`.
- Saída: `fase1/pot14_0001.ptau`, sha256 `b09ed4a194e62f504b2b2250a9f5fb857e82983af8f4b4fbb5c6074822335919`.
- Contribution Response Hash: `93c6bc25 265603e8 c02b0751 61b2b4b9 34413bad 41d4f64e fca973d5 a1dd8c56 a870a786 8896f0e0 f162a72e cd16214f e14831ba 79441eec f1037203 ab77d7d1`.
- Next Challenge Hash: `3b2fe1ac 32118801 a81e686e 06d93dbc 27855fca ba352b65 374977f9 8db57ab7 1129e2a6 cc6ba798 107f8291 d807b664 935db568 1971e671 c7395c8d 2fcd156d`.
- Conferência: `powersoftau verify` da entrada (recriada) e da saída, `Powers of Tau Ok!`.
- Registro: `registros/pot14_0001.ptau.log`.
- Commit: `74ee994`. Run do Actions que conferiu `pot14_0001.ptau`: https://github.com/otavioturatti/mandacaru/actions/runs/48640481775 (sucesso).

### Passo 1.2: contribuição 2 de 3, computador local dos autores

- Onde: computador local dos autores, Windows 11 (MINGW64, Git Bash), node v22.17.0. O arquivo `pot14_0001.ptau` foi trazido da VM por `scp` e o resultado foi levado de volta por `scp`; a VM conferiu o sha256 na chegada.
- Quando: 2026-12-10T20:29:33Z a 20:29:58Z.
- Nome gravado no arquivo: `Mandacaru claim v3, fase 1, contribuidor 2 de 3: computador local dos autores`.
- Entropia: 64 bytes de `/dev/urandom` do Git Bash (gerador criptográfico do Windows), passados pelo pipe ao snarkjs, não impressos nem gravados.
- Entrada: `fase1/pot14_0001.ptau`, sha256 `b09ed4a194e62f504b2b2250a9f5fb857e82983af8f4b4fbb5c6074822335919`.
- Saída: `fase1/pot14_0002.ptau`, sha256 `6a6356f348334e696c96ad28bab284983ed60e9b8d7a69e9fc293a5858839b6a`.
- Contribution Response Hash: `337f1733 a2582fc6 57cb66f9 d2670b35 9a334bd4 634a602d c92bbb15 2f99f397 c9394714 922a9979 e0cc1235 4021c225 3e12dc91 8f7dc9a7 52def78f 6b81d58b`.
- Next Challenge Hash: `b15f45a9 513ebf8e d240625b 89621f96 7c7bc1d7 0f9b35f1 a1c9f8f6 6bf0de3c 8f9e0fe7 e4dd52d0 1f6c8b0e 8133d7cb ac7c958a 1aefc64c a59e0aa2 196dce28`.
- Conferência: `powersoftau verify` da entrada e da saída, `Powers of Tau Ok!`.
- Registro: `registros/pot14_0002.ptau.log`.
- Commit: `10b3ca5` (também passa a vez ao GitHub no `ESTADO`).

### Passo 1.3: contribuição 3 de 3, runner efêmero do GitHub Actions

- Onde: runner hospedado pelo GitHub (imagem ubuntu24 20261129.29.1, Linux x86_64), node v22.23.5. Run: https://github.com/otavioturatti/mandacaru/actions/runs/48640744292, disparado pelo push do commit `10b3ca5`.
- Quando: 2026-12-10T20:30:51Z a 20:31:14Z.
- Nome gravado no arquivo: `Mandacaru claim v3, fase 1, contribuidor 3 de 3: runner do GitHub Actions`.
- Entropia: 64 bytes de `/dev/urandom` do runner, passados pelo pipe ao snarkjs, não impressos nem gravados; o runner foi destruído no fim do job.
- Entrada: `fase1/pot14_0002.ptau`, sha256 `6a6356f348334e696c96ad28bab284983ed60e9b8d7a69e9fc293a5858839b6a` (conferida pelo runner antes de contribuir).
- Saída: `fase1/pot14_0003.ptau`, sha256 `f5294b7a0d5053f4041e7c59e943e7a3abff0b82d8bb2b120407dadcf7ee5412`.
- Contribution Response Hash: `32fc02d1 5d9572f0 a8e82a82 e154aa7d dacd6458 bb15cf05 8a6eb9ab c51b2b61 f1874034 ca29eafa 42950338 e9a783cd 5052215a ebd68fc1 10a1102b fbc08cc9`.
- Next Challenge Hash: `6dc18371 d5b754a2 fc82aab5 0e5a5330 e589f6a4 bad180a3 4efbe73e e88280f1 ec019036 accd4331 438b73c4 911aa4a7 e35443ce 5e2cea2a 3dbfe3aa b79cc1c8`.
- Commit: `7f9a9b2`, autor `github-actions[bot]`, empurrado pelo próprio runner com o `GITHUB_TOKEN` do job.
- Registro: `registros/pot14_0003.ptau.log`.

### Passo 1.4: anúncio do beacon da fase 1

- Depois da última contribuição da fase (commit `7f9a9b2`), os autores anunciaram o ledger **65928808** da rede principal da Stellar em `anuncios/fase1.md`, às 2026-12-10T20:31:51Z, quando o último ledger fechado era o 65928688 (120 ledgers antes, cerca de 10 minutos).
- Commit do anúncio: `0eda235`. O push disparou o run https://github.com/otavioturatti/mandacaru/actions/runs/48641079844 (criado pelo GitHub às 2026-12-10T20:32:09Z), em que o runner consultou o Horizon às 20:32:31Z: último ledger fechado 65928696 (fechado às 20:32:25Z), `GET /ledgers/65928808` com HTTP 404, ou seja, o ledger anunciado ainda estava 112 ledgers à frente. O runner gravou a observação em `registros/fase1-anuncio-observado.txt` e a empurrou no commit `a046a0b` (autor `github-actions[bot]`).

### Passo 1.5: beacon e prepare phase2

- O ledger 65928808 da rede principal fechou às 2026-12-10T20:41:45Z. Hash (`https://horizon.stellar.org/ledgers/65928808`, campo `hash`): `5ce51b291d79c2f86008da65b5edbcf866437f26f96cfcb45b635e6079539884` (prev_hash `26e0e2ebf930a5f20d6b3c00ac18b1cf8a7d758e9005f5cf9230d63a72dcb067`).
- Onde: VM dos autores. Quando: 2026-12-10T20:41:58Z a 20:47:31Z.
- Comando: `bash ferramentas/beacon.sh 1 fase1/pot14_0003.ptau 65928808 fase1`, que roda `snarkjs powersoftau beacon fase1/pot14_0003.ptau fase1/pot14_beacon.ptau 5ce51b29...9884 10 --name="Mandacaru claim v3, fase 1, beacon: hash do ledger 65928808 da rede principal Stellar"` e `snarkjs powersoftau prepare phase2 fase1/pot14_beacon.ptau fase1/pot14_final.ptau`. O snarkjs guarda só os 64 primeiros caracteres do nome (`... ledger 65928808 da r`).
- Entrada: `fase1/pot14_0003.ptau`, sha256 `f5294b7a0d5053f4041e7c59e943e7a3abff0b82d8bb2b120407dadcf7ee5412`.
- Beacon: `fase1/pot14_beacon.ptau`, sha256 `e0afd830c855d29a8d89ca63473325f3256fa1eb7295fd1626f6d873c52112bd`. Contribution Response Hash `d02badbb 7a07da5a 7a2c3e18 18d7082a 35ba0343 1efd60f7 4add4e84 d4f8e06b 98f94a7c 0c4a7d20 f090f7a9 1c2ad201 6256ab77 221528fa 2ddadf4e e85a768b`; Next Challenge Hash `74c14030 bed16694 cd13336b 26d2ce89 8bf5b70a 8401b5c3 d59797b5 22ebcb1f c399719e eb172726 4a3de552 d6f3d773 8d575d67 611722a9 5abd1ebe 669c50eb`.
- **Ptau final:** `fase1/pot14_final.ptau`, 28.320.124 bytes, sha256 **`b24775b0a5d5a0582f7b0de4e424a0647db51f0ead0f2bfccf5b8ebc26e3fd7d`**.
- Conferência: `snarkjs powersoftau verify fase1/pot14_final.ptau` lista as contribuições #1 a #3 e o beacon #4 (gerador `5ce51b29...9884`, 2^10 iterações) e termina em `Powers of Tau Ok!`.
- Registro: `registros/fase1-beacon.log`.
- Commit: `d95dea3`. No run https://github.com/otavioturatti/mandacaru/actions/runs/48644094867 (sucesso), disparado por esse push, o runner buscou ele mesmo o hash do ledger 65928808 no Horizon, recalculou o beacon e o prepare phase2 e obteve `pot14_beacon.ptau` e `pot14_final.ptau` idênticos byte a byte aos publicados (mesmos sha256); depois rodou `powersoftau verify` no final, `Powers of Tau Ok!`.

## Fase 2 (chave do circuito)

### Passo 2.0: groth16 setup

- Onde: VM dos autores. Quando: 2026-12-10T20:48:10Z a 20:49:16Z.
- Comando: `snarkjs groth16 setup fase2/main.r1cs fase1/pot14_final.ptau fase2/claim_0000.zkey` (determinístico, sem entropia).
- Entradas: `fase2/main.r1cs` (sha256 `46fcde1884a22a3c25c1e891a4b7d337a2063153c9d3b5e55d3f822c638b15c5`) e `fase1/pot14_final.ptau` (sha256 `b24775b0a5d5a0582f7b0de4e424a0647db51f0ead0f2bfccf5b8ebc26e3fd7d`).
- Saída: `fase2/claim_0000.zkey`, sha256 `4166d9708e6d8fa6a495edc7a4d3e80894e3bcec513bdc935cf984b3ef9d22f1`.
- Circuit Hash (snarkjs): `7840aab3 856b0c45 b2bc523e 8a5a3c40 55050abb 16e2e272 b1223ae3 b7b6ec78 24813aa6 79626020 5ee1f647 153972dd e18af35e 7a69d8b0 732656b9 fcf825aa`.
- Conferência: `snarkjs zkey verify fase2/main.r1cs fase1/pot14_final.ptau fase2/claim_0000.zkey`, `ZKey Ok!`.
- Registro: `registros/claim_0000.zkey.log`.

### Passo 2.1: contribuição 1 de 3, VM dos autores

- Onde: VM dos autores no Google Cloud (região southamerica-east1), Linux x86_64, node v22.23.5.
- Quando: 2026-12-10T20:49:21Z a 20:50:32Z.
- Nome gravado no arquivo: `Mandacaru claim v3 fase 2, 1 de 3: VM dos autores (Google Cloud)` (os nomes da fase 2 cabem nos 64 caracteres).
- Entropia: 64 bytes de `/dev/urandom`, pelo pipe ao snarkjs, não impressos nem gravados.
- Entrada: `fase2/claim_0000.zkey`, sha256 `4166d9708e6d8fa6a495edc7a4d3e80894e3bcec513bdc935cf984b3ef9d22f1`.
- Saída: `fase2/claim_0001.zkey`, sha256 `8e3a932c309979dd1a46a9581799c4ba50e4b3f120a83a24b89398226cfaeae6`.
- Contribution Hash: `f632f861 7511964a ebb66080 1a69e4f3 0f95bdef 62e1cf4b 268e6acd 6098794e 0924f515 69a4fd85 a96357d9 8438064e 53303e16 e0560a62 31e65f91 4556f05a`.
- Conferência: `zkey verify` da entrada e da saída contra o r1cs e o ptau final, `ZKey Ok!`.
- Registro: `registros/claim_0001.zkey.log`.
- Commits: `1853cd9` (setup) e `ce64303` (contribuição). Run do Actions que conferiu `claim_0001.zkey`: https://github.com/otavioturatti/mandacaru/actions/runs/48644640102 (sucesso).

### Passo 2.2: contribuição 2 de 3, computador local dos autores

- Onde: computador local dos autores, Windows 11 (MINGW64, Git Bash), node v22.17.0. `claim_0001.zkey`, `main.r1cs` e `pot14_final.ptau` foram trazidos da VM por `scp` (sha256 conferidos na chegada) e o resultado foi levado de volta por `scp`.
- Quando: 2026-12-10T20:51:12Z a 20:52:34Z.
- Nome gravado no arquivo: `Mandacaru claim v3 fase 2, 2 de 3: computador local dos autores`.
- Entropia: 64 bytes de `/dev/urandom` do Git Bash (gerador criptográfico do Windows), pelo pipe ao snarkjs, não impressos nem gravados.
- Entrada: `fase2/claim_0001.zkey`, sha256 `8e3a932c309979dd1a46a9581799c4ba50e4b3f120a83a24b89398226cfaeae6`.
- Saída: `fase2/claim_0002.zkey`, sha256 `d7fb7d6dff489a694aa95fc7fa517f36406b6d0e210a8e50781568b61ca0ee26`.
- Contribution Hash: `a9fa86ef adb12c1a 396d4764 510d8947 caa0ad80 2d9873ff b001171b d9204dc4 bcb38b2e 2abd1ce1 6f0448c2 d116e2c6 3a20d10e d69c7f8b 4314cf86 addd531e`.
- Conferência: `zkey verify` da entrada e da saída, `ZKey Ok!`.
- Registro: `registros/claim_0002.zkey.log`.

### Passo 2.3: contribuição 3 de 3, runner efêmero do GitHub Actions

- Onde: runner hospedado pelo GitHub (imagem ubuntu24 20261129.29.1, Linux x86_64), node v22.23.5. Run: https://github.com/otavioturatti/mandacaru/actions/runs/48645002406, disparado pelo push do commit `385614d`.
- Quando: 2026-12-10T20:53:10Z a 20:54:07Z.
- Nome gravado no arquivo: `Mandacaru claim v3 fase 2, 3 de 3: runner do GitHub Actions`.
- Entropia: 64 bytes de `/dev/urandom` do runner, pelo pipe ao snarkjs, não impressos nem gravados; o runner foi destruído no fim do job.
- Entrada: `fase2/claim_0002.zkey`, sha256 `d7fb7d6dff489a694aa95fc7fa517f36406b6d0e210a8e50781568b61ca0ee26` (conferida pelo runner antes de contribuir).
- Saída: `fase2/claim_0003.zkey`, sha256 `f2f6184a391b8e67b68c2a1ddd5f7780f3bcdde382ad21e8de145b3b6225ab30`.
- Contribution Hash: `c8b6fcb9 cb6f5b06 ca88df8f 586fe57c 27d99929 a258482a 0c1ee50a b3ddd843 979806ad 3fa1b7f8 3fc86d53 7574bf65 1de8bd25 825653ef f8b94704 384ad9ac`.
- Commit: `8599916`, autor `github-actions[bot]`, empurrado pelo próprio runner com o `GITHUB_TOKEN` do job.
- Registro: `registros/claim_0003.zkey.log`.

### Passo 2.4: anúncio do beacon da fase 2

- Depois da última contribuição da fase (commit `8599916`), os autores anunciaram o ledger **65929084** da rede principal da Stellar em `anuncios/fase2.md`, às 2026-12-10T20:54:50Z, quando o último ledger fechado era o 65928964 (120 ledgers antes, cerca de 10 minutos).
- Commit do anúncio: `63ae4fd`. O push disparou o run https://github.com/otavioturatti/mandacaru/actions/runs/48645374039 (criado pelo GitHub às 2026-12-10T20:54:57Z), em que o runner consultou o Horizon às 20:55:10Z: último ledger fechado 65928968 (fechado às 20:55:05Z), `GET /ledgers/65929084` com HTTP 404, ou seja, o ledger anunciado ainda estava 116 ledgers à frente. O runner gravou a observação em `registros/fase2-anuncio-observado.txt` e a empurrou no commit `145feb4` (autor `github-actions[bot]`).

### Passo 2.5: beacon e chave de verificação

- O ledger 65929084 da rede principal fechou às 2026-12-10T21:04:45Z. Hash (`https://horizon.stellar.org/ledgers/65929084`, campo `hash`): `a4601e3754550cd58c09dfc06093754dbd52c03605bee06cb4d5dc7230eb9b10` (prev_hash `488b11edad2bd870d603b6b1a8bf767e89e40cc215414d10bf3ae2c14f53123f`).
- Onde: VM dos autores. Quando: 2026-12-10T21:05:00Z a 21:05:38Z.
- Comando: `bash ferramentas/beacon.sh 2 fase2/claim_0003.zkey 65929084 fase2`, que roda `snarkjs zkey beacon fase2/claim_0003.zkey fase2/claim_final.zkey a4601e37...9b10 10 --name="Mandacaru claim v3, fase 2, beacon: hash do ledger 65929084 da rede principal Stellar"` e `snarkjs zkey export verificationkey fase2/claim_final.zkey fase2/verification_key.json`.
- Entrada: `fase2/claim_0003.zkey`, sha256 `f2f6184a391b8e67b68c2a1ddd5f7780f3bcdde382ad21e8de145b3b6225ab30`.
- Contribution Hash do beacon: `f86be646 b26f13cf bb8d7417 8d07c015 4908b600 c6ddb886 85881861 250cfa26 d4222cd3 dc56fdfe 8b72c5fe d5fa4a3a 9e20a93a 99bfc9de a2f7f167 1d5931a5`.
- **Zkey final:** `fase2/claim_final.zkey`, 5.114.286 bytes, sha256 **`674b782a0fa34cad5c86e946860bcc9c33411aae829ebe5f3063118030c83e0f`**.
- **Chave de verificação:** `fase2/verification_key.json`, sha256 **`3a2225a024d55c1fdb18cb44f20b5dc34c941e74ff10db250c7555fcd45749fa`**.
- Conferência: `snarkjs zkey verify fase2/main.r1cs fase1/pot14_final.ptau fase2/claim_final.zkey` lista as contribuições #1 a #3 e o beacon #4 (gerador `a4601e37...9b10`, 2^10 iterações) e termina em `ZKey Ok!`.
- Registro: `registros/fase2-beacon.log`.
- Commit: `8ecf294`. No run https://github.com/otavioturatti/mandacaru/actions/runs/48647473349 (sucesso), disparado por esse push, o runner buscou ele mesmo o hash do ledger 65929084 no Horizon, recalculou o beacon e a exportação da chave de verificação e obteve `claim_final.zkey` e `verification_key.json` idênticos byte a byte aos publicados; depois rodou `zkey verify` na zkey final, `ZKey Ok!`.

## Pushes no branch, segundo o GitHub

A API de atividade do GitHub (`GET /repos/otavioturatti/mandacaru/activity?ref=refs/heads/cerimonia-v3`) registra o horário de cada push e quem o fez. Os dois anúncios chegaram ao GitHub antes de os ledgers fecharem, e as contribuições 3 foram empurradas pelo `github-actions[bot]`.

| Horário do push (UTC) | Antes | Depois | Quem | Passo |
| --- | --- | --- | --- | --- |
| 20:27:04 | (criação) | `a529dbe` | otavioturatti | 1.0 |
| 20:29:10 | `a529dbe` | `74ee994` | otavioturatti | 1.1 |
| 20:30:28 | `74ee994` | `10b3ca5` | otavioturatti | 1.2 |
| 20:31:17 | `10b3ca5` | `7f9a9b2` | github-actions[bot] | 1.3 |
| 20:32:07 | `7f9a9b2` | `0eda235` | otavioturatti | 1.4, anúncio do ledger 65928808 (fechou às 20:41:45) |
| 20:32:32 | `0eda235` | `a046a0b` | github-actions[bot] | 1.4, observação do runner |
| 20:48:04 | `a046a0b` | `d95dea3` | otavioturatti | 1.5 |
| 20:51:00 | `d95dea3` | `ce64303` | otavioturatti | 2.0 e 2.1 (commits `1853cd9` e `ce64303`) |
| 20:52:56 | `ce64303` | `385614d` | otavioturatti | 2.2 |
| 20:54:09 | `385614d` | `8599916` | github-actions[bot] | 2.3 |
| 20:54:55 | `8599916` | `63ae4fd` | otavioturatti | 2.4, anúncio do ledger 65929084 (fechou às 21:04:45) |
| 20:55:11 | `63ae4fd` | `145feb4` | github-actions[bot] | 2.4, observação do runner |
| 21:05:57 | `145feb4` | `8ecf294` | otavioturatti | 2.5 |

## Resultado

- Ptau final (fase 1): `fase1/pot14_final.ptau`, sha256 `b24775b0a5d5a0582f7b0de4e424a0647db51f0ead0f2bfccf5b8ebc26e3fd7d`.
- Zkey final (fase 2): `fase2/claim_final.zkey`, sha256 `674b782a0fa34cad5c86e946860bcc9c33411aae829ebe5f3063118030c83e0f`.
- Chave de verificação: `fase2/verification_key.json`, sha256 `3a2225a024d55c1fdb18cb44f20b5dc34c941e74ff10db250c7555fcd45749fa`.
- Os três arquivos foram baixados de `raw.githubusercontent.com` no commit `8ecf294` às 21:06:16Z e importados no Mandacaru com `npx ctg zk import-ceremony claim` (Caatinga 3.14.1, `ceremony.json` do tipo `mpc-multi-party`); `npx ctg zk verify-ceremony claim` passou (hashes fixados, `snarkjs zkey verify` contra o `main.r1cs` e o ptau, e VK igual à exportada da zkey). O `vk.rs` do verifier foi regenerado com `npx ctg zk build claim --embed-vk`, que reaproveitou as chaves importadas. Tudo isso está no commit `4c57802` do branch `r3-cerimonia` e em `docs/evidencias/v3/cerimonia-mpc.log`.
- Em quem é preciso confiar: basta uma das três contribuições de cada fase ter sido honesta. As contribuições 1 e 2 são dos autores; a 3 foi feita por um runner do GitHub que os autores não controlam. Veja o `README.md` deste branch.

## Cópias dos logs dos runs

O GitHub guarda os logs do Actions de repositórios públicos por tempo limitado. Para o registro não depender disso, `registros/actions/run-<id>.txt` tem a cópia do log de cada um dos nove runs acima, baixada às 2026-12-10T21:08Z pela API do GitHub (`GET /repos/otavioturatti/mandacaru/actions/jobs/<job>/logs`), sem edição. São cópias: a fonte é o run no GitHub, enquanto o log existir lá.

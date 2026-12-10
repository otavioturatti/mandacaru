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

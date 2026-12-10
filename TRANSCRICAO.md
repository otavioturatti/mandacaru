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

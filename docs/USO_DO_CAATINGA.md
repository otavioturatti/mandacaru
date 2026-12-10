# Uso do Caatinga

A versão completa da seção do README. Volta para o [README](../README.md).

O projeto nasceu de `ctg zk init --minimal` (commit `7736cd7`), e cada etapa passa pelo Caatinga:

| Etapa | Comando ou API do Caatinga | Onde ver |
|---|---|---|
| Chaves do circuito | `ctg zk import-ceremony` trouxe as chaves da cerimônia MPC (duas fases, três contribuições e um beacon em cada) e gravou o `ceremony.json` do tipo `mpc-multi-party`; `ctg zk verify-ceremony` conferiu os hashes fixados e rodou o `snarkjs zkey verify` contra o powers of tau importado | Commit `4c57802`; `.artifacts/zk/claim/ceremony.json`; [`docs/evidencias/v3/cerimonia-mpc.log`](evidencias/v3/cerimonia-mpc.log) |
| Do circuito ao verificador | `ctg zk build claim --embed-vk` compila o circuito e embute no verifier a VK da cerimônia MPC importada pelo `ctg zk import-ceremony`; `ctg estimate verify claim` estimou o custo da verificação (54,74M instruções com 4 sinais; 58,3M com os 5 da v3), depois conferido contra o `claim` real na testnet | `contracts/verifier/src/vk.rs`; [`docs/evidencias/v3/cerimonia-mpc.log`](evidencias/v3/cerimonia-mpc.log); [`docs/METRICS.md`](METRICS.md) |
| Prova da família | API `proveCircuit` e `serializeProof` do `@caatinga/zk`, com o input numa pasta temporária fora do repositório | `scripts/lib/proof.ts` |
| Verificação direta | `ctg zk invoke claim --embed-vk` (simulação) contra o verifier da v3: prova aceita, e recusada com o `criteriaHash` + 1 no `public.json` | [`docs/evidencias/v3/zk-invoke-testnet.log`](evidencias/v3/zk-invoke-testnet.log) |
| Deploy do grafo | `ctg build` e `ctg deploy`, com `dependsOn`, `deployArgs` (`${contracts.verifier.contractId}`, `${source.address}`) e `postDeployRead`; na v2 e na v3, `ctg deploy --force` criou contratos novos, e o `caatinga.artifacts.json` guarda os anteriores no `history` (a v3 atual saiu de um clone limpo, [`docs/evidencias/v3/clone-limpo.log`](evidencias/v3/clone-limpo.log)) | `caatinga.config.ts`; `caatinga.artifacts.json`; [`docs/evidencias/v3/deploy-v3.log`](evidencias/v3/deploy-v3.log) |
| Conferência depois do deploy | `ctg smoke` com 5 leituras: token e aid respondem, e o verifier implantado verifica uma prova real de 5 sinais (`true`) e recusa a mesma prova com o hash do destinatário trocado (`false`); `ctg inspect`, `ctg status`, `ctg doctor` | [`docs/evidencias/v3/smoke-v3.log`](evidencias/v3/smoke-v3.log), [`docs/evidencias/v3/inspect-testnet.log`](evidencias/v3/inspect-testnet.log), [`docs/evidencias/v3/ctg-status-testnet.log`](evidencias/v3/ctg-status-testnet.log); `docs/doctor-*.txt` |
| Saque e ataques pela CLI | `ctg invoke aid.claim` entre `ctg read --expect`: um saque válido da v3 ([`b3675b98...`](https://stellar.expert/explorer/testnet/tx/b3675b984d58c891aa6737574980cd46779fa673d980abf23a561e2b3a209950)) e três ataques recusados | [`docs/evidencias/v3/saque-ctg-familia-22-campanha-2.log`](evidencias/v3/saque-ctg-familia-22-campanha-2.log); [`docs/evidencias/v3/ataques-ctg-cli.log`](evidencias/v3/ataques-ctg-cli.log) |
| CI | A cada push na `main` e em cada pull request, `ctg regression` (build e smoke, sem deploy) e `ctg ci run` (doctor e smoke), com uma identidade descartável financiada pelo friendbot | `.github/workflows/ci.yml` |

Onde usamos o `@stellar/stellar-sdk` ou outra ferramenta, e por quê:

- **Scripts em Node** (`scripts/relayer/submit.ts`, `scripts/orgao/`, `scripts/doar.ts`, `scripts/demo.ts`, `scripts/verify-root.ts`, `scripts/attack/`): simulam e enviam transações no mesmo processo com o stellar-sdk, pelo cliente dinâmico (`contract.Client.from`, que lê a interface do contrato na rede) ou, no `orgao/extend.ts` e nos ataques de transação crua, pelo `TransactionBuilder`. Quem gera a prova é a família (`scripts/familia/prove.ts`; na demonstração, o `demo.ts`); o relayer recebe o pacote pronto. O mesmo saque também é enviado só com `ctg invoke aid.claim`, em `npm run relayer:submit:ctg`.
- **Renovação de prazo (TTL)**: o Caatinga não tem `ctg extend` (issue #359), então o `npm run orgao:extend` renova as entradas com o stellar-sdk.
- **Código implantado**: o `ctg inspect` compara o WASM local com o artefato, mas na rede só confere que a interface responde. O `npm run check:wasm` lê da testnet o hash do código de cada contrato e compara com o WASM compilado.
- **Circuito no CI**: o CI recompila o circuito com o mesmo binário do circom que o Caatinga fixa (2.1.9, mesmo SHA-256) e compara byte a byte com os artefatos versionados. Não precisa rodar `ctg zk build`: as chaves vêm da cerimônia MPC importada, e o teste `keys` confere a cadeia r1cs + ptau, zkey, VK e vk.rs.

A lista completa, com os comandos que não usamos e por quê, os tempos e os custos medidos, está em [`docs/METRICS.md`](METRICS.md). Os atritos, com horário e tempo perdido, estão em [`docs/FRICTION_LOG.md`](FRICTION_LOG.md).

# Confira em 10 minutos

Roteiro curto para quem avalia: seis passos, nenhuma chave, nenhuma conta e nenhum segredo do projeto. Cada passo traz o comando, o tempo e a saída esperada, copiada das evidências em [`evidencias/v3/`](evidencias/v3/). [English version below](#check-it-in-10-minutes-english).

**Antes:** Ubuntu 24.04 x86_64 com as ferramentas do [passo 1 do README](../README.md#1-ferramentas) (Node 22, Rust 1.100.1 com `wasm32v1-none`, Stellar CLI 28.0.0 e circom 2.1.9). Os passos 5 e 6 só pedem um navegador. Só o passo 1 demora: comece por ele e faça o 5 e o 6 enquanto ele roda.

Os passos 2, 3 e 4 foram rodados de novo em 12/12/2026, às 22:34 UTC, num worktree deste branch na VM do projeto, e as saídas bateram com as abaixo: o `verify-root` levou 5 s, o `verify-ceremony` 42 s (com a VM sob carga) e o `check:wasm` 3 s, depois do build.

| Passo | O que confere | Tempo |
|---|---|---|
| 1. `npm ci && npm test` | circuito, scripts e os três contratos, com provas reais da v3 | uns 7 min (5 min 47 s só no `npm test`, no clone limpo) |
| 2. `npm run check:wasm` | o WASM compilado no passo 1 é o que a testnet executa | uns 5 s |
| 3. `npm run verify-root` | raízes, critérios e totais recalculados a partir da rede | uns 5 s |
| 4. `npx ctg zk verify-ceremony claim` | as chaves vêm da cerimônia MPC e do powers of tau versionado | 35 a 45 s |
| 5. As três transações do topo do README | um saque pago e duas provas recusadas, no ledger | 2 min |
| 6. O site com `?reserva=1` | a prova gerada no navegador e as fraudes, só em simulação | 2 min |

## 1. Testes (uns 7 min)

```bash
git clone https://github.com/otavioturatti/mandacaru.git && cd mandacaru
npm ci && npm test
```

Esperado (trecho de [`evidencias/v3/clone-limpo.log`](evidencias/v3/clone-limpo.log), clone limpo de 10/12/2026): o vitest com 34 arquivos e 298 testes, depois o `ctg build` e os testes do token (6), do verifier (5) e do aid (74), com saída 0.

```text
 Test Files  34 passed (34)
      Tests  298 passed (298)
test result: ok. 6 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.02s
test result: ok. 5 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.73s
test result: ok. 74 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 8.17s
```

## 2. O código na rede é este (uns 5 s)

```bash
npm run check:wasm
```

Esperado ([`evidencias/v3/check-wasm-v3.log`](evidencias/v3/check-wasm-v3.log)): os três hashes iguais aos da testnet, e o aid apontando para esse verifier e esse token. Nenhum contrato tem `upgrade`, então isso vale para sempre.

```text
✓ token     00d3a917dce5a45fbffcea32d581c705823faeca1d74af337da10754853e87d9  igual ao código on-chain  (CB7QYBIMURDI2P7L3CNFB75IJY3BCIMSJYTCZWTTQSN74K4CJMXRFS5J)
✓ verifier  ceb76c29c7f3cc8fc1d8b2957a92818ee4e68e3ef2daff0b7fddc21a74ddabd1  igual ao código on-chain  (CDAALTLOWTGTFE6QAESTETBCKYLKZAEROEX2JYLKXCZD4F75PX25PIQR)
✓ aid       9a9e8013c1e79bd20f57a41747df6267008e2d4e0e5bf2e33ba13b4fcae1022e  igual ao código on-chain  (CBVD3HSJCQAIZCZS2HT4MQPR42E42HVIWGCPMV2PEDIEDA7KPYIVQBJB)
✓ aid chama Verifier CDAALTLOWTGTFE6QAESTETBCKYLKZAEROEX2JYLKXCZD4F75PX25PIQR  o registrado
✓ aid chama Token    CB7QYBIMURDI2P7L3CNFB75IJY3BCIMSJYTCZWTTQSN74K4CJMXRFS5J  o registrado
✓ Os 3 contratos compilados são, byte a byte, os que a testnet executa, e o aid chama o verifier e o token conferidos.
```

## 3. Auditoria pública (uns 5 s)

```bash
npm run verify-root
```

Esperado ([`evidencias/v3/auditoria-verify-root.log`](evidencias/v3/auditoria-verify-root.log)): 142 folhas, a raiz do cadastro recalculada igual à da rede (`11f75585...3783`) e, em cada uma das quatro campanhas, raiz, critérios, saques, teto e total pago conferidos. A última linha:

```text
✓ Campanhas 1, 2, 3, 4: as raízes são as das folhas publicadas, sem repetidos; os critérios, os publicados; saques, teto e total pago batem
```

**Os saques e o saldo da campanha 4 mudam com o uso do site.** No log de 10/12 aparecem 2 saques; em 12/12/2026 às 22:28 UTC, `stats(4)` dava 3 de 80, 30 BRLt pagos e 770 BRLt de saldo (o terceiro é o da credencial nº 3, às 23:06:41 UTC de 10/12, [`8a470817...`](https://stellar.expert/explorer/testnet/tx/8a4708170fe38d233398d1e543d1ba938a263a7557f9b8669dddc102d7306f45)). O comando e o site mostram o valor atual; o que tem de bater é a linha final.

## 4. A cerimônia das chaves (35 a 45 s)

```bash
npx ctg zk verify-ceremony claim
git checkout .artifacts/zk/claim/ceremony.json   # desfaz a alteração que o comando deixa
```

Esperado ([`evidencias/v3/cerimonia-mpc.log`](evidencias/v3/cerimonia-mpc.log)):

```text
✔ Artifact hashes match ceremony.json
✔ snarkjs zkey verify: proving key derives from the circuit and powers-of-tau
✔ verification_key.json matches the key exported from the zkey
```

**O comando suja o clone:** ele regrava o `verifiedAt` de `.artifacts/zk/claim/ceremony.json` a cada execução, e o `git status` passa a mostrar esse arquivo alterado. A segunda linha acima desfaz isso. Na primeira vez, o ctg pode baixar o snarkjs 0.7.5 antes de conferir.

## 5. As três transações (2 min)

Abra cada uma no stellar.expert:

| Transação | O que ver |
|---|---|
| [`4806a852...`](https://stellar.expert/explorer/testnet/tx/4806a852ce2effec6ab9ee3aa169b62cb0b2dd97cf70a538ff754b075d556e50) | Bem-sucedida. Uma chamada `claim` ao aid `CBVD3HSJ...QBJB` (campanha 1), assinada e paga pelo relayer, e a transferência de 500 BRLt para `GCKZUBOM...DEIS`, uma carteira criada na hora. Nenhum dado da família aparece. |
| [`bda1d3a6...`](https://stellar.expert/explorer/testnet/tx/bda1d3a65d4fbbeb1e5565fc5b322974bb8f2bbc45af66e0e9e86b77ceb73168) | Falha (`invokeHostFunctionTrapped`). Uma prova válida da campanha 1 enviada à campanha 3: o aid monta os sinais da campanha 3 e responde `Error(Contract, #8)`, `InvalidProof`, nos eventos de diagnóstico. Nada é transferido. |
| [`54382728...`](https://stellar.expert/explorer/testnet/tx/543827287ab797af41750a56debb0bfda1dc89acb9b50feb61c12d9514da67f4) | Falha. Uma prova forjada bem formada (o ponto C trocado pelo ponto A), enviada sem simulação: o verifier devolve `false` e o aid responde `#8`. Nada é transferido. |

As outras transações estão em [`DEMO_TXS.md`](DEMO_TXS.md#versão-3-atual-1012).

## 6. O site em modo de reserva (2 min)

Abra <https://otavioturatti.github.io/mandacaru/?reserva=1>. O site lê a campanha 4 do contrato (regras, saques e saldo atuais) e mostra as 142 flores do cadastro. No modo de reserva, o navegador gera a prova de verdade com uma credencial que já sacou e só simula: o verifier aceita a prova com os 5 sinais que o aid montaria (`true`), o `claim` é recusado com `AlreadyClaimed` (#7), e a troca de carteira, a prova adulterada e a prova de outra campanha dão `false`. Nada é enviado e nenhuma credencial é gasta.

**Se as credenciais públicas acabarem ou o friendbot cair, o modo de reserva segue demonstrando a prova e as fraudes, só em simulação.** Sem `?reserva=1`, o site faz um saque real de 10 BRLt com uma das credenciais públicas que ainda não sacaram ([como funciona](DEMO_E_SITE.md#site-de-demonstração)).

---

## Check it in 10 minutes (English)

Six steps, no key, no account. Run them on Ubuntu 24.04 x86_64 with the tools from [README step 1](../README.md#1-ferramentas); steps 5 and 6 need only a browser. Start step 1 first and do 5 and 6 while it runs. Expected outputs are in the Portuguese sections above.

1. **Tests, about 7 min:** `npm ci && npm test`. Expect `Test Files 34 passed (34)`, `Tests 298 passed (298)`, then `test result: ok` for the token (6), verifier (5) and aid (74).
2. **Deployed code, about 5 s:** `npm run check:wasm`. Expect three `✓ ... igual ao código on-chain` lines (token `00d3a917...`, verifier `ceb76c29...`, aid `9a9e8013...`), the aid calling that verifier and token, and a final `✓`. No contract has `upgrade`.
3. **Public audit, about 5 s:** `npm run verify-root`. Expect 142 leaves, registry root `11f75585...3783` recomputed equal to the on-chain one, and a final `✓ Campanhas 1, 2, 3, 4: ...`. Campaign 4's claims and balance change as the site is used: on Dec 12, 2026, at 22:28 UTC, `stats(4)` read 3 of 80 claims, 30 BRLt paid, 770 BRLt left; the site and the command show the current value.
4. **Ceremony, 35 to 45 s:** `npx ctg zk verify-ceremony claim`. Expect three `✔` lines (artifact hashes, `snarkjs zkey verify`, verification key). **It rewrites `verifiedAt` in `.artifacts/zk/claim/ceremony.json`**, leaving the clone dirty; undo with `git checkout .artifacts/zk/claim/ceremony.json`.
5. **Three transactions, 2 min:** [`4806a852...`](https://stellar.expert/explorer/testnet/tx/4806a852ce2effec6ab9ee3aa169b62cb0b2dd97cf70a538ff754b075d556e50) succeeds: one `claim`, signed and paid by the relayer, 500 BRLt to a wallet created on the spot. [`bda1d3a6...`](https://stellar.expert/explorer/testnet/tx/bda1d3a65d4fbbeb1e5565fc5b322974bb8f2bbc45af66e0e9e86b77ceb73168) fails with `Error(Contract, #8)` (`InvalidProof`): a valid campaign 1 proof sent to campaign 3. [`54382728...`](https://stellar.expert/explorer/testnet/tx/543827287ab797af41750a56debb0bfda1dc89acb9b50feb61c12d9514da67f4) fails with `#8`: a forged proof. Nothing is transferred in the two failures.
6. **Website, 2 min:** <https://otavioturatti.github.io/mandacaru/?reserva=1>. The browser generates a real proof with a credential that already claimed and only simulates: the verifier returns `true`, `claim` is refused with `AlreadyClaimed` (#7), and the swapped wallet, tampered proof and other-campaign proof return `false`. **If the public credentials run out or the friendbot is down, this reserve mode still demonstrates the proof and the cheating attempts, in simulation only.**

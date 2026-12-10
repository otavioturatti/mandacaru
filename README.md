# Mandacaru

**Auxílio emergencial pago pela blockchain sem expor quem recebeu.** Cada família cadastrada saca uma vez, para uma carteira nova, com uma prova de conhecimento zero; um intermediário envia a transação e não consegue desviar o dinheiro; qualquer pessoa doa para a campanha e confere os totais; e o contrato, que ninguém pode trocar, guarda o dinheiro de cada campanha até o prazo. Feito com o [Caatinga](https://github.com/Dione-b/caatinga) na testnet da Stellar.

> **For judges (English, 2 minutes).** Mandacaru pays emergency aid on Stellar without linking each payment to a family. Enrolled families claim once per campaign, to a fresh wallet, with a Groth16 proof (Circom, BLS12-381) that they belong to the published list; a relayer submits the claim but cannot redirect it; anyone can fund a campaign, and totals stay public.
>
> - **Video (2:55, narrated in Portuguese):** https://youtu.be/VRml7zuX2MY
> - **Try it in your browser:** https://otavioturatti.github.io/mandacaru/ (Portuguese and English). The page recomputes each campaign's Merkle root and compares it with the contract's, lets you claim 10 test BRLt as one of 100 demo families of campaign 4 (Groth16 proof generated in the browser in about a second, fresh wallet, throwaway relayer funded by friendbot), and runs three cheating attempts against the real contract in simulation. Campaign 4 credentials are public on purpose; campaigns 1 to 3 keep theirs private.
> - **Valid proof accepted on-chain:** claim [`4e5154c7...`](https://stellar.expert/explorer/testnet/tx/4e5154c70a8300c1b78b1bc60bc1d87138492e84575f1ad7561c4f9369e633c5), relayer pays a wallet created on the spot.
> - **Invalid proof rejected on-chain:** FAILED transaction [`cb090fa7...`](https://stellar.expert/explorer/testnet/tx/cb090fa73b5896e2d7a87b1b223d7cba57b1e41f60e4099d2c8fc8fe6ecfddbe), a well-formed forged proof rejected with `InvalidProof` (#8); the nullifier stays unspent. Every link is in [`docs/DEMO_TXS.md`](docs/DEMO_TXS.md).
> - **Version 2 (Dec 7) moves trust from the agency into the contract:** the aid builds the Poseidon Merkle tree on-chain and computes the root itself; it refuses duplicate commitments and more claims than enrolled families; each campaign has its own balance, which anyone can fund, and a claim deadline, after which (and only after which) the agency gets the leftover back; and the verifier has no admin and no upgrade, so nobody can swap it. Version 1 stays deployed and documented as history (tag `v1-testnet`).
> - **Built with Caatinga:** `ctg zk init --minimal`, `ctg zk build claim --embed-vk`, `ctg deploy` of a three-contract graph ([token](https://stellar.expert/explorer/testnet/contract/CCAWBZVFFRW7GKTHMCDXS7JZQSN3TUC55UNYNOJEPJ2JTQDZW6YUL4XA), [verifier](https://stellar.expert/explorer/testnet/contract/CCO2HGKZ3VANRGX3JA45XFUPDBBSHBR4BURZCBIGMA7OP3SGAKD6M6FB), [aid](https://stellar.expert/explorer/testnet/contract/CCRAI5HHNRTMWBTL4WZIXAO7LAWXITYBCIBFAPUNJVNCEC47SIANDT6J)), `ctg smoke` (two reads ask the deployed verifier to check a real proof: `true` as is, `false` with the recipient hash changed), `ctg regression` and `ctg ci run` on every push to main and every pull request, with a throwaway friendbot identity, `ctg zk invoke`, `ctg read --expect`, `ctg invoke` (attacks, and a valid claim submitted with `ctg invoke` alone, [`ed6a1a8e...`](https://stellar.expert/explorer/testnet/tx/ed6a1a8e781c354a32418ae878e5070e3675ff5747f808267abe9a4fe4ff0ff8)), `ctg inspect`, `ctg status`, `ctg doctor`.
> - **Check it without trusting us:** `npm ci && npm test` (circuit, scripts and the three contracts), then `npm run check:wasm`, no key needed: the WASM you compile is byte-for-byte what testnet runs, and the deployed `aid` calls exactly that verifier and token ([evidence](docs/evidencias/v2/check-wasm-testnet.log)). With no upgrade in any contract, that check holds for good.
> - **Replay the demo:** after deploying your own graph and running `npm run orgao:setup` (steps 3 and 4 of "Rodar do zero"), `npm run demo -- --pause 7` replays what the video shows; the agency and relayer keys of the graph linked above stay with the author.
> - **What is new compared with other ZK aid projects on Stellar** ([prior art](#o-que-já-existe-e-o-que-é-novo)): no single piece is new on its own (AidOs, for one, also takes the wallet as a public input and claims without a signature). What is new is the combination in one Soroban contract, checkable down to the deployed code: the family signs nothing and is paid to a wallet that does not exist yet, with the recipient bound in the proof; the nullifier scope joins the contract address and the campaign; public-aid rules are enforced on-chain (root computed by the contract, no duplicates, never more claims than families, per-campaign balance and deadline, leftover only after the deadline); the aid rejects `nullifier >= R` (Caatinga issue #339); and the chain from circuit to deployed WASM is checkable (`check:wasm`, and `ctg smoke` with a real proof on every CI run).
> - **Limits, stated:** single-party dev ceremony; the agency decides who is enrolled, sets the deadline and receives the leftover after it; the anonymity set is the size of the list; the contract does not cap a donation at what the families can still claim (the excess goes back to the agency after the deadline, and the `doar` script caps it on a best-effort basis). See the [threat model](docs/THREAT_MODEL.md), which opens with an English summary.
> - **Notes:** docs and video narration are in Portuguese; the [friction log](docs/FRICTION_LOG.md) opens with a summary for Caatinga maintainers in English; from it we sent a fix with tests ([PR #383](https://github.com/Dione-b/caatinga/pull/383), `ctg smoke` without `--source`, approved and merged by the maintainer on Dec 10), reported [#384](https://github.com/Dione-b/caatinga/issues/384) and added our TTL numbers to [#359](https://github.com/Dione-b/caatinga/issues/359#issuecomment-7441953389). In [`docs/doctor-last.txt`](docs/doctor-last.txt) the three ✗ are frontend bindings, expected in a project without a frontend; [`docs/doctor-first.txt`](docs/doctor-first.txt) ends in "blocked" because it ran before the project existed.

**Vídeo da demo (2:55):** https://youtu.be/VRml7zuX2MY

### Onde conferir cada requisito da trilha

| Requisito | Onde |
|---|---|
| Circuito, verificador e scripts de prova | `circuits/claim/`, `contracts/verifier/`, `scripts/` (a prova sai de `scripts/lib/proof.ts`) |
| `ctg zk init` e `ctg zk build` | Commit `7736cd7` (projeto criado pelo `ctg zk init --minimal`); `contracts/verifier/src/vk.rs`, gerado pelo `ctg zk build claim --embed-vk`; [`docs/evidencias/v2/ctg-status-testnet.log`](docs/evidencias/v2/ctg-status-testnet.log) |
| Circuito original | `circuits/claim/main.circom`, `merkle_proof.circom` (o Poseidon é de terceiros, e o `bits.circom` reproduz o `Num2Bits` do circomlib, com o mesmo nome de template e de sinais; ver [`THIRD_PARTY.md`](THIRD_PARTY.md)) |
| Verificador implantado na testnet pelo Caatinga | `caatinga.artifacts.json`; [`docs/evidencias/v2/deploy-testnet.log`](docs/evidencias/v2/deploy-testnet.log); [`docs/evidencias/v2/check-wasm-testnet.log`](docs/evidencias/v2/check-wasm-testnet.log) (o código na rede é o deste repositório) |
| Prova válida aceita e prova inválida recusada on-chain | Saque válido [`4e5154c7...`](https://stellar.expert/explorer/testnet/tx/4e5154c70a8300c1b78b1bc60bc1d87138492e84575f1ad7561c4f9369e633c5); prova forjada recusada numa transação FAILED [`cb090fa7...`](https://stellar.expert/explorer/testnet/tx/cb090fa73b5896e2d7a87b1b223d7cba57b1e41f60e4099d2c8fc8fe6ecfddbe); todos os links em [`docs/DEMO_TXS.md`](docs/DEMO_TXS.md) |
| Teste automatizado de rejeição | `contracts/aid/src/test.rs` (prova real contra o WASM real do verifier), `tests/circuit/`, CI no GitHub Actions; a cada push na `main` e em cada pull request, o `ctg smoke` do CI pede ao verifier implantado na testnet que verifique uma prova real (`true`) e a mesma prova com o destinatário trocado (`false`) |
| Instruções reproduzíveis | Seção "Rodar do zero", abaixo; [`docs/evidencias/v2/clone-limpo.log`](docs/evidencias/v2/clone-limpo.log) (clone do commit `177d503` num HOME vazio: testes, grafo novo, campanha, doação, saques, ataques, prazo e devolução da sobra; o da v1 está em [`docs/evidencias/clone-limpo.log`](docs/evidencias/clone-limpo.log)). Depois de `177d503` mudaram scripts (`doar`, `orgao:setup`, `verify-root`, `relayer:submit:ctg` e bibliotecas deles), sem novo clone limpo: os testes unitários deles rodam no CI a cada push na `main` e em cada pull request, mas o CI não roda esses scripts contra a rede. As mudanças foram rodadas na VM contra a testnet em [`docs/evidencias/v2/doar-limite-testnet.log`](docs/evidencias/v2/doar-limite-testnet.log) e [`docs/evidencias/v2/scripts-horario-ledger-testnet.log`](docs/evidencias/v2/scripts-horario-ledger-testnet.log); a busca do hash no `relayer:submit:ctg` mudou depois disso e só foi conferida com leituras do Horizon. Por isso o clone limpo ainda mostra o `doar` doando 1.000 BRLt logo depois do setup, e hoje ele recusa |
| Modelo de ameaças, friction log, métricas | [`docs/THREAT_MODEL.md`](docs/THREAT_MODEL.md), [`docs/FRICTION_LOG.md`](docs/FRICTION_LOG.md), [`docs/METRICS.md`](docs/METRICS.md) |
| `caatinga.config.ts`, `caatinga.artifacts.json` | Raiz do repositório (o artefato guarda, no `history` de cada contrato, os endereços da v1) |
| Saídas do `ctg doctor` | [`docs/doctor-first.txt`](docs/doctor-first.txt), [`docs/doctor-last.txt`](docs/doctor-last.txt) |
| Nenhuma chave no repositório | `.secrets/` fica fora do git; o CI cria uma identidade descartável na testnet a cada execução (friendbot) e não usa nenhuma chave do projeto |

## O problema

A Stellar já é usada para distribuir ajuda humanitária: o ACNUR pagou ajuda a deslocados na Ucrânia pela rede, e a Stellar Development Foundation oferece o Stellar Aid Assist e a [Stellar Disbursement Platform](https://developers.stellar.org/platforms/stellar-disbursement-platform), que guarda os dados pessoais fora da cadeia, mas paga cada beneficiário numa carteira, com o pagamento registrado na rede. O argumento é a rastreabilidade: todo pagamento fica público. Só que, numa blockchain pública, rastrear o dinheiro é rastrear a família. Qualquer pessoa vê quem recebeu, quanto, e tudo o que for feito depois com aquela carteira. Para uma família vulnerável, isso é convite para golpista e agiota.

No Brasil, o caso é concreto: o Garantia-Safra paga agricultores do semiárido que perdem boa parte da safra por seca ou excesso de chuva, e as enchentes do Rio Grande do Sul em 2024 exigiram pagamentos emergenciais em massa. Vários programas já publicam a lista de beneficiários; o problema da rede pública é outro: ligar cada família à carteira que recebeu e a tudo o que ela gastar depois. O Mandacaru mostra como pagar numa rede pública sem criar essa ligação.

## Como funciona

```mermaid
sequenceDiagram
    participant F as Família
    participant O as Órgão (orgao)
    participant D as Doador
    participant R as Relayer (relayer)
    participant A as Contrato aid
    participant V as Contrato verifier
    participant T as Token BRLt
    F->>O: 1. compromisso = Poseidon(nullifierKey, secret)
    O->>A: 2. enroll(compromissos): o contrato monta a árvore
    O->>A: 3. open_campaign(500 BRLt, prazo): o contrato calcula a raiz
    D->>A: 4. fund(campanha, valor), qualquer pessoa, inclusive o órgão
    Note over F: 5. gera carteira nova e a prova:<br/>"estou na lista, este é meu nullifier<br/>desta campanha, pague esta carteira"
    F->>R: 6. pacote (campanha, destinatário, nullifier, prova)
    R->>A: 7. claim(...) sem assinatura da família
    A->>V: 8. verify_proof_embedded(prova, sinais recalculados)
    A->>T: 9. transfer 500 BRLt para a carteira nova
    Note over A: depois do prazo, reclaim devolve a sobra ao órgão.<br/>Qualquer um lê stats e a lista e recalcula a raiz (verify-root)
```

1. **Cadastro.** A família gera dois segredos e entrega ao órgão só o compromisso (um hash). O órgão nunca vê os segredos. O órgão envia os compromissos ao contrato `aid`, que os põe numa árvore Merkle com Poseidon e recusa um compromisso repetido.
2. **Abertura.** O órgão abre a campanha com o valor por família e o prazo de saque. A raiz da árvore é calculada pelo próprio contrato; o órgão não a informa. Qualquer pessoa recalcula a raiz a partir dos compromissos publicados (`npm run verify-root`).
3. **Doação.** Qualquer pessoa (o órgão, uma ONG, um doador) põe dinheiro na campanha com `fund`, assinando só a própria transferência. Cada campanha tem o próprio saldo. O contrato não limita a doação ao que falta pagar: o que passar disso não paga família nenhuma e volta ao órgão depois do prazo. Por isso o `npm run doar` doa só o que falta, recusa campanha já coberta e confere de novo logo antes de doar. É um teto de melhor esforço: duas doações quase simultâneas ainda podem passar do que falta (ver o modelo de ameaças, G5).
4. **Saque.** A família cria uma carteira nova e gera uma prova que diz: "conheço os segredos de um dos compromissos da lista, este é o meu nullifier desta campanha, e o dinheiro vai para esta carteira". A prova não diz qual compromisso.
5. **Envio.** Um intermediário (relayer) envia a transação e paga a taxa, para a conta da família não aparecer. Ele não consegue trocar o destinatário: o endereço está amarrado na prova.
6. **Pagamento.** O contrato confere o prazo, as vagas e o saldo da campanha, recalcula os sinais públicos (raiz que ele calculou, escopo da campanha, hash do destinatário), confere a prova no verifier, marca o nullifier como gasto e paga 500 BRLt na carteira nova, que nunca existiu antes na rede.
7. **Prazo.** Depois do prazo, os saques e as doações param, e o órgão recebe a sobra uma vez (`reclaim`). Antes do prazo, ninguém tira dinheiro da campanha a não ser pelos saques, nem o órgão, nem fechando a campanha.
8. **Auditoria.** `stats` mostra cadastrados, saques, total pago, saldo e prazo; `commitments` publica a lista; `is_spent` mostra se um nullifier já sacou. Pelos dados da rede, ninguém, nem o órgão, liga um saque a uma família; os limites (metadados de rede, compromissos fantasmas, quem gera os segredos) estão no [modelo de ameaças](docs/THREAT_MODEL.md), seções 4 e 5.

### O circuito `claim`

`circuits/claim/main.circom`, 4.299 restrições, árvore de profundidade 16 (até 65.536 folhas):

| Sinal | Tipo | O que é |
|---|---|---|
| `nullifierKey`, `secret` | privado | Os dois segredos da família |
| `pathSiblings[16]`, `leafIndex` | privado | Caminho Merkle até a raiz |
| `nullifierHash` | público (saída) | `Poseidon255(nullifierKey, scope)`: único por família e campanha |
| `root` | público | Raiz da lista; o contrato usa a que ele mesmo calculou |
| `scope` | público | `sha256(XDR(endereço do aid) ‖ campaign_id em u32 big-endian)` truncado a 248 bits; separa campanhas |
| `recipientHash` | público | `sha256(XDR do destinatário)` truncado a 248 bits; amarra o destinatário |

O Poseidon255 sobre o campo do BLS12-381 foi copiado sem alteração de `ymcrcat/soroban-privacy-pools` (MIT, ver [`THIRD_PARTY.md`](THIRD_PARTY.md)) e conferido contra 6 vetores da implementação oficial `soroban-poseidon`. A árvore Merkle do circuito é nossa; a decomposição em bits (`bits.circom`) reproduz o `Num2Bits` do circomlib, com a mesma construção, o mesmo nome de template e os mesmos nomes de sinais (`in`, `out`); só as variáveis locais e os comentários são nossos (ver [`THIRD_PARTY.md`](THIRD_PARTY.md)). O contrato monta a mesma árvore on-chain, com o crate `soroban-poseidon` 27.0.0 da Stellar (Apache-2.0) e uma árvore incremental nossa (`contracts/aid/src/tree.rs`), e a raiz dele é conferida contra a dos scripts em 14 tamanhos de lista, de 1 a 300 folhas, e contra a definição da árvore até a árvore cheia.

### Os contratos (grafo do Caatinga)

| Contrato | O que faz |
|---|---|
| `token` | BRLt, token SEP-41 de teste ("Real de Teste", 7 casas). Credita qualquer endereço sem trustline e sem a conta existir, por isso a carteira nova recebe sem ter sido criada. Sem `upgrade` e sem `set_admin`. |
| `verifier` | O verificador Groth16 do template do Caatinga (MIT), com a chave de verificação do `claim` embutida (`ctg zk build claim --embed-vk`). Na v2 tiramos o `admin` e o `upgrade` que o template traz: ninguém troca o verificador depois do deploy. |
| `aid` | Campanhas, árvore dos compromissos (Poseidon on-chain), saldo e prazo de cada campanha, doações, nullifiers e pagamento. Recebe os endereços do `verifier` e do `token` no construtor, pelos `deployArgs` do `caatinga.config.ts`, e não tem como trocá-los nem `upgrade`. |

O `claim` do `aid` confere, nesta ordem: campanha aberta; dentro do prazo; ainda há família sem sacar (os saques nunca passam dos cadastrados); saldo da campanha cobre o valor; `nullifier < R` (defesa contra a issue #339 do Caatinga); nullifier ainda não gasto; prova válida com os sinais recalculados pelo próprio contrato. Só então grava o nullifier, atualiza os totais e transfere. Erros: `CampaignNotFound` (1), `CampaignClosed` (2), `CampaignExists` (3), `EnrollmentFrozen` (4), `NonCanonicalNullifier` (5), `NonCanonicalRoot` (6, da v1, quando o órgão informava a raiz), `AlreadyClaimed` (7), `InvalidProof` (8), `InvalidAmount` (9), `NonCanonicalCommitment` (10), `EnrollmentFull` (11), `DuplicateCommitment` (12), `NothingEnrolled` (13), `InvalidDeadline` (14), `ClaimWindowOver` (15), `AllClaimed` (16), `InsufficientFunds` (17), `ClaimWindowOpen` (18).

## Demo na testnet

As transações têm link para o stellar.expert em [`docs/DEMO_TXS.md`](docs/DEMO_TXS.md); os ataques recusados na simulação não viram transação, e a saída deles está em [`docs/evidencias/v2/`](docs/evidencias/v2/):

- Grafo da v2 implantado em 7/12 por `npx ctg deploy --network testnet --source orgao --force`: token `CCAWBZVF...L4XA`, verifier `CCO2HGKZ...M6FB`, aid `CCRAI5HH...DT6J`.
- Campanha 1 com 64 famílias sintéticas, cadastradas em dois lotes de 32; a raiz calculada pelo contrato é igual à da árvore que as famílias montam; 32.000 BRLt doados pelo órgão; saque até 5/2/2027.
- Primeiro saque: a família 20 gerou a prova e o relayer enviou o saque para `GCEC6RC6...3RX6`, uma carteira criada na hora ([`4e5154c7...`](https://stellar.expert/explorer/testnet/tx/4e5154c70a8300c1b78b1bc60bc1d87138492e84575f1ad7561c4f9369e633c5)). Um segundo saque, da família 50, foi enviado só com `ctg invoke` ([`ed6a1a8e...`](https://stellar.expert/explorer/testnet/tx/ed6a1a8e781c354a32418ae878e5070e3675ff5747f808267abe9a4fe4ff0ff8)).
- Ataques recusados pelo contrato na simulação (nada é enviado nem cobrado): prova forjada (#8), relayer trocando o destinatário (#8), replay (#7), `nullifier + R` (#5), pelos scripts; os três últimos também pela CLI do Caatinga (`ctg invoke` entre dois `ctg read --expect`).
- Transações FAILED gravadas no ledger, enviadas sem simulação e recusadas durante a execução, com o nullifier continuando livre: prova forjada bem formada (pontos válidos da curva, mas a equação do Groth16 não fecha; o verifier devolve falso e o aid responde #8), na demo e no `attack:failed-tx`.
- Campanha 2, ensaio de prazo curto (4 famílias, 8 minutos): doação de terceiro, saques, devolução ao órgão recusada antes do prazo (#18), saque e doação recusados depois dele (#15), sobra devolvida uma vez só ([`docs/evidencias/v2/prazo-e-devolucao-testnet.log`](docs/evidencias/v2/prazo-e-devolucao-testnet.log)).
- Contratos e dados da campanha 1 renovados até cerca de junho de 2027 (`npm run orgao:extend`); sem isso, o verifier seria arquivado em 7 dias.
- **Versão 1 (histórico).** O grafo de 5/12 (token `CAN5WIAW...GLLC`, verifier `CBGZS5JA...FHPX`, aid `CCJXDVSJ...I4PL`) continua na testnet, com as transações dele na seção "Versão 1" do `DEMO_TXS.md`. O código está na tag `v1-testnet`. Na v1, o órgão informava a raiz, havia um saldo único para todas as campanhas e o verifier tinha `upgrade`.

## Site de demonstração

<https://otavioturatti.github.io/mandacaru/>, em português e inglês, só com a RPC pública da testnet e o friendbot (nenhuma chave do projeto, nenhum servidor nosso):

1. **As 100 famílias.** No topo, cada família cadastrada na campanha 4 é uma flor de mandacaru desenhada a partir do compromisso que ela publicou no contrato (o hash define o número de pétalas, o giro e o tamanho). As que já sacaram não são marcadas, porque não há como saber quais são; o título traz o número real de saques.
2. **Sacar como uma das famílias.** Com uma das 100 credenciais de demonstração da campanha 4 (públicas de propósito, só as dela), o navegador monta o caminho na árvore, gera a prova Groth16 (de 1 a 3 s), cria uma carteira nova e uma conta descartável que faz o papel do relayer (friendbot), simula e envia o `claim` e mostra a transação e o saldo de 10 BRLt. Lado a lado, a página mostra o que fica só no navegador (os segredos e o caminho de 16 níveis até a raiz, que acende enquanto a prova é calculada) e o que a rede vê (raiz, nullifier, destinatário e prova). Quando a prova sai, a flor da credencial volta para o meio das outras.
3. **Tente enganar o contrato**, só na simulação: repetir um saque (`AlreadyClaimed`, #7), trocar o destinatário de uma prova válida (`InvalidProof`, #8) e adulterar a prova (`InvalidProof`, #8), com o estado conferido antes e depois e os links das transações FAILED reais.
4. **Confira você mesmo.** Os números de cada campanha vêm do contrato; o navegador baixa a lista de compromissos publicada, recalcula a raiz da árvore de Poseidon e a compara com a gravada no contrato. A mesma seção lista os contratos, as transações de abertura e os arquivos do circuito, com o sha256 conferido.

O site (`web/`, Vite e TypeScript) usa os mesmos módulos que os scripts: a parte pura de `scripts/lib/` (codificação, Poseidon pelo circuito `hash2`, árvore, entradas e bytes da prova, chamadas ao contrato) ficou em `scripts/lib/shared/`, e os testes de `tests/site/` conferem que o mesmo segredo dá o mesmo nullifier, a mesma raiz e os mesmos bytes de prova nos dois. Os arquivos do circuito são os versionados em `.artifacts/zk/claim/`, e o navegador confere o sha256 de cada um antes de usar.

```bash
npm run site:dev                    # servidor local em http://localhost:5173/mandacaru/
npm run site:build                  # gera web/dist (precisa do npm run circuit:hash2 antes)
npm run site:e2e                    # saque real na testnet com os módulos do site, e as três fraudes
```

A campanha 4 e os saques feitos pelo site estão em [`docs/DEMO_TXS.md`](docs/DEMO_TXS.md#campanha-4-a-do-site-de-demonstração-1012) e em [`docs/evidencias/v2/site/`](docs/evidencias/v2/site/). O `.github/workflows/pages.yml` publica o site no GitHub Pages a cada push na `main` que mexa nele.

## Rodar do zero (Ubuntu 24.04, x86_64)

> Em Mac com Apple Silicon (arm64), o Caatinga não baixa o circom (ele só baixa para Linux e macOS x86_64): compile o circom 2.1.9 do código-fonte e aponte a variável `CIRCOM` para o binário, e instale a Stellar CLI 28 pelo `cargo`. A igualdade byte a byte do WASM com o da rede só foi conferida em Linux.

### 1. Ferramentas

```bash
sudo apt-get update
sudo apt-get install -y build-essential pkg-config libssl-dev git curl jq python3 libdbus-1-3 libudev1
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal --default-toolchain 1.100.1
source "$HOME/.cargo/env"
rustup target add wasm32v1-none

mkdir -p "$HOME/.local/bin"
echo 'export PATH="$HOME/.local/bin:$PATH"' >> "$HOME/.bashrc"
export PATH="$HOME/.local/bin:$PATH"
# Stellar CLI 28.0.0, a última versão testada pelo Caatinga 3.14.1
curl -fsSL -o /tmp/stellar.tar.gz https://github.com/stellar/stellar-cli/releases/download/v28.0.0/stellar-cli-28.0.0-x86_64-unknown-linux-gnu.tar.gz
echo "207544486734fccb4df1afc4a7745478f9f1e21688b2f9506f0ef36f60ce3fdc  /tmp/stellar.tar.gz" | sha256sum -c -
tar -xzf /tmp/stellar.tar.gz -C "$HOME/.local/bin" stellar
# circom 2.1.9, o mesmo binário (e SHA-256) que o Caatinga baixa
curl -fsSL -o "$HOME/.local/bin/circom" https://github.com/iden3/circom/releases/download/v2.1.9/circom-linux-amd64
echo "e5575829252d763b7818049df9de2ef9304df834697de77fa63ce7babc23c967  $HOME/.local/bin/circom" | sha256sum -c -
chmod +x "$HOME/.local/bin/circom"
```

O `@caatinga/cli` 3.14.1 vem como dependência do projeto (`npx ctg`); não precisa de instalação global. O snarkjs 0.7.5 vem como dependência de teste, e o Caatinga instala a mesma versão para si na primeira prova.

### 2. Projeto e testes

```bash
git clone https://github.com/otavioturatti/mandacaru.git
cd mandacaru
npm ci
npm test            # circuito e scripts (vitest), ctg build e cargo test dos três contratos
npm run check:wasm  # o WASM que você acabou de compilar é o código que a testnet executa?
npx ctg doctor
```

### 3. Implantar o seu próprio grafo

Os contratos em `caatinga.artifacts.json` têm o nosso órgão como admin, então para cadastrar famílias você implanta o seu (o `orgao:setup` recusa rodar com uma identidade que não seja a admin do aid). As chaves do circuito (`.artifacts/zk/claim/`), o powers of tau (`ceremony/`) e a VK embutida no verifier estão versionados: **não rode `ctg zk build`**, porque, como diz a [documentação de ZK do Caatinga](https://github.com/Dione-b/caatinga/blob/v3.14.1/docs/zk.md), ele "runs a fresh dev trusted setup every time": as chaves mudam e a prova deixa de bater com o verifier que você implantar sem recompilar.

```bash
stellar keys generate orgao --network testnet --fund
stellar keys generate relayer --network testnet --fund
stellar keys generate doador --network testnet --fund     # só para o npm run doar
npx ctg deploy --network testnet --source orgao --force   # grafo token + verifier + aid
npx ctg smoke --network testnet --source relayer
```

### 4. Campanha, saque e ataques

```bash
npm run orgao:setup                  # 64 famílias sintéticas, campanha 1, prazo de 60 dias, 32.000 BRLt doados pelo órgão
npm run verify-root                  # recalcula a raiz a partir dos compromissos publicados e confere os totais
npm run doar -- --amount 1000        # um terceiro doa o que ainda falta (na testnet, o órgão emite os BRLt para ele antes); logo depois do setup, que já cobriu tudo, o script recusa e explica por quê
npm run familia:prove -- --family 3  # carteira nova + prova; imprime o caminho do pacote
npm run relayer:submit -- .secrets/claims/campanha-1-<prefixo da família 3>.json
npm run familia:prove -- --family 4  # pacote de outra família, para o saque pela CLI
npm run relayer:submit:ctg -- .secrets/claims/campanha-1-<prefixo da família 4>.json   # o mesmo saque só com ctg invoke + ctg read --expect
npm run orgao:extend                 # renova o TTL dos contratos, da campanha e da lista (o verifier nasce com 7 dias)
npm run demo -- --pause 7            # o que o vídeo mostra: um saque e três fraudes, em cerca de 70 s

npm run attack:tampered        # prova forjada: InvalidProof (#8)
npm run attack:swap-recipient  # relayer troca o destinatário: InvalidProof (#8)
npm run attack:replay          # saque repetido: AlreadyClaimed (#7)
npm run attack:alias           # nullifier + R: NonCanonicalNullifier (#5)
npm run attack:failed-tx       # prova forjada enviada sem simulação: transação FAILED no ledger
npm run attack:cli -- <pacote já sacado> <pacote ainda não sacado>   # replay, nullifier + R e troca de destinatário por ctg invoke + ctg read --expect

# prazo e devolução, numa campanha curta separada:
npm run orgao:setup -- --campaign 2 --families 4 --minutes 8
npm run orgao:reclaim -- --campaign 2   # antes do prazo: ClaimWindowOpen (#18); depois: devolve a sobra ao órgão
```

No `attack:cli`, o pacote já sacado é o do `relayer:submit`; o ainda não sacado é qualquer outro arquivo de `.secrets/claims/` de uma família que não sacou (o `attack:tampered` e o `attack:failed-tx` geram um). O script confere os dois estados antes de atacar.

Os segredos das famílias, os pacotes de saque e as carteiras novas ficam em `.secrets/` (fora do git, arquivos legíveis só pelo dono). Na demo, um único script gera os segredos das 64 famílias; no uso real, cada família gera os seus no próprio celular (ver o modelo de ameaças, seção 5).

## Testes

| Onde | O que cobre |
|---|---|
| `tests/circuit/claim.test.ts` | Família válida gera o nullifier esperado; o gerador de witness honesto falha com irmão errado, chave errada, raiz errada, índice fora da árvore (65.537, com os mesmos 16 bits baixos da folha certa, para que só a faixa esteja errada) e índice de outra folha; ordem dos sinais públicos lida do `.sym` |
| `tests/circuit/r1cs.test.ts` | O próprio sistema de restrições (`main.r1cs`): o witness honesto satisfaz as 4.299 restrições, há 16 restrições booleanas, um bit do índice valendo 2 viola uma delas, o índice da folha + 2^16 com os mesmos bits viola alguma restrição, `recipientHash` está restrito, e mudar só um dos quatro sinais públicos no witness honesto viola alguma restrição (condição necessária, não prova de unicidade) |
| `tests/circuit/keys.test.ts` | A zkey versionada deriva de `main.r1cs` e do powers of tau versionado (confirmado por `snarkjs zkey verify`), exporta a `verification_key.json` versionada, e o `vk.rs` do verifier tem os mesmos bytes |
| `tests/circuit/prove.test.ts` | Depois de uma prova real, não sobra nenhum witness (`.wtns`) nem arquivo com os segredos da família (em decimal, hexadecimal ou binário) em `.artifacts/zk/claim/`, com as subpastas, nem no diretório temporário usado pela prova. O teste vê o que sobra no disco, não um arquivo gravado e apagado durante a prova; que o witness fica na memória é o que o `snarkjs groth16 fullprove` faz |
| circomspect 0.9.0 (análise estática, rodado à mão, fora do CI) | Dois avisos, ambos esperados e explicados no modelo de ameaças, e três notas informativas sobre aritmética de campo, todas do `main.circom`, o único rodado com `-l INFO`; os outros três arquivos rodaram com `-l WARNING`, que não mostra notas ([`docs/evidencias/circomspect.log`](docs/evidencias/circomspect.log)) |
| `tests/lib/*.test.ts` | Poseidon do circuito contra 6 vetores oficiais; codificação de escopo e destinatário contra os vetores de `encoding.json` (de onde sai o `test_fixtures.rs` do Rust); árvore, e os vetores de raiz do Rust em dia com ela; leitura da lista em páginas; o script da família, rodado até gravar o pacote (com a rede, o arquivo das famílias e a prova simulados), com o destinatário dado e criando a carteira nova, lê só a lista e a situação da campanha (sem perguntar pelo próprio nullifier); auditoria (raiz, repetidos, saques acima dos compromissos distintos, total pago); doação que falta em cada campanha, se ela ainda aceita doação e quanto o `doar` envia (só o que falta, nunca valor zero nem a menos de um minuto do prazo), a segunda conferência dele antes de doar e a falha do `fund` depois da emissão; leitura da lista com limite de 256 páginas; abertura só com a raiz da árvore das famílias, simulada antes de enviar com os mesmos argumentos do envio, e, na retomada, conferência da raiz e da lista publicada contra as famílias salvas; flags da linha de comando (flag sem valor é erro, e `--families` e `--batch` do `orgao:setup` valem pelo menos 1); horário do ledger lido da RPC; pacote de saque sem segredos; pasta temporária dos segredos da prova (inclusive um Ctrl+C ou SIGTERM de verdade num processo filho); chaves cujo TTL o órgão renova, página por página; conferência do WASM e das ligações do aid |
| `contracts/aid/src/tree_test.rs` (5 testes) | Os valores de subárvore vazia são os hashes Poseidon esperados; a raiz incremental do contrato é igual à dos scripts em 14 tamanhos, de 1 a 300 folhas; árvore vazia; cerca de um hash por folha inserida; e, numa árvore em que todo nó tem filhos diferentes, a raiz do contrato é a da definição da árvore em 17 tamanhos, de 0 até a árvore cheia, passando pelas viradas de nível |
| `contracts/aid/src/test.rs` (50 testes) | Prova real do snarkjs verificada pelo WASM real do verifier: saque válido paga e marca o nullifier; prova forjada, bytes corrompidos, destinatário trocado, replay, `nullifier + R` (e um teste mostra que, na conversão para `Fr` que o aid faz, `n + R` vira o mesmo valor que `n` e o verifier real aceita a prova; por isso a checagem fica no aid), a mesma prova com outro nullifier, em outra campanha com a mesma lista ou em outro aid implantado, outra lista, campanha fechada ou inexistente. Da v2: raiz igual qualquer que seja a divisão em lotes, compromisso repetido (em outro lote e no mesmo, e o lote recusado não deixa nada gravado), lista em páginas, limite de 65.536 cadastros (com a raiz da árvore cheia, montada no armazenamento), lista vazia que não muda a lista nem a raiz, cadastro de 32 dentro do limite de instruções da rede (o primeiro lote e o último, o mais caro), abertura sem cadastro, com valor zero ou negativo ou prazo no passado, saldos separados por campanha, saque até o prazo e não depois, saque e doação numa campanha fechada e vencida recusados como fechada (#2 vem antes de #15), saque recusado quando todos já sacaram (#16 antes de olhar a prova, também com prova adulterada) ou sem saldo (sem gastar o nullifier), família que já sacou recebendo #17 sem saldo e #7 depois de nova doação, doação por qualquer um com a própria assinatura, aceita até o instante do prazo e recusada depois dele ou em campanha fechada, doação em nome do próprio aid recusada pela autorização do host (sem autorização nenhuma, e com uma autorização em nome do aid, que o host tenta validar no `__check_auth` que o aid não tem), transferência do token que falha desfazendo o saque inteiro, com o trap localizado no `transfer` do token (os dois com o aid em WASM, para ver o erro exato do host), devolução só depois do prazo, só da sobra e sem tocar outra campanha, recusada para campanha inexistente, e a devolvida ao próprio aid fica presa nele; só a admin administra, inclusive na abertura (a assinatura exigida é exatamente a da admin; sem ela, com o aid em WASM, as quatro chamadas são recusadas com `Error(Auth, InvalidAction)`); o nullifier gasto fica no armazenamento persistente com prazo de 120 dias e, arquivado, continua bloqueando o saque (`AlreadyClaimed`); cada cadastro, abertura, doação, saque, fechamento e devolução publica o seu evento (`Enrolled`, `Opened`, `Funded`, `Claimed`, `Closed`, `Reclaimed`) |
| `tests/site/*.test.ts` | O site contra os scripts: Poseidon do navegador (circuito `hash2` pelo `circom_runtime`) contra os vetores oficiais e o dos scripts; árvore, caminhos, nullifier, raiz e entradas da prova iguais aos do `makeClaim` para o mesmo segredo; uma prova real feita pelo módulo do site verifica com a `verification_key.json` versionada, com os bytes do `proofBytes` dos scripts, e falha com o destinatário trocado; pacote e argumentos do `claim` iguais aos dos scripts; as credenciais publicadas são 100, marcadas como de demonstração, e cada compromisso é o Poseidon dos segredos; o pacote do saque publicado não tem segredo; com a rede simulada, o envio é um só `claim` no aid, assinado pela conta descartável, e as fraudes (b) e (c) mudam só o que deveriam; os textos em português e inglês têm as mesmas chaves |
| `tests/smoke-config.test.ts` | A prova que o `ctg smoke` manda ao verifier implantado é a mesma de `test_fixtures.rs`, com os sinais na ordem do circuito, e a variante com o hash do destinatário + 1 espera `false` |
| `contracts/verifier` (2 testes), `contracts/token` (6 testes) | Verifier: o teste do scaffold verifica uma prova de exemplo, e o nosso usa o WASM compilado (o mesmo da testnet): ele exporta só `verify_proof` e `verify_proof_embedded`, e `upgrade`, `admin` e `set_admin` falham por função inexistente. Token: nome e símbolo, emissão só pela admin, transferência para um endereço que nunca existiu, assinatura de quem transfere, saldo insuficiente e valores negativos |
| GitHub Actions (`.github/workflows/ci.yml`) | Recompila o circuito e confere byte a byte `main.r1cs`, `main.wasm` e `main.sym`; vitest (com a ligação r1cs, ptau, zkey, VK e `vk.rs`), typecheck, build do site e shellcheck; `cargo test`; `ctg build` e confere os três WASM contra o registrado e contra o código que a testnet executa, e que o aid chama o verifier e o token conferidos; testes do aid contra esses mesmos WASM. Actions fixadas por SHA; nenhuma chave do projeto: o CI cria uma identidade descartável pelo friendbot e roda `ctg regression` e `ctg ci run` contra os contratos implantados. |

## Uso do Caatinga

O projeto nasceu de `ctg zk init --minimal` (commit `7736cd7`), e cada etapa passa pelo Caatinga:

| Etapa | Comando ou API do Caatinga | Onde ver |
|---|---|---|
| Do circuito ao verificador | `ctg zk build claim --embed-vk` compila o circuito, gera as chaves e embute a VK no verifier; `ctg estimate verify claim` estimou o custo da verificação (54,74M instruções), depois conferido contra o `claim` real na testnet | `contracts/verifier/src/vk.rs`; [`docs/METRICS.md`](docs/METRICS.md) |
| Prova da família | API `proveCircuit` e `serializeProof` do `@caatinga/zk`, com o input numa pasta temporária fora do repositório | `scripts/lib/proof.ts` |
| Verificação direta | `ctg zk invoke claim --embed-vk` (simulação) contra o verifier da v2: prova aceita, e recusada com `public.json` adulterado | [`docs/evidencias/v2/zk-invoke-testnet.log`](docs/evidencias/v2/zk-invoke-testnet.log) |
| Deploy do grafo | `ctg build` e `ctg deploy`, com `dependsOn`, `deployArgs` (`${contracts.verifier.contractId}`, `${source.address}`) e `postDeployRead`; na v2, `ctg deploy --force` criou contratos novos, e o `caatinga.artifacts.json` guardou os da v1 no `history` | `caatinga.config.ts`; `caatinga.artifacts.json`; [`docs/evidencias/v2/deploy-testnet.log`](docs/evidencias/v2/deploy-testnet.log) |
| Conferência depois do deploy | `ctg smoke` com 5 leituras: token e aid respondem, e o verifier implantado verifica uma prova real (`true`) e recusa a mesma prova com o hash do destinatário trocado (`false`); `ctg inspect`, `ctg status`, `ctg doctor` | [`docs/evidencias/v2/ctg-smoke-testnet.log`](docs/evidencias/v2/ctg-smoke-testnet.log), [`docs/evidencias/v2/inspect-testnet.log`](docs/evidencias/v2/inspect-testnet.log), [`docs/evidencias/v2/ctg-status-testnet.log`](docs/evidencias/v2/ctg-status-testnet.log); `docs/doctor-*.txt` |
| Saque e ataques pela CLI | `ctg invoke aid.claim` entre `ctg read --expect`: um saque válido ([`ed6a1a8e...`](https://stellar.expert/explorer/testnet/tx/ed6a1a8e781c354a32418ae878e5070e3675ff5747f808267abe9a4fe4ff0ff8)) e três ataques recusados | [`docs/evidencias/v2/saque-ctg-cli-testnet.log`](docs/evidencias/v2/saque-ctg-cli-testnet.log); [`docs/evidencias/v2/ataques-ctg-cli-testnet.log`](docs/evidencias/v2/ataques-ctg-cli-testnet.log) |
| CI | A cada push na `main` e em cada pull request, `ctg regression` (build e smoke, sem deploy) e `ctg ci run` (doctor e smoke), com uma identidade descartável financiada pelo friendbot | `.github/workflows/ci.yml` |

Onde usamos o `@stellar/stellar-sdk` ou outra ferramenta, e por quê:

- **Scripts em Node** (`scripts/relayer/submit.ts`, `scripts/orgao/`, `scripts/doar.ts`, `scripts/demo.ts`, `scripts/verify-root.ts`, `scripts/attack/`): simulam e enviam transações no mesmo processo com o stellar-sdk, pelo cliente dinâmico (`contract.Client.from`, que lê a interface do contrato na rede) ou, no `orgao/extend.ts` e nos ataques de transação crua, pelo `TransactionBuilder`. Quem gera a prova é a família (`scripts/familia/prove.ts`; na demonstração, o `demo.ts`); o relayer recebe o pacote pronto. O mesmo saque também é enviado só com `ctg invoke aid.claim`, em `npm run relayer:submit:ctg`.
- **Renovação de prazo (TTL)**: o Caatinga não tem `ctg extend` (issue #359), então o `npm run orgao:extend` renova as entradas com o stellar-sdk.
- **Código implantado**: o `ctg inspect` compara o WASM local com o artefato, mas na rede só confere que a interface responde. O `npm run check:wasm` lê da testnet o hash do código de cada contrato e compara com o WASM compilado.
- **Circuito no CI**: o CI recompila o circuito com o mesmo binário do circom que o Caatinga fixa (2.1.9, mesmo SHA-256) e compara byte a byte com os artefatos versionados. Não roda `ctg zk build`, porque ele refaz a cerimônia de desenvolvimento a cada execução e geraria chaves diferentes das que o verifier implantado usa.

A lista completa, com os comandos que não usamos e por quê, os tempos e os custos medidos, está em [`docs/METRICS.md`](docs/METRICS.md). Os atritos, com horário e tempo perdido, estão em [`docs/FRICTION_LOG.md`](docs/FRICTION_LOG.md).

## O que já existe e o que é novo

O padrão não é novo: compromisso numa árvore, nullifier por rodada, destinatário amarrado na prova e relayer vêm do Tornado Cash e do Semaphore, já foram estudados para ajuda humanitária (EPFL e CICV em 2023, EthSystems em 2026) e aparecem em projetos de hackathon de auxílio com ZK na própria Stellar. A tabela diz o que cada um faz, conferido no código de cada repositório em 5/12/2026.

| Trabalho | Relação com o Mandacaru |
|---|---|
| Tornado Cash | Origem do padrão compromisso + nullifier + destinatário amarrado na prova (o quadrado do sinal) + relayer: saque sem assinatura para um endereço novo, no Ethereum. A árvore incremental do nosso contrato segue o desenho da dele (uma fronteira com um nó por nível). |
| Semaphore (PSE) e zkdrops (a16z) | Mesmo desenho de circuito: compromisso numa árvore de grupo, nullifier por escopo e uma mensagem pública amarrada; os zkdrops usam isso para um saque único de uma lista fechada. O Stealthdrop chega ao mesmo resultado provando, por assinatura dentro do circuito, a posse de um endereço da lista. |
| Wang, Lueks, Sukaitis, Graf Narbel e Troncoso, ["Not Yet Another Digital ID: Privacy-Preserving Humanitarian Aid Distribution"](https://arxiv.org/abs/2303.17343), IEEE S&P 2023 (EPFL e CICV) | A referência mais antiga que conhecemos para distribuir ajuda humanitária com privacidade e "uma vez por rodada", com requisitos levantados com o CICV. Sem blockchain: smartcard e celular. |
| [Resilient Disbursement Rails](https://ethsystems.org/writeups/resilient-disbursement-rails/) (EthSystems, antes IPTF na Ethereum Foundation, maio de 2026; [código](https://github.com/ethsystems/pocs/tree/master/pocs/private-payment/resilient-disbursement-rails)) | Desembolso humanitário na EVM com Noir: nullifier por rodada, contrato e cadeia; relay amarrado na prova; destino stealth derivado no circuito e pool blindado. É mais forte que o Mandacaru na saída: lá a carteira de destino não liga à pessoa nem na hora de gastar. Roda numa cadeia local de teste. |
| Post "Prototyping Privacy Pools on Stellar", publicado no blog da Stellar por Yan Michalevsky, e o código dele, [`ymcrcat/soroban-privacy-pools`](https://github.com/ymcrcat/soroban-privacy-pools) (MIT) | Mesmo núcleo em Soroban e origem do Poseidon255 em Circom que usamos. O post diz: "The Zero-Knowledge proof must include the recipient address. This is not yet implemented in main.circom." O contrato exige a assinatura de quem recebe (`to.require_auth()`). A árvore é calculada no próprio contrato, como na v2 do Mandacaru (na v1, o órgão informava a raiz). |
| [Stellar Private Payments](https://github.com/NethermindEth/stellar-private-payments) (Nethermind, developer preview publicado pela Stellar) | Pool privado na testnet com Groth16, que amarra o destinatário na prova (pelo `extDataHash`). É um pool de depósitos e saques; o Mandacaru não é um pool. |
| Auxílio com ZK na Stellar, de hackathons de junho e julho de 2026: [AidOs](https://github.com/Kingnanaweb3/AidOs), [zk-aidshield](https://github.com/cyberrockng/zk-aidshield), [stellar-zk-aidpass](https://github.com/Carlys17/stellar-zk-aidpass), [attestless-aid](https://github.com/gabrielantonyxaviour/attestless-aid) | AidOs (Noir, BN254): carteira como entrada pública, saque sem assinatura, paga XLM; o nullifier não tem escopo de campanha no circuito. zk-aidshield (Circom, Groth16 BLS12-381): carteira e campanha amarradas, mas o saque exige a assinatura do beneficiário; tem revogação de emissor, expiração e governança, que o Mandacaru não tem. stellar-zk-aidpass (Circom, Groth16 BLS12-381): nullifier com escopo, sem destinatário na prova e sem pagamento. attestless-aid: só a especificação (Groth16 BN254, USDC), sem circuito nem contrato no repositório. |

O que este projeto entrega. Nenhuma peça, sozinha, é inédita: o AidOs, por exemplo, também põe a carteira como entrada pública e saca sem assinatura. O que é novo é a combinação, num contrato Soroban só e conferível até o código que a rede executa:

- **Saque sem assinatura nenhuma, para uma carteira escolhida na hora, que ainda não existe na rede.** O destinatário vai amarrado na prova e o contrato calcula o hash a partir do endereço da chamada, então o relayer (ou quem copiar a transação) não consegue desviar, e a família não precisa de conta nem de XLM. Isso vale para o BRLt, um token SEP-41; com uma stablecoin clássica pela SAC (USDC, BRZ), uma carteira G precisaria existir e ter trustline, e um endereço de contrato (C...) receberia sem isso.
- **As regras de um auxílio público no próprio contrato, não num pool:** o contrato monta a lista e calcula a raiz (Poseidon on-chain), recusa compromisso repetido, nunca paga mais saques que famílias, guarda um saldo por campanha que qualquer pessoa pode reforçar, e só devolve a sobra ao órgão depois do prazo. O escopo do nullifier junta o endereço do contrato e a campanha, então o mesmo segredo dá números diferentes em cada campanha e em cada implantação.
- **Nada muda depois do deploy:** nenhum dos três contratos tem `upgrade`, e o verifier não tem dono. O que o `check:wasm` mostra hoje vale para sempre.
- **Checagem `nullifier < R` no aid** (issue #339): os verificadores que o snarkjs gera para Solidity já recusam entradas fora do campo, mas o verificador do template do Caatinga não; por isso a checagem fica no aid, testada e demonstrada contra o contrato da testnet (em simulação).
- **Ligação conferível do circuito até o código na rede**: a zkey deriva do r1cs e do powers of tau versionados (confirmado por `snarkjs zkey verify`), a VK sai da zkey e é a embutida no verifier, o WASM implantado é reproduzível byte a byte, e o `check:wasm` confere contra a rede o código dos três contratos e que o aid chama esse verifier e esse token. Prova forjada recusada também como transação FAILED no ledger. Tudo construído com o Caatinga.
- **O caso de uso brasileiro**: auxílio de seca no semiárido, o bioma que dá nome ao hackathon.

## Por que conhecimento zero, e por que on-chain

Sem a prova, há duas saídas ruins. Pagar direto na carteira conhecida de cada família expõe a lista de beneficiários e tudo o que cada uma faz com o dinheiro. Pagar fora da cadeia volta a exigir confiar no órgão para dizer quem recebeu e quanto. A prova de conhecimento zero separa as duas coisas: a regra (só quem está na lista, uma vez só, para a carteira que escolher) é verificada por todos, e a prova não revela qual família sacou (os limites, como os metadados de rede, estão no modelo de ameaças, seção 5).

A blockchain é o que torna a regra pública: o contrato monta a lista, guarda o dinheiro de cada campanha e os nullifiers gastos, e qualquer doador ou auditor confere os totais sem pedir planilha ao órgão. O token SEP-41 de teste permite pagar uma carteira que nunca existiu (com uma stablecoin clássica pela SAC, a carteira precisaria existir e ter trustline), e o relayer permite que a família saque sem ter conta nem XLM.

## Limitações

Resumo; o detalhe está em [`docs/THREAT_MODEL.md`](docs/THREAT_MODEL.md):

- Cerimônia de desenvolvimento de uma parte só (`dev-single-party`): quem a rodou poderia forjar provas e sacar no lugar das famílias que ainda não sacaram, até o saldo da campanha. Produção exigiria cerimônia multipartes.
- O órgão decide quem entra na lista (e poderia cadastrar compromissos dele), escolhe o prazo, pode encerrar uma campanha antes dele (as famílias que não sacaram ficam sem saque) e, depois do prazo, recebe a sobra no endereço que escolher, sem devolução proporcional aos doadores. É também admin do token de teste.
- O anonimato é do tamanho da lista; IP e horário ficam com o relayer e com o nó RPC que a família consulta; para gastar, a carteira nova precisa virar uma conta (reserva em XLM), e quem a cria fica ligado a ela. Doações são públicas.
- Até 65.536 famílias por campanha (a capacidade da árvore); na testnet, exercitado com 64 e com 4, e os lotes de 32 cadastrados na testnet usaram cerca de 10% do limite de instruções de uma transação, e o mais caro, o último da árvore, custa no teste um terço a mais que o primeiro. Testnet apenas, sem auditoria.

## Estrutura

```text
circuits/claim/      circuito do saque (Poseidon255 vendorizado, Merkle, bits)
circuits/hash2/      circuito auxiliar: o mesmo Poseidon usado pelos scripts
ceremony/            powers of tau (dev, uma parte) de onde saiu a chave do circuito
contracts/aid/       campanhas, árvore dos compromissos, saldo e prazo, nullifiers e pagamento
contracts/verifier/  verificador Groth16 do Caatinga com a VK embutida, sem admin e sem upgrade
contracts/token/     BRLt (SEP-41)
scripts/             órgão, família, doador, relayer, ataques e verificações
scripts/lib/shared/  a parte pura das bibliotecas, usada pelos scripts e pelo site
web/                 site de demonstração (Vite e TypeScript), publicado no GitHub Pages
tests/               testes de circuito e dos scripts, vetores compartilhados com o Rust
docs/                modelo de ameaças, métricas, friction log, transações e evidências (v2 em docs/evidencias/v2/)
caatinga.config.ts   grafo dos contratos
caatinga.artifacts.json  contratos implantados na testnet
```

## Licença

MIT ([`LICENSE`](LICENSE)). Código de terceiros e licenças em [`THIRD_PARTY.md`](THIRD_PARTY.md).

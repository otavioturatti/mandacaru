# Mandacaru

**Auxílio emergencial pago pela blockchain sem expor quem recebeu.** O órgão mantém um cadastro único em que cada família é um hash que esconde os segredos dela, o município e a renda; cada campanha (uma enchente no Rio Grande do Sul, uma seca no sertão) escolhe os municípios atendidos e a renda máxima por pessoa. A família que se encaixa saca uma vez por campanha, para uma carteira nova, com uma prova de conhecimento zero que não revela qual família é, nem o município, nem a renda; um intermediário envia a transação e não consegue desviar o dinheiro; qualquer pessoa doa para a campanha e confere os totais; e o contrato, que ninguém pode trocar, guarda o dinheiro de cada campanha até o prazo. Feito com o [Caatinga](https://github.com/Dione-b/caatinga) na testnet da Stellar.

> **For judges (English, 2 minutes).** Mandacaru pays emergency aid on Stellar without linking each payment to a family. **Version 3 (Dec 10, current):** the agency keeps one registry for all campaigns, and each leaf hides a family's secrets, its municipality (IBGE code) and its monthly income per person. Each campaign opens with criteria (up to 8 municipalities and a maximum income), and an eligible family claims once per campaign, to a fresh wallet, with a Groth16 proof (Circom, BLS12-381, 6,772 constraints, 5 public signals) that says "my leaf is in the registry as it was when this campaign opened, my municipality is on the list, my income is within the limit", and nothing more. A relayer submits the claim but cannot redirect it; anyone can fund a campaign, and totals stay public.
>
> - **Version 3 on testnet** ([all transactions](docs/DEMO_TXS.md#versão-3-atual-1012)): [token](https://stellar.expert/explorer/testnet/contract/CBGFYIYQ7LU7WPURJYLIZ7MGSA46DZEB4VDJNXFQPCF4B5IHAS7RW4GP), [verifier](https://stellar.expert/explorer/testnet/contract/CARTMNTQQZ4LL2C26QIENVUHXEP3A53MOFATM3GNWXGQNIRSW2RQRA5A), [aid](https://stellar.expert/explorer/testnet/contract/CANNMRP6YNTNG4T5DDKJHMRAILRH2V7ZGGOOUTZCDCLADHTLY6EAY7UP). Four campaigns over one registry of 142 synthetic families: "Enchente RS" (4 municipalities of the Porto Alegre metro area, income up to R$ 800), "Seca no sertão" (8 municipalities, all on IBGE's official semi-arid list, up to R$ 600), a third RS campaign opened after a second enrollment batch, and the website's campaign. The same family claimed in campaigns 1 and 3 with unlinkable nullifiers; a family enrolled later claimed only in campaign 3.
> - **Valid proof accepted on-chain:** claim [`a554e678...`](https://stellar.expert/explorer/testnet/tx/a554e678032d9c00e9a23351ad8132f604ddf2305efcec947f4379ddac3c5cab), relayer pays a wallet created on the spot.
> - **Invalid proofs rejected on-chain:** FAILED transaction [`52458d35...`](https://stellar.expert/explorer/testnet/tx/52458d357f2f69f116531b350fb2ffb1fcc5dcd8ef093b2a146f17b60996ebd3), a valid proof for campaign 1 sent to campaign 3 (root, scope and criteria are the contract's, per campaign), rejected with `InvalidProof` (#8); FAILED [`c12643e3...`](https://stellar.expert/explorer/testnet/tx/c12643e37d6babcd9789c0d13d9004b9cf9869e381902c5de0b43c97973c8345), a well-formed forged proof. A family outside the municipality list or above the income limit cannot even produce a proof: the witness fails ([outside the list](docs/evidencias/v3/ataque-municipio-fora-da-lista.log), [above the limit](docs/evidencias/v3/ataque-renda-acima-do-limite.log)).
> - **Video (2:55, narrated in Portuguese, recorded on version 2):** https://youtu.be/VRml7zuX2MY
> - **Try it in your browser:** https://otavioturatti.github.io/mandacaru/ (Portuguese and English) runs version 3 on campaign 4. The flower field is the registry itself (the 142 leaves read from the contract), and the campaign's rules are read from the contract too. You claim 10 test BRLt as one of 100 demo families: the browser shows the family's municipality and income, checks them against the rules without sending them anywhere, generates the Groth16 proof and submits the claim through a throwaway relayer account. Five cheating attempts: replay, swapped recipient, tampered proof and a proof taken to a campaign with other rules are refused by the contract in simulation (with a link to the real FAILED transaction), and a family outside the rules (30 of the 100) cannot even produce a proof. The browser also recomputes the registry root and each campaign's root and criteria hash. The demo credentials are in [`web/public/demo/v3/`](web/public/demo/v3/), public on purpose; since the registry only grows, they also work in any campaign of this aid opened after them whose rules they meet, so this testnet aid is for demonstration only. The families of the other batches keep their secrets private.
> - **Built with Caatinga:** `ctg zk init --minimal`, `ctg zk build claim --embed-vk` (new keys for the v3 circuit), `ctg deploy` of a three-contract graph (`--force` keeps v2 and v1 in the artifact's `history`), `ctg smoke` (two reads ask the deployed verifier to check a real 5-signal proof: `true` as is, `false` with the recipient hash changed), `ctg estimate verify claim`, `ctg zk invoke`, `ctg read --expect`, `ctg invoke` (attacks, and a valid v3 claim submitted with `ctg invoke` alone, [`f427f3b4...`](https://stellar.expert/explorer/testnet/tx/f427f3b4ba27a00a03cf67d4f967bcc66ed6c8f3679c0dbb8855c56096043d26)), `ctg inspect`, `ctg status`, `ctg doctor`, and `ctg regression` and `ctg ci run` on every push to main and every pull request, with a throwaway friendbot identity.
> - **Check it without trusting us:** `npm ci && npm test` (circuit, scripts and the three contracts, with real v3 proofs checked by the real verifier WASM), then `npm run check:wasm`, no key needed: the WASM you compile is byte-for-byte what testnet runs, and the deployed `aid` calls exactly that verifier and token ([evidence](docs/evidencias/v3/check-wasm-v3.log)). With no upgrade in any contract, that check holds for good.
> - **Replay the demo:** after deploying your own graph (steps 3 and 4 of "Rodar do zero"), `npm run orgao:setup -- --site --demonstracao` enrolls the families and opens the four campaigns (`--demonstracao` because the site batch has public secrets, which makes that aid a demo only), and `npm run demo -- --pause 7` shows a claim and four cheating attempts; the agency and relayer keys of the graph linked above stay with the author.
> - **What is new compared with other ZK aid projects on Stellar** ([prior art](#o-que-já-existe-e-o-que-é-novo)): no single piece is new on its own. What is new is the combination in one Soroban contract, checkable down to the deployed code: eligibility by municipality and income proven without revealing either, against criteria the contract hashes itself; one registry, with each campaign's root frozen at opening; the family signs nothing and is paid to a wallet that does not exist yet, with the recipient bound in the proof; the nullifier scope joins the contract address and the campaign; public-aid rules enforced on-chain (root computed by the contract, no duplicates, a claim cap, per-campaign balance and deadline, leftover only after the deadline); the aid rejects `nullifier >= R` (Caatinga issue #339); and the chain from circuit to deployed WASM is checkable.
> - **Limits, stated:** single-party dev ceremony (again for the v3 keys); against the agency, the anonymity set is the campaign's eligible families, since it records every family's attributes and chooses the criteria; the registry only grows, so a stale leaf stays valid in later campaigns; the agency answers for the truth of the attributes and of the claim cap, which neither the proof nor the contract can check; it also decides who is enrolled, sets the deadline and receives the leftover after it. See the [threat model](docs/THREAT_MODEL.md), which opens with an English summary.
> - **History:** version 2 (Dec 7) moved trust from the agency into the contract (root computed on-chain, per-campaign balance and deadline, no upgradable verifier) and ran the public site until version 3; version 1 (Dec 5) is tagged `v1-testnet`. Both stay deployed and documented in [`docs/DEMO_TXS.md`](docs/DEMO_TXS.md).
> - **Notes:** docs and video narration are in Portuguese; the [friction log](docs/FRICTION_LOG.md) opens with a summary for Caatinga maintainers in English; from it we sent a fix with tests ([PR #383](https://github.com/Dione-b/caatinga/pull/383), `ctg smoke` without `--source`), reported [#384](https://github.com/Dione-b/caatinga/issues/384) and added our TTL numbers to [#359](https://github.com/Dione-b/caatinga/issues/359#issuecomment-7441953389). In [`docs/doctor-last.txt`](docs/doctor-last.txt) the three ✗ are frontend bindings, expected in a project without a frontend; [`docs/doctor-first.txt`](docs/doctor-first.txt) ends in "blocked" because it ran before the project existed.

**Vídeo da demo (2:55, gravado na v2):** https://youtu.be/VRml7zuX2MY

### Onde conferir cada requisito da trilha

| Requisito | Onde |
|---|---|
| Circuito, verificador e scripts de prova | `circuits/claim/`, `contracts/verifier/`, `scripts/` (a prova sai de `scripts/lib/proof.ts`) |
| `ctg zk init` e `ctg zk build` | Commit `7736cd7` (projeto criado pelo `ctg zk init --minimal`); `contracts/verifier/src/vk.rs`, gerado pelo `ctg zk build claim --embed-vk` (na v3, numa cerimônia nova: [`docs/evidencias/v3/cerimonia-claim-v3.log`](docs/evidencias/v3/cerimonia-claim-v3.log)); [`docs/evidencias/v3/ctg-status-testnet.log`](docs/evidencias/v3/ctg-status-testnet.log) |
| Circuito original | `circuits/claim/main.circom`, `merkle_proof.circom`, `criteria.circom` (o Poseidon é de terceiros, e o `bits.circom` reproduz o `Num2Bits` do circomlib, com o mesmo nome de template e de sinais; ver [`THIRD_PARTY.md`](THIRD_PARTY.md)) |
| Verificador implantado na testnet pelo Caatinga | `caatinga.artifacts.json`; [`docs/evidencias/v3/deploy-v3.log`](docs/evidencias/v3/deploy-v3.log); [`docs/evidencias/v3/check-wasm-v3.log`](docs/evidencias/v3/check-wasm-v3.log) (o código na rede é o deste repositório) |
| Prova válida aceita e prova inválida recusada on-chain | Saque válido [`a554e678...`](https://stellar.expert/explorer/testnet/tx/a554e678032d9c00e9a23351ad8132f604ddf2305efcec947f4379ddac3c5cab); prova válida de outra campanha recusada numa transação FAILED [`52458d35...`](https://stellar.expert/explorer/testnet/tx/52458d357f2f69f116531b350fb2ffb1fcc5dcd8ef093b2a146f17b60996ebd3) e prova forjada recusada numa FAILED [`c12643e3...`](https://stellar.expert/explorer/testnet/tx/c12643e37d6babcd9789c0d13d9004b9cf9869e381902c5de0b43c97973c8345); família fora dos critérios não gera prova ([`ataque-municipio-fora-da-lista.log`](docs/evidencias/v3/ataque-municipio-fora-da-lista.log), [`ataque-renda-acima-do-limite.log`](docs/evidencias/v3/ataque-renda-acima-do-limite.log)); todos os links em [`docs/DEMO_TXS.md`](docs/DEMO_TXS.md) |
| Teste automatizado de rejeição | `contracts/aid/src/test.rs` (provas reais da v3 contra o WASM real do verifier), `tests/circuit/`, CI no GitHub Actions; a cada push na `main` e em cada pull request, o `ctg smoke` do CI pede ao verifier implantado na testnet que verifique uma prova real de 5 sinais (`true`) e a mesma prova com o destinatário trocado (`false`) |
| Instruções reproduzíveis | Seção "Rodar do zero", abaixo. A v3 foi rodada na VM contra a testnet, passo a passo, com as saídas em [`docs/evidencias/v3/`](docs/evidencias/v3/); não houve clone limpo da v3. O clone limpo da v2 (commit `177d503`, num HOME vazio: testes, grafo novo, campanha, doação, saques, ataques, prazo e devolução da sobra) está em [`docs/evidencias/v2/clone-limpo.log`](docs/evidencias/v2/clone-limpo.log), e o da v1 em [`docs/evidencias/clone-limpo.log`](docs/evidencias/clone-limpo.log) |
| Modelo de ameaças, friction log, métricas | [`docs/THREAT_MODEL.md`](docs/THREAT_MODEL.md), [`docs/FRICTION_LOG.md`](docs/FRICTION_LOG.md), [`docs/METRICS.md`](docs/METRICS.md) |
| `caatinga.config.ts`, `caatinga.artifacts.json` | Raiz do repositório (o artefato guarda, no `history` de cada contrato, os endereços da v2 e da v1) |
| Saídas do `ctg doctor` | [`docs/doctor-first.txt`](docs/doctor-first.txt), [`docs/doctor-last.txt`](docs/doctor-last.txt) |
| Nenhuma chave no repositório | `.secrets/` fica fora do git; o CI cria uma identidade descartável na testnet a cada execução (friendbot) e não usa nenhuma chave do projeto |

## O problema

A Stellar já é usada para distribuir ajuda humanitária: o ACNUR pagou ajuda a deslocados na Ucrânia pela rede, e a Stellar Development Foundation oferece o Stellar Aid Assist e a [Stellar Disbursement Platform](https://developers.stellar.org/platforms/stellar-disbursement-platform), que guarda os dados pessoais fora da cadeia, mas paga cada beneficiário numa carteira, com o pagamento registrado na rede. O argumento é a rastreabilidade: todo pagamento fica público. Só que, numa blockchain pública, rastrear o dinheiro é rastrear a família. Qualquer pessoa vê quem recebeu, quanto, e tudo o que for feito depois com aquela carteira. Para uma família vulnerável, isso é convite para golpista e agiota.

No Brasil, o caso é concreto: o Garantia-Safra paga agricultores do semiárido que perdem boa parte da safra por seca ou excesso de chuva, e as enchentes do Rio Grande do Sul em 2024 exigiram pagamentos emergenciais em massa. Vários programas já publicam a lista de beneficiários; o problema da rede pública é outro: ligar cada família à carteira que recebeu e a tudo o que ela gastar depois. O Mandacaru mostra como pagar numa rede pública sem criar essa ligação.

## Como funciona

Na v3 (atual), as famílias ficam num cadastro único, e cada campanha escolhe a quem atende pelos critérios dela; o desenho, com as fórmulas e as decisões, está em [`docs/design-v3.html`](docs/design-v3.html). A v2 e a v1, com uma lista por campanha, estão resumidas em "Demo na testnet" e documentadas no [`docs/DEMO_TXS.md`](docs/DEMO_TXS.md).

```mermaid
sequenceDiagram
    participant F as Família
    participant O as Órgão (orgao)
    participant D as Doador
    participant R as Relayer (relayer)
    participant A as Contrato aid
    participant V as Contrato verifier
    participant T as Token BRLt
    F->>O: 1. compromisso = P2(nullifierKey, secret)
    Note over O: confere município e renda (fora da cadeia)<br/>folha = P2(compromisso, P2(município, renda))
    O->>A: 2. enroll(folhas): o contrato põe cada uma na árvore do cadastro
    O->>A: 3. open_campaign(valor, prazo, teto, municípios, renda máxima):<br/>o contrato grava a raiz do cadastro e o hash dos critérios
    D->>A: 4. fund(campanha, valor), qualquer pessoa, inclusive o órgão
    Note over F: 5. lê as folhas e a campanha, gera carteira nova e a prova:<br/>"estou no cadastro da abertura, meu município está na lista,<br/>minha renda está no limite; pague esta carteira"
    F->>R: 6. pacote (campanha, destinatário, nullifier, prova)
    R->>A: 7. claim(...) sem assinatura da família
    A->>V: 8. verify_proof_embedded(prova, 5 sinais recalculados)
    A->>T: 9. transfer do valor da campanha para a carteira nova
    Note over A: depois do prazo, reclaim devolve a sobra ao órgão.<br/>Qualquer um lê stats e as folhas e recalcula raízes e critérios (verify-root)
```

1. **Cadastro.** A família gera dois segredos e entrega ao órgão só o compromisso (um hash). O órgão confere fora da cadeia o município e a renda mensal por pessoa da família e monta a folha `P2(compromisso, P2(código IBGE do município, renda em centavos))`. O órgão nunca vê os segredos, e a rede nunca vê município nem renda. O contrato `aid` põe as folhas numa árvore Merkle com Poseidon (o cadastro único, que só cresce) e recusa folha repetida.
2. **Abertura.** O órgão abre a campanha com o valor por família, o prazo, o teto de saques e os critérios: de 1 a 8 códigos IBGE de município e a renda máxima por pessoa. O contrato grava a raiz do cadastro naquele momento (quem for cadastrado depois não entra nesta campanha) e calcula o hash dos critérios. O órgão não informa raiz nem hash. Qualquer pessoa recalcula os dois a partir das folhas e dos critérios publicados (`npm run verify-root`).
3. **Doação.** Qualquer pessoa (o órgão, uma ONG, um doador) põe dinheiro na campanha com `fund`, assinando só a própria transferência. Cada campanha tem o próprio saldo. O contrato não limita a doação ao que falta pagar: o que passar disso não paga família nenhuma e volta ao órgão depois do prazo. Por isso o `npm run doar` doa só o que falta para o teto de saques, recusa campanha já coberta e confere de novo logo antes de doar (teto de melhor esforço; ver o modelo de ameaças, G5).
4. **Saque.** A família lê as folhas publicadas e a campanha, monta a árvore como estava na abertura, cria uma carteira nova e gera uma prova que diz: "conheço os segredos de uma folha do cadastro da abertura, o município dela está na lista desta campanha e a renda está no limite; este é o meu nullifier desta campanha, e o dinheiro vai para esta carteira". A prova não diz qual folha, nem o município, nem a renda. Família de fora da lista ou acima do limite não consegue gerar a prova.
5. **Envio.** Um intermediário (relayer) envia a transação e paga a taxa, para a conta da família não aparecer. Ele não consegue trocar o destinatário: o endereço está amarrado na prova.
6. **Pagamento.** O contrato confere o prazo, o teto e o saldo da campanha, recalcula os cinco sinais públicos (o nullifier enviado, a raiz e o hash dos critérios que ele gravou, o escopo da campanha e o hash do destinatário), confere a prova no verifier, marca o nullifier como gasto e paga a carteira nova, que nunca existiu antes na rede.
7. **Prazo.** Depois do prazo, os saques e as doações param, e o órgão recebe a sobra uma vez (`reclaim`). Antes do prazo, ninguém tira dinheiro da campanha a não ser pelos saques, nem o órgão, nem fechando a campanha.
8. **Auditoria.** `stats` mostra o total do cadastro na abertura, o teto, saques, total pago, saldo, prazo, municípios, renda máxima e os dois hashes; `leaves` publica o cadastro; `registry_stats` dá o total e a raiz atual; `is_spent` mostra se um nullifier já sacou. Pelos dados da rede, ninguém liga um saque a uma família; diante do órgão, que sabe os atributos de todas, o saque se esconde entre as famílias elegíveis da campanha (os limites estão no [modelo de ameaças](docs/THREAT_MODEL.md), seções 0, 4 e 5).

### O circuito `claim`

`circuits/claim/main.circom` (v3), 6.772 restrições (eram 4.299 na v2), árvore de profundidade 16 (até 65.536 folhas):

| Sinal | Tipo | O que é |
|---|---|---|
| `nullifierKey`, `secret` | privado | Os dois segredos da família |
| `municipio`, `renda` | privado | Os atributos da folha: código IBGE e renda mensal por pessoa, em centavos (menor que 2^32) |
| `pathSiblings[16]`, `leafIndex` | privado | Caminho Merkle até a raiz |
| `municipios[8]`, `rendaMax` | privado | Os critérios da campanha, a lista completada até 8 repetindo o último |
| `nullifierHash` | público (saída) | `P2(nullifierKey, scope)`: único por família e campanha, não depende dos atributos |
| `root` | público | Raiz do cadastro na abertura da campanha; o contrato usa a que ele mesmo gravou |
| `scope` | público | `sha256(XDR(endereço do aid) ‖ campaign_id em u32 big-endian)` truncado a 248 bits; separa campanhas |
| `recipientHash` | público | `sha256(XDR do destinatário)` truncado a 248 bits; amarra o destinatário |
| `criteriaHash` | público | `P2(raiz da árvore de 8 folhas sobre os municípios, rendaMax)`; o contrato usa o que ele mesmo calculou na abertura |

O circuito confere que a folha `P2(P2(nullifierKey, secret), P2(municipio, renda))` está na árvore, que `municipio` é um dos 8 da lista (`AssertInList`), que `renda` e `rendaMax` cabem em 32 bits e que `renda <= rendaMax` (`AssertLessEqThan`), e que `criteriaHash` é o hash da lista e da renda máxima. `P2` é o Poseidon255 sobre o campo do BLS12-381, copiado sem alteração de `ymcrcat/soroban-privacy-pools` (MIT, ver [`THIRD_PARTY.md`](THIRD_PARTY.md)) e conferido contra 6 vetores da implementação oficial `soroban-poseidon`. A árvore Merkle e os critérios do circuito são nossos; a decomposição em bits (`bits.circom`) reproduz o `Num2Bits` do circomlib, com a mesma construção, o mesmo nome de template e os mesmos nomes de sinais (`in`, `out`); só as variáveis locais e os comentários são nossos (ver [`THIRD_PARTY.md`](THIRD_PARTY.md)). O contrato monta a mesma árvore on-chain e calcula o mesmo hash dos critérios, com o crate `soroban-poseidon` 27.0.0 da Stellar (Apache-2.0) e uma árvore incremental nossa (`contracts/aid/src/tree.rs`), conferida contra a dos scripts em 14 tamanhos de lista, de 1 a 300 folhas, e contra a definição da árvore até a árvore cheia; o hash dos critérios é conferido nó a nó contra o do circuito. As chaves vêm de uma nova cerimônia de desenvolvimento de uma parte ([`docs/evidencias/v3/cerimonia-claim-v3.log`](docs/evidencias/v3/cerimonia-claim-v3.log)); as da v2 ficaram em `.artifacts/zk/claim-v2/`.

### Os contratos (grafo do Caatinga)

| Contrato | O que faz |
|---|---|
| `token` | BRLt, token SEP-41 de teste ("Real de Teste", 7 casas). Credita qualquer endereço sem trustline e sem a conta existir, por isso a carteira nova recebe sem ter sido criada. Sem `upgrade` e sem `set_admin`. |
| `verifier` | O verificador Groth16 do template do Caatinga (MIT), com a chave de verificação do `claim` v3 embutida (`ctg zk build claim --embed-vk`). Desde a v2, sem o `admin` e o `upgrade` que o template traz: ninguém troca o verificador depois do deploy. |
| `aid` | Cadastro único (árvore Poseidon on-chain, em páginas de 256 folhas), campanhas com critérios, teto, saldo e prazo, doações, nullifiers e pagamento. Recebe os endereços do `verifier` e do `token` no construtor, pelos `deployArgs` do `caatinga.config.ts`, e não tem como trocá-los nem `upgrade`. |

O `open_campaign` recusa: campanha que já existe (#3), valor menor ou igual a zero (#9), prazo que não está no futuro (#14), lista de municípios vazia, com mais de 8 ou com código fora de 1.000.000 a 9.999.999 (`InvalidMunicipios`, #19), cadastro vazio (#13) e teto zero ou maior que o cadastro (`InvalidMaxClaims`, #20). O `claim` confere, nesta ordem: campanha aberta; dentro do prazo; teto de saques não atingido; saldo da campanha cobre o valor; `nullifier < R` (defesa contra a issue #339 do Caatinga); nullifier ainda não gasto; prova válida com os cinco sinais recalculados pelo próprio contrato. Só então grava o nullifier, atualiza os totais e transfere. Erros: `CampaignNotFound` (1), `CampaignClosed` (2), `CampaignExists` (3), `EnrollmentFrozen` (4, da v2, sem uso na v3: o cadastro nunca congela, quem congela é a raiz de cada campanha), `NonCanonicalNullifier` (5), `NonCanonicalRoot` (6, da v1), `AlreadyClaimed` (7), `InvalidProof` (8), `InvalidAmount` (9), `NonCanonicalCommitment` (10, também para folha fora do campo), `EnrollmentFull` (11), `DuplicateCommitment` (12, folha repetida), `NothingEnrolled` (13), `InvalidDeadline` (14), `ClaimWindowOver` (15), `AllClaimed` (16), `InsufficientFunds` (17), `ClaimWindowOpen` (18), `InvalidMunicipios` (19), `InvalidMaxClaims` (20), `EmptyEnrollment` (21).

## Demo na testnet

As transações têm link para o stellar.expert em [`docs/DEMO_TXS.md`](docs/DEMO_TXS.md); os ataques recusados na simulação não viram transação, e a saída deles está em [`docs/evidencias/v3/`](docs/evidencias/v3/):

- Grafo da v3 implantado em 10/12 por `npx ctg deploy --network testnet --source orgao3 --force --no-sync-env`, com identidades novas (`orgao3`, `relayer3` e `doador3`): token `CBGFYIYQ...W4GP`, verifier `CARTMNTQ...RA5A`, aid `CANNMRP6...Y7UP`. O `check:wasm`, o `ctg smoke` (prova real de 5 sinais) e o `ctg zk invoke` conferiram o grafo depois do deploy.
- Cadastro único com 142 famílias sintéticas, em três lotes: 32, depois 10, depois as 100 do site. Os municípios têm os códigos IBGE reais, e os oito da campanha 2 estão na lista oficial do Semiárido do IBGE ([`docs/evidencias/v3/semiarido-ibge-2022.log`](docs/evidencias/v3/semiarido-ibge-2022.log)).
- Quatro campanhas sobre o mesmo cadastro: **1, Enchente RS** (Canoas, Eldorado do Sul, São Leopoldo e Porto Alegre; renda até R$ 800 por pessoa; 500 BRLt); **2, Seca no sertão** (Crateús, Quixadá e Tauá, no Ceará; Patos e Sousa, na Paraíba; Arcoverde, Salgueiro e Serra Talhada, em Pernambuco; até R$ 600; 300 BRLt); **3, Reconstrução RS**, aberta depois do lote 2 (os 4 da campanha 1 e Novo Hamburgo, Lajeado, Encantado e Cruzeiro do Sul; até R$ 1.000; 250 BRLt); e **4, a do site** (6 municípios; até R$ 500; 10 BRLt). O teto de saques de cada uma é o número de famílias elegíveis da raiz (8, 9, 17 e 80), e as doações do órgão e de um doador cobrem o teto.
- Sete saques, cada um para uma carteira criada na hora: a família 1 sacou na campanha 1 ([`a554e678...`](https://stellar.expert/explorer/testnet/tx/a554e678032d9c00e9a23351ad8132f604ddf2305efcec947f4379ddac3c5cab)) e na 3 ([`1c443c6a...`](https://stellar.expert/explorer/testnet/tx/1c443c6ab406b3604f2a957ebfa3c09afe0fdec78c38427f2792d4a8af6f87dc)), com nullifiers que não se ligam; a família 37, cadastrada depois da abertura das campanhas 1 e 2, sacou só na 3 ([`4dc79636...`](https://stellar.expert/explorer/testnet/tx/4dc7963616768ede4ccfb31a41f14a33deee1953ee5a916a009553dad6095eae)); um saque da campanha 2 foi enviado só com `ctg invoke` ([`f427f3b4...`](https://stellar.expert/explorer/testnet/tx/f427f3b4ba27a00a03cf67d4f967bcc66ed6c8f3679c0dbb8855c56096043d26)).
- Quem não se encaixa não tem prova: a família de Novo Hamburgo (fora da lista da campanha 1) e a de Quixadá com R$ 610 (acima do limite da campanha 2) não conseguem gerar o witness, e mentir o município ou a renda quebra a conferência da raiz.
- Transações FAILED gravadas no ledger, enviadas sem simulação e recusadas na execução, com o nullifier continuando livre: a prova válida da família 2 para a campanha 1 enviada à campanha 3, em que ela também se encaixa ([`52458d35...`](https://stellar.expert/explorer/testnet/tx/52458d357f2f69f116531b350fb2ffb1fcc5dcd8ef093b2a146f17b60996ebd3), `InvalidProof`, #8), e uma prova forjada bem formada ([`c12643e3...`](https://stellar.expert/explorer/testnet/tx/c12643e37d6babcd9789c0d13d9004b9cf9869e381902c5de0b43c97973c8345), e outra na demo).
- Recusados na simulação (nada é enviado nem cobrado): família cadastrada depois da abertura, com uma prova gerada à força sobre a raiz atual (#8), saque repetido (#7), relayer trocando o destinatário (#8), prova adulterada (#8) e `nullifier + R` (#5), pelos scripts; replay, `nullifier + R` e troca de destinatário também pela CLI do Caatinga (`ctg invoke` entre dois `ctg read --expect`).
- `npm run verify-root`, sem chave, recalcula a raiz do cadastro e a de cada campanha e o hash dos critérios, e confere saques, teto e totais das quatro campanhas. Contratos, cadastro e campanhas renovados até cerca de junho de 2027 (`npm run orgao:extend`); sem isso, o verifier seria arquivado em 7 dias.
- **Versão 2 (histórico, 7/12).** O grafo da v2 (token `CCAWBZVF...L4XA`, verifier `CCO2HGKZ...M6FB`, aid `CCRAI5HH...DT6J`) continua na testnet e foi o que o site usou até a v3: uma lista por campanha, sem critérios, 64 famílias na campanha 1, saque [`4e5154c7...`](https://stellar.expert/explorer/testnet/tx/4e5154c70a8300c1b78b1bc60bc1d87138492e84575f1ad7561c4f9369e633c5), prova forjada FAILED [`cb090fa7...`](https://stellar.expert/explorer/testnet/tx/cb090fa73b5896e2d7a87b1b223d7cba57b1e41f60e4099d2c8fc8fe6ecfddbe), e o ensaio de prazo e devolução da sobra numa campanha de 8 minutos ([`docs/evidencias/v2/prazo-e-devolucao-testnet.log`](docs/evidencias/v2/prazo-e-devolucao-testnet.log)). Transações na seção "Versão 2" do `DEMO_TXS.md`; saídas em [`docs/evidencias/v2/`](docs/evidencias/v2/).
- **Versão 1 (histórico, 5/12).** O grafo de 5/12 (token `CAN5WIAW...GLLC`, verifier `CBGZS5JA...FHPX`, aid `CCJXDVSJ...I4PL`) continua na testnet, com as transações dele na seção "Versão 1" do `DEMO_TXS.md`. O código está na tag `v1-testnet`. Na v1, o órgão informava a raiz, havia um saldo único para todas as campanhas e o verifier tinha `upgrade`.

## Site de demonstração

<https://otavioturatti.github.io/mandacaru/>, em português e inglês, roda a v3 sobre a campanha 4, só com a RPC pública da testnet e o friendbot (nenhuma chave do projeto, nenhum servidor nosso):

1. **O cadastro único.** No topo, cada uma das 142 folhas publicadas no contrato (`leaves`) é uma flor de mandacaru desenhada a partir do hash dela (o hash define o número de pétalas, o giro e o tamanho). Abaixo do título, as regras da campanha 4, lidas do `stats` e escritas em linguagem simples: os seis municípios com a UF, a renda máxima por pessoa, o valor e o prazo. As famílias que já sacaram não são marcadas, porque não há como saber quais são; a linha de números traz os saques reais.
2. **Sacar como uma das famílias.** O visitante escolhe (ou sorteia) uma das 100 credenciais de demonstração e vê o município e a renda dela. O painel "Só no seu navegador" mostra os segredos, o que o órgão cadastrou e a conferência "o seu município está na lista e a sua renda está abaixo do limite", calculada ali com as regras do contrato; uma credencial que não se encaixa para ali, com o motivo. Com uma das 70 que se encaixam, o navegador monta o caminho de 16 níveis até a raiz da abertura (que acende enquanto a prova é calculada), gera a prova Groth16 (de 2 a 8 s), cria uma carteira nova e uma conta descartável que faz o papel do relayer (friendbot), simula e envia o `claim` e mostra a transação e o saldo de 10 BRLt. O painel "O que a rede vê" mostra a raiz, o `criteriaHash` (a rede confere as regras da campanha, não os dados da família), o nullifier, o destinatário e a prova. Quando a prova sai, a flor da credencial volta para o meio das outras.
3. **Tente enganar o contrato.** Quatro fraudes vão ao contrato na simulação, com o estado conferido antes e depois: repetir um saque (`AlreadyClaimed`, #7), trocar o destinatário de uma prova válida (`InvalidProof`, #8), adulterar a prova (#8) e levar a prova a uma campanha com outras regras (a 1, #8, com o link da transação FAILED real [`52458d35...`](https://stellar.expert/explorer/testnet/tx/52458d357f2f69f116531b350fb2ffb1fcc5dcd8ef093b2a146f17b60996ebd3)). Na quinta, uma das 30 famílias de fora da regra pede a prova com os dados verdadeiros dela: o circuito para em `AssertInList` (município) ou `AssertLessEqThan` (renda), e não há o que enviar.
4. **Confira você mesmo.** O navegador baixa as folhas publicadas, recalcula a raiz do cadastro e compara com a do `registry_stats()`; para cada campanha, recalcula a raiz das folhas que existiam na abertura e o hash das regras, e compara com os gravados. A tabela traz também as regras, o teto, os saques, o saldo e o prazo de cada campanha, e a seção lista os contratos, as transações do cadastro e das campanhas e os arquivos do circuito, com o sha256 conferido.

**As credenciais de demonstração são públicas, de propósito, e por causa delas este aid da testnet é só de demonstração.** As 100 famílias do lote do site (segredos, município, renda, folha e se cada uma se encaixa nos critérios da campanha 4: 70 sim, 30 não) e o pacote de um saque já feito, sem segredo, estão em [`web/public/demo/v3/`](web/public/demo/v3/), gravados por `npm run site:credentials:v3`, que confere tudo contra o contrato e recusa publicar se alguma família do site estiver na raiz das campanhas 1 a 3. Como o cadastro só cresce, essas credenciais valem em qualquer campanha deste aid aberta depois delas cujas regras cumpram, não só na 4. As famílias dos lotes 1 e 2 têm os segredos fora do repositório.

O site (`web/`, Vite e TypeScript) usa os mesmos módulos que os scripts: a parte pura de `scripts/lib/` (codificação, Poseidon pelo circuito `hash2`, árvore, folha e critérios, entradas e bytes da prova, chamadas ao contrato) fica em `scripts/lib/shared/`, e os testes de `tests/site/` conferem que a mesma família dá a mesma folha, raiz, hash dos critérios, nullifier e bytes de prova nos dois. O site usa as chaves da v3 em `.artifacts/zk/claim/`, as do verifier implantado; o navegador confere o sha256 de cada arquivo antes de usar.

```bash
npm run site:dev                    # servidor local em http://localhost:5173/mandacaru/
npm run site:build                  # gera web/dist (precisa do npm run circuit:hash2 antes)
npm run site:e2e                    # saque real na testnet com os módulos do site, e as cinco fraudes
```

Os saques e as fraudes do site na v3 estão em [`docs/DEMO_TXS.md`](docs/DEMO_TXS.md#campanha-4-e-o-site) e em [`docs/evidencias/v3/site/`](docs/evidencias/v3/site/); os da v2, em [`docs/evidencias/v2/site/`](docs/evidencias/v2/site/). O `.github/workflows/pages.yml` publica o site no GitHub Pages a cada push na `main` que mexa nele.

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
npx ctg deploy --network testnet --source orgao --force --no-sync-env   # grafo token + verifier + aid
npx ctg smoke --network testnet --source relayer
```

Os scripts usam as identidades `orgao`, `relayer` e `doador`; para usar outras, defina `MANDACARU_ORGAO`, `MANDACARU_RELAYER` e `MANDACARU_DOADOR` (o grafo da v3 linkado acima usou `orgao3`, `relayer3` e `doador3`).

### 4. Cadastro, campanhas, saques e ataques

```bash
npm run orgao:setup -- --site --demonstracao   # 142 famílias sintéticas em três lotes e as campanhas 1 a 4 com os critérios delas; o órgão doa o que paga o teto de cada uma (sem --site, só os lotes 1 e 2 e as campanhas 1 a 3; o --demonstracao confirma que este aid é só de demonstração, porque o lote do site tem os segredos publicados)
npm run verify-root -- --campaign 1    # recalcula a raiz do cadastro e a da campanha e o hash dos critérios, e confere saques, teto e totais
npm run doar -- --campaign 4 --amount 300   # um terceiro doa o que ainda falta (na testnet, o órgão emite os BRLt para ele antes); logo depois do setup, que já cobriu o teto, o script recusa e explica por quê
npm run familia:prove -- --family 1 --campaign 1    # carteira nova + prova; imprime o caminho do pacote
npm run relayer:submit -- .secrets/claims/campanha-1-<prefixo da família 1>.json
npm run familia:prove -- --family 1 --campaign 3    # a mesma família em outra campanha: outro nullifier
npm run familia:prove -- --family 37 --campaign 1   # cadastrada depois da abertura da campanha 1: o script recusa e diz por quê
npm run familia:prove -- --family 22 --campaign 2   # pacote de outra família, para o saque pela CLI
npm run relayer:submit:ctg -- .secrets/claims/campanha-2-<prefixo da família 22>.json   # o mesmo saque só com ctg invoke + ctg read --expect
npm run orgao:extend -- --campaigns 4  # renova o TTL dos contratos, do cadastro e das quatro campanhas (o verifier nasce com 7 dias)
npm run demo -- --pause 7              # um saque na campanha 1 e quatro fraudes, a última com a prova dele enviada à campanha 3

npm run attack:not-eligible -- --reason municipio --campaign 1   # família fora da lista: o witness falha, não há prova
npm run attack:not-eligible -- --reason renda --campaign 2       # renda acima do limite: o witness falha
npm run attack:late-family -- --campaign 1     # cadastrada depois da abertura: o script recusa; com a prova feita à força, InvalidProof (#8)
npm run attack:cross-campaign -- --from 1 --to 3   # prova válida da campanha 1 enviada à 3: simulação e transação FAILED (#8)
npm run attack:tampered        # prova adulterada: InvalidProof (#8)
npm run attack:swap-recipient  # relayer troca o destinatário: InvalidProof (#8)
npm run attack:replay          # saque repetido: AlreadyClaimed (#7)
npm run attack:alias           # nullifier + R: NonCanonicalNullifier (#5)
npm run attack:failed-tx       # prova forjada enviada sem simulação: transação FAILED no ledger
npm run attack:cli -- <pacote já sacado> <pacote ainda não sacado>   # replay, nullifier + R e troca de destinatário por ctg invoke + ctg read --expect
```

No `attack:cli`, o pacote já sacado é o do `relayer:submit`; o ainda não sacado é qualquer outro arquivo de `.secrets/claims/` de uma família que não sacou. O script confere os dois estados antes de atacar. Os ataques que precisam de uma família livre escolhem, sem `--family`, uma que se encaixa na campanha e ainda não sacou.

As campanhas da demo têm prazo de 60 dias (`--days` muda, no mínimo um dia). Depois do prazo, `npm run orgao:reclaim -- --campaign N` devolve a sobra ao órgão; antes dele, recusa com `ClaimWindowOpen` (#18). Na v3, prazo e devolução foram exercitados nos testes do contrato; o ensaio na testnet, com uma campanha de 8 minutos, é o da v2 ([`docs/evidencias/v2/prazo-e-devolucao-testnet.log`](docs/evidencias/v2/prazo-e-devolucao-testnet.log)).

Os segredos das famílias, os pacotes de saque e as carteiras novas ficam em `.secrets/` (fora do git, arquivos legíveis só pelo dono); o cadastro da demo, com os segredos, o município e a renda de cada família, fica em `.secrets/registry-v3.json`. Na demo, um único script gera os segredos de todas; no uso real, cada família gera os seus no próprio celular e entrega ao órgão só o compromisso (ver o modelo de ameaças, seção 5).

## Testes

`npm test` roda 201 testes do vitest (27 arquivos) e os testes dos três contratos: 71 do aid, 5 do verifier e 6 do token (saída de 10/12 em [`docs/evidencias/v3/testes-finais.log`](docs/evidencias/v3/testes-finais.log)).

| Onde | O que cobre |
|---|---|
| `tests/circuit/claim.test.ts` | Circuito v3: a família que se encaixa gera o nullifier esperado, e o compromisso, os atributos, a folha e o `criteriaHash` calculados nos scripts são os do circuito; renda igual ao limite passa; lista com menos de 8 municípios, completada repetindo o último, passa para o último da lista; família de município fora da lista ou com renda acima do limite não gera witness; `criteriaHash` que não é o da lista e da renda máxima falha, e não dá para pôr o próprio município na lista nem subir a renda máxima mantendo o hash da campanha; renda e `rendaMax` fora de [0, 2^32), inclusive uma renda "negativa", são recusadas; irmão errado, chave errada, raiz errada, município ou renda diferentes dos da folha, índice fora da árvore e índice de outra folha falham; ordem dos 5 sinais públicos lida do `.sym` |
| `tests/circuit/r1cs.test.ts` | O próprio sistema de restrições (`main.r1cs`): 5 sinais públicos e 6.772 restrições, que cabem no powers of tau de 2^14; o witness honesto satisfaz todas; há 112 restrições booleanas (16 bits do índice e 32 de renda, de `rendaMax` e da diferença), e um bit fora de {0, 1} em cada decomposição viola uma delas; o índice da folha + 2^16 com os mesmos bits viola alguma restrição; mudar só um dos cinco sinais públicos no witness honesto viola alguma restrição (condição necessária, não prova de unicidade); `recipientHash` e `criteriaHash` entram em restrições |
| `tests/circuit/keys.test.ts` | A zkey versionada deriva de `main.r1cs` e do powers of tau versionado (confirmado por `snarkjs zkey verify`), exporta a `verification_key.json` versionada, e o `vk.rs` do verifier tem os mesmos bytes |
| `tests/circuit/prove.test.ts` | A prova v3 (`proveRegistryClaim`) é aceita pelo verificador do snarkjs com os 5 sinais esperados e recusada com qualquer um deles trocado ou com o `criteriaHash` de outra campanha; o script recusa antes de provar família fora do cadastro, de outro município ou acima do limite; e, depois de uma prova real, não sobra nenhum witness (`.wtns`) nem arquivo com os segredos da família (em decimal, hexadecimal ou binário) em `.artifacts/zk/claim/`, com as subpastas, nem no diretório temporário usado pela prova |
| circomspect 0.9.0 (análise estática, rodado à mão, fora do CI) | No circuito v3, os mesmos dois avisos da v2, ambos esperados e explicados no modelo de ameaças (`recipientSq` e o `<--` do `Num2Bits`), e notas informativas sobre aritmética e comparação de campo; o `criteria.circom` novo não tem aviso, só notas ([`docs/evidencias/v3/circomspect-v3.log`](docs/evidencias/v3/circomspect-v3.log); o da v1 em [`docs/evidencias/circomspect.log`](docs/evidencias/circomspect.log)) |
| `tests/lib/*.test.ts` | Da v3: lista de municípios completada até 8 repetindo o último, só códigos IBGE de 7 dígitos; `criteriaHash` como a árvore de 8 folhas com a renda máxima por cima, dependente da ordem; folha com os atributos, calculada pelo órgão só com o compromisso que a família entrega; entradas da prova v3 com os nomes e a ordem dos sinais; o script da família (lê só as folhas e o `stats`, nunca o `is_spent` do próprio nullifier; prova com a árvore da abertura e os municípios na ordem gravada; recusa família cadastrada depois da abertura e hash de critérios divergente); a abertura conferida por simulação antes do envio (raiz, total, critérios, teto, municípios e renda); a doação que falta calculada pelo teto de saques; a auditoria da v3 (raiz, critérios, teto e repetição); os dados da demo (códigos distintos, elegíveis em cada campanha, família que não se encaixa em nenhuma, família do lote 2 só na campanha 3); e as chaves cujo TTL o órgão renova (árvore, páginas do cadastro, campanhas, código, instâncias e saldo). Das versões anteriores, e ainda usados pelos scripts e pelo site: Poseidon do circuito contra 6 vetores oficiais; codificação de escopo e destinatário contra `encoding.json`; árvore e os vetores de raiz do Rust; pacote de saque sem segredos; pasta temporária dos segredos da prova (inclusive um Ctrl+C ou SIGTERM de verdade num processo filho); flags da linha de comando; horário do ledger lido da RPC; conferência do WASM e das ligações do aid |
| `contracts/aid/src/tree_test.rs` (5 testes) | Os valores de subárvore vazia são os hashes Poseidon esperados; a raiz incremental do contrato é igual à dos scripts em 14 tamanhos, de 1 a 300 folhas; árvore vazia; cerca de um hash por folha inserida; e, numa árvore em que todo nó tem filhos diferentes, a raiz do contrato é a da definição da árvore em 17 tamanhos, de 0 até a árvore cheia, passando pelas viradas de nível |
| `contracts/aid/src/test.rs` (66 testes) | Provas reais do circuito v3, feitas pelo snarkjs, verificadas pelo WASM real do verifier (as provas são geradas de novo a cada `npm run fixtures:aid`, com segredos aleatórios, e os testes usam só os nomes das constantes de `test_fixtures.rs`): o contrato reproduz os 5 sinais públicos de cada prova; saque válido paga e marca o nullifier, sem assinatura de ninguém; a mesma família saca uma vez em cada campanha; família cadastrada depois da abertura só saca na campanha aberta depois, e as cadastradas depois não mudam a raiz de uma campanha aberta; a prova de uma campanha falha na outra, e com outros critérios também; o `criteriaHash` do contrato é o do Poseidon nó a nó e o do circuito; a abertura recusa cadastro vazio, valor zero ou negativo, prazo que não está no futuro, lista vazia ou com mais de 8 municípios ou com código fora de 1.000.000 a 9.999.999 (#19), teto zero ou maior que o cadastro (#20), e grava cadastro, critérios e hash; o cadastro recusa folha fora do campo, repetida e lista vazia (#21), para na capacidade da árvore, publica em páginas, e o cadastro de 32 e a abertura mais cara cabem no limite de instruções da rede; saque recusado com o teto atingido (#16). E, como na v2: prova forjada, bytes corrompidos, destinatário trocado, replay, `nullifier + R` (um teste mostra que o verifier real aceita a prova com `n + R`, por isso a checagem fica no aid), outro nullifier com a mesma prova, outra implantação do aid, campanha fechada ou inexistente, saldos separados, saldo insuficiente sem gastar o nullifier, prazo do saque e da doação, devolução só depois do prazo e só da sobra, doação em nome do próprio aid recusada pelo host, transferência que falha desfazendo o saque, só a admin administra (a assinatura exigida é exatamente a dela), nullifier gasto persistente com prazo de 120 dias, que continua bloqueando o saque depois de arquivado, e os eventos |
| `tests/site/*.test.ts` | O site (v3, com as chaves de `.artifacts/zk/claim/`) contra os scripts: Poseidon do navegador (circuito `hash2` pelo `circom_runtime`) contra os vetores oficiais e o dos scripts; folha, árvore só com as folhas da abertura, caminhos, raiz, hash dos critérios (com os municípios na ordem do `stats`), nullifier e entradas da prova iguais aos dos scripts para a mesma família; recusa de folha fora do cadastro ou de depois da abertura, raiz errada e critérios que não batem; a conferência do navegador dá o mesmo resultado do `fitsCriteria`; uma prova real feita pelo módulo do site verifica com a chave de verificação da v3, com os bytes do `proofBytes` dos scripts, e falha com o destinatário ou o hash dos critérios trocados; o witness de uma família de fora da regra falha em `AssertInList` (linha 20) ou `AssertLessEqThan` (linha 34), e o site diz qual; pacote e argumentos do `claim` iguais aos dos scripts; as credenciais publicadas são 100 (70 que se encaixam), cada folha confere e os critérios dão o hash gravado; com a rede simulada, o envio é um só `claim` no aid, assinado pela conta descartável, e cada fraude muda só o que diz mudar; os textos em português e inglês têm as mesmas chaves e nenhum travessão |
| `tests/smoke-config.test.ts` | A prova que o `ctg smoke` manda ao verifier implantado é a mesma de `test_fixtures.rs`, com os 5 sinais na ordem do circuito v3, e a variante com o hash do destinatário + 1 espera `false` |
| `contracts/verifier` (5 testes), `contracts/token` (6 testes) | Verifier: o teste do scaffold verifica uma prova de exemplo; o WASM compilado (o mesmo da testnet) exporta só `verify_proof` e `verify_proof_embedded`, e `upgrade`, `admin` e `set_admin` falham por função inexistente; a VK embutida aceita uma prova real da v3 com os 5 sinais e a recusa com qualquer sinal trocado ou com só 4 sinais. Token: nome e símbolo, emissão só pela admin, transferência para um endereço que nunca existiu, assinatura de quem transfere, saldo insuficiente e valores negativos |
| GitHub Actions (`.github/workflows/ci.yml`) | Recompila o circuito e confere byte a byte `main.r1cs`, `main.wasm` e `main.sym`; vitest (com a ligação r1cs, ptau, zkey, VK e `vk.rs`), typecheck, build do site e shellcheck; `cargo test`; `ctg build` e confere os três WASM contra o registrado e contra o código que a testnet executa, e que o aid chama o verifier e o token conferidos; testes do aid contra esses mesmos WASM. Actions fixadas por SHA; nenhuma chave do projeto: o CI cria uma identidade descartável pelo friendbot e roda `ctg regression` e `ctg ci run` contra os contratos implantados. Roda a cada push na `main` e em cada pull request; um push só na branch `v3` não dispara o CI. |

## Uso do Caatinga

O projeto nasceu de `ctg zk init --minimal` (commit `7736cd7`), e cada etapa passa pelo Caatinga:

| Etapa | Comando ou API do Caatinga | Onde ver |
|---|---|---|
| Do circuito ao verificador | `ctg zk build claim --embed-vk` compila o circuito, gera as chaves e embute a VK no verifier; `ctg estimate verify claim` estimou o custo da verificação (54,74M instruções com 4 sinais; 58,3M com os 5 da v3), depois conferido contra o `claim` real na testnet | `contracts/verifier/src/vk.rs`; [`docs/evidencias/v3/cerimonia-claim-v3.log`](docs/evidencias/v3/cerimonia-claim-v3.log); [`docs/METRICS.md`](docs/METRICS.md) |
| Prova da família | API `proveCircuit` e `serializeProof` do `@caatinga/zk`, com o input numa pasta temporária fora do repositório | `scripts/lib/proof.ts` |
| Verificação direta | `ctg zk invoke claim --embed-vk` (simulação) contra o verifier da v3: prova aceita, e recusada com o `criteriaHash` + 1 no `public.json` | [`docs/evidencias/v3/zk-invoke-testnet.log`](docs/evidencias/v3/zk-invoke-testnet.log) |
| Deploy do grafo | `ctg build` e `ctg deploy`, com `dependsOn`, `deployArgs` (`${contracts.verifier.contractId}`, `${source.address}`) e `postDeployRead`; na v2 e na v3, `ctg deploy --force` criou contratos novos, e o `caatinga.artifacts.json` guarda os anteriores no `history` | `caatinga.config.ts`; `caatinga.artifacts.json`; [`docs/evidencias/v3/deploy-v3.log`](docs/evidencias/v3/deploy-v3.log) |
| Conferência depois do deploy | `ctg smoke` com 5 leituras: token e aid respondem, e o verifier implantado verifica uma prova real de 5 sinais (`true`) e recusa a mesma prova com o hash do destinatário trocado (`false`); `ctg inspect`, `ctg status`, `ctg doctor` | [`docs/evidencias/v3/smoke-v3.log`](docs/evidencias/v3/smoke-v3.log), [`docs/evidencias/v3/inspect-testnet.log`](docs/evidencias/v3/inspect-testnet.log), [`docs/evidencias/v3/ctg-status-testnet.log`](docs/evidencias/v3/ctg-status-testnet.log); `docs/doctor-*.txt` |
| Saque e ataques pela CLI | `ctg invoke aid.claim` entre `ctg read --expect`: um saque válido da v3 ([`f427f3b4...`](https://stellar.expert/explorer/testnet/tx/f427f3b4ba27a00a03cf67d4f967bcc66ed6c8f3679c0dbb8855c56096043d26)) e três ataques recusados | [`docs/evidencias/v3/saque-ctg-familia-22-campanha-2.log`](docs/evidencias/v3/saque-ctg-familia-22-campanha-2.log); [`docs/evidencias/v3/ataques-ctg-cli.log`](docs/evidencias/v3/ataques-ctg-cli.log) |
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

- **Elegibilidade provada sem revelar os dados da família.** Cada campanha tem critérios públicos (até 8 municípios e uma renda máxima por pessoa), e a prova mostra que a família se encaixa sem dizer qual família é, de que município é nem quanto ganha. O hash dos critérios é calculado pelo próprio contrato, na abertura, e é ele quem o põe como sinal público no saque. O cadastro é um só para todas as campanhas, e cada campanha congela a raiz dele na abertura: quem foi cadastrado depois só entra nas campanhas seguintes.
- **Saque sem assinatura nenhuma, para uma carteira escolhida na hora, que ainda não existe na rede.** O destinatário vai amarrado na prova e o contrato calcula o hash a partir do endereço da chamada, então o relayer (ou quem copiar a transação) não consegue desviar, e a família não precisa de conta nem de XLM. Isso vale para o BRLt, um token SEP-41; com uma stablecoin clássica pela SAC (USDC, BRZ), uma carteira G precisaria existir e ter trustline, e um endereço de contrato (C...) receberia sem isso.
- **As regras de um auxílio público no próprio contrato, não num pool:** o contrato monta o cadastro e calcula a raiz (Poseidon on-chain), recusa folha repetida, nunca paga mais saques que o teto da campanha, guarda um saldo por campanha que qualquer pessoa pode reforçar, e só devolve a sobra ao órgão depois do prazo. O escopo do nullifier junta o endereço do contrato e a campanha, então o mesmo segredo dá números diferentes em cada campanha e em cada implantação.
- **Nada muda depois do deploy:** nenhum dos três contratos tem `upgrade`, e o verifier não tem dono. O que o `check:wasm` mostra hoje vale para sempre.
- **Checagem `nullifier < R` no aid** (issue #339): os verificadores que o snarkjs gera para Solidity já recusam entradas fora do campo, mas o verificador do template do Caatinga não; por isso a checagem fica no aid, testada e demonstrada contra o contrato da testnet (em simulação).
- **Ligação conferível do circuito até o código na rede**: a zkey deriva do r1cs e do powers of tau versionados (confirmado por `snarkjs zkey verify`), a VK sai da zkey e é a embutida no verifier, o WASM implantado é reproduzível byte a byte, e o `check:wasm` confere contra a rede o código dos três contratos e que o aid chama esse verifier e esse token. Prova forjada recusada também como transação FAILED no ledger. Tudo construído com o Caatinga.
- **O caso de uso brasileiro**: auxílio de seca no semiárido, o bioma que dá nome ao hackathon.

## Por que conhecimento zero, e por que on-chain

Sem a prova, há duas saídas ruins. Pagar direto na carteira conhecida de cada família expõe a lista de beneficiários e tudo o que cada uma faz com o dinheiro. Pagar fora da cadeia volta a exigir confiar no órgão para dizer quem recebeu e quanto. A prova de conhecimento zero separa as duas coisas: a regra (só quem está no cadastro e se encaixa nos critérios da campanha, uma vez só, para a carteira que escolher) é verificada por todos, e a prova não revela qual família sacou, nem o município, nem a renda (os limites, como os metadados de rede, estão no modelo de ameaças, seção 5).

A blockchain é o que torna a regra pública: o contrato monta o cadastro, guarda o dinheiro de cada campanha e os nullifiers gastos, e qualquer doador ou auditor confere os totais sem pedir planilha ao órgão. O token SEP-41 de teste permite pagar uma carteira que nunca existiu (com uma stablecoin clássica pela SAC, a carteira precisaria existir e ter trustline), e o relayer permite que a família saque sem ter conta nem XLM.

## Limitações

Resumo; o detalhe está em [`docs/THREAT_MODEL.md`](docs/THREAT_MODEL.md), que abre com o que a v3 muda (seção 0):

- Cerimônia de desenvolvimento de uma parte só (`dev-single-party`), de novo para as chaves da v3 ([`docs/evidencias/v3/cerimonia-claim-v3.log`](docs/evidencias/v3/cerimonia-claim-v3.log)): quem a rodou poderia forjar provas para quaisquer critérios e sacar até o teto e o saldo de cada campanha. Produção exigiria cerimônia multipartes.
- Diante do órgão, o anonimato de um saque é o conjunto das famílias elegíveis da campanha, não o cadastro inteiro: é ele quem registra o município e a renda de cada família e quem escolhe os critérios, e critérios estreitos encolhem o conjunto. Para quem só vê a rede, os critérios públicos já dizem que quem sacou é de um daqueles municípios e está abaixo daquela renda (numa campanha de um município só, o saque revela o município), e o teto diz quantas famílias se encaixam.
- O cadastro só cresce: não há remoção nem correção de folha. Uma folha com renda ou endereço antigos continua valendo em toda campanha aberta depois.
- O órgão responde pela verdade dos atributos e do teto: a prova mostra que o município e a renda registrados se encaixam nos critérios, não que são verdadeiros, e o contrato não consegue conferir que o teto é o número de elegíveis (só que não passa do cadastro da abertura).
- O órgão decide quem entra no cadastro (e poderia cadastrar folhas dele), escolhe o prazo, pode encerrar uma campanha antes dele (as famílias que não sacaram ficam sem saque) e, depois do prazo, recebe a sobra no endereço que escolher, sem devolução proporcional aos doadores. É também admin do token de teste.
- IP e horário ficam com o relayer e com o nó RPC que a família consulta; para gastar, a carteira nova precisa virar uma conta (reserva em XLM), e quem a cria fica ligado a ela. Doações são públicas.
- Até 65.536 famílias no cadastro (a capacidade da árvore); na testnet, exercitado com 142, e os lotes de 32 usaram cerca de 10% do limite de instruções de uma transação. A renovação de TTL do `orgao:extend` cobre contratos, árvore, páginas do cadastro, campanhas e saldo, mas não as marcas de folha cadastrada nem os nullifiers gastos (120 dias; arquivados, não são apagados). Testnet apenas, sem auditoria.
- O aid da v3 na testnet é só de demonstração: as credenciais do lote do site são públicas e valeriam em qualquer campanha aberta depois nele, e na campanha 4 deixam as 10 famílias elegíveis com segredo privado escondidas só entre elas. Um uso real teria um aid próprio, sem credenciais publicadas; os scripts recusam abrir campanha com folhas públicas na raiz sem `--demonstracao`.
- Na demo, uma fraude enviada à rede com o nullifier de uma família que depois sacou ligou duas carteiras a ela (famílias sintéticas; seção 0 do modelo de ameaças). As fraudes agora usam famílias reservadas, que nunca sacam.

## Estrutura

```text
circuits/claim/      circuito do saque (Poseidon255 vendorizado, Merkle, critérios, bits)
circuits/hash2/      circuito auxiliar: o mesmo Poseidon usado pelos scripts
ceremony/            powers of tau (dev, uma parte) de onde saiu a chave do circuito
contracts/aid/       cadastro único, campanhas com critérios, saldo e prazo, nullifiers e pagamento
contracts/verifier/  verificador Groth16 do Caatinga com a VK embutida, sem admin e sem upgrade
contracts/token/     BRLt (SEP-41)
scripts/             órgão, família, doador, relayer, ataques e verificações
scripts/lib/shared/  a parte pura das bibliotecas, usada pelos scripts e pelo site
web/                 site de demonstração (Vite e TypeScript), publicado no GitHub Pages; credenciais da v3 em web/public/demo/v3/
.artifacts/zk/       chaves do circuito: claim/ (v3, também as do site) e claim-v2/ (as da v2)
tests/               testes de circuito e dos scripts, vetores compartilhados com o Rust
docs/                modelo de ameaças, métricas, friction log, transações e evidências (v3 em docs/evidencias/v3/, v2 em docs/evidencias/v2/)
caatinga.config.ts   grafo dos contratos
caatinga.artifacts.json  contratos implantados na testnet
```

## Licença

MIT ([`LICENSE`](LICENSE)). Código de terceiros e licenças em [`THIRD_PARTY.md`](THIRD_PARTY.md).

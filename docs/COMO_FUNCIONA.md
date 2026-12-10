# Como funciona o Mandacaru (v3)

A versão completa da seção [Como funciona](../README.md#como-funciona) do README, com o circuito e os contratos. Volta para o [README](../README.md).

**Auxílio emergencial pago pela blockchain sem expor quem recebeu.** O órgão mantém um cadastro único em que cada família é um hash que esconde os segredos dela, o município e a renda; cada campanha (uma enchente no Rio Grande do Sul, uma seca no sertão) escolhe os municípios atendidos e a renda máxima por pessoa. A família que se encaixa saca uma vez por campanha, para uma carteira nova, com uma prova de conhecimento zero que não revela qual família é, nem o município, nem a renda; um intermediário envia a transação e não consegue desviar o dinheiro; qualquer pessoa doa para a campanha e confere os totais; e o contrato, que ninguém pode trocar, guarda o dinheiro de cada campanha até o prazo. Feito com o [Caatinga](https://github.com/Dione-b/caatinga) na testnet da Stellar.

## Os oito passos

Na v3 (atual), as famílias ficam num cadastro único, e cada campanha escolhe a quem atende pelos critérios dela; o desenho, com as fórmulas e as decisões, está em [`docs/design-v3.html`](design-v3.html). A v2 e a v1, com uma lista por campanha, estão resumidas em [`docs/DEMO_E_SITE.md`](DEMO_E_SITE.md#demo-na-testnet) e documentadas no [`docs/DEMO_TXS.md`](DEMO_TXS.md).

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
8. **Auditoria.** `stats` mostra o total do cadastro na abertura, o teto, saques, total pago, saldo, prazo, municípios, renda máxima e os dois hashes; `leaves` publica o cadastro; `registry_stats` dá o total e a raiz atual; `is_spent` mostra se um nullifier já sacou. Pelos dados da rede, ninguém liga um saque a uma família; diante do órgão, que sabe os atributos de todas, o saque se esconde entre as famílias elegíveis da campanha (os limites estão no [modelo de ameaças](THREAT_MODEL.md), seções 0, 4 e 5).

## O circuito `claim`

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

O circuito confere que a folha `P2(P2(nullifierKey, secret), P2(municipio, renda))` está na árvore, que `municipio` é um dos 8 da lista (`AssertInList`), que `renda` e `rendaMax` cabem em 32 bits e que `renda <= rendaMax` (`AssertLessEqThan`), e que `criteriaHash` é o hash da lista e da renda máxima. `P2` é o Poseidon255 sobre o campo do BLS12-381, copiado sem alteração de `ymcrcat/soroban-privacy-pools` (MIT, ver [`THIRD_PARTY.md`](../THIRD_PARTY.md)) e conferido contra 6 vetores da implementação oficial `soroban-poseidon`. A árvore Merkle e os critérios do circuito são nossos; a decomposição em bits (`bits.circom`) reproduz o `Num2Bits` do circomlib, com a mesma construção, o mesmo nome de template e os mesmos nomes de sinais (`in`, `out`); só as variáveis locais e os comentários são nossos (ver [`THIRD_PARTY.md`](../THIRD_PARTY.md)). O contrato monta a mesma árvore on-chain e calcula o mesmo hash dos critérios, com o crate `soroban-poseidon` 27.0.0 da Stellar (Apache-2.0) e uma árvore incremental nossa (`contracts/aid/src/tree.rs`), conferida contra a dos scripts em 14 tamanhos de lista, de 1 a 300 folhas, e contra a definição da árvore até a árvore cheia; o hash dos critérios é conferido nó a nó contra o do circuito. As chaves vêm da cerimônia MPC de 10/12, com três contribuições e um beacon em cada fase ([`docs/evidencias/v3/cerimonia-mpc.log`](evidencias/v3/cerimonia-mpc.log); modelo de confiança na seção 4 do [modelo de ameaças](THREAT_MODEL.md#cerimônia-mpc-das-chaves)); as da v2 ficaram em `.artifacts/zk/claim-v2/`.

## Os contratos (grafo do Caatinga)

| Contrato | O que faz |
|---|---|
| `token` | BRLt, token SEP-41 de teste ("Real de Teste", 7 casas). Credita qualquer endereço sem trustline e sem a conta existir, por isso a carteira nova recebe sem ter sido criada. Sem `upgrade` e sem `set_admin`. |
| `verifier` | O verificador Groth16 do template do Caatinga (MIT), com a chave de verificação do `claim` v3, da cerimônia MPC ([`evidencias/v3/cerimonia-mpc.log`](evidencias/v3/cerimonia-mpc.log)), embutida pelo `ctg zk build claim --embed-vk`. Desde a v2, sem o `admin` e o `upgrade` que o template traz: ninguém troca o verificador depois do deploy. |
| `aid` | Cadastro único (árvore Poseidon on-chain, em páginas de 256 folhas), campanhas com critérios, teto, saldo e prazo, doações, nullifiers e pagamento. Recebe os endereços do `verifier` e do `token` no construtor, pelos `deployArgs` do `caatinga.config.ts`, e não tem como trocá-los nem `upgrade`. |

O `open_campaign` recusa: campanha que já existe (#3), valor menor ou igual a zero (#9), prazo que não está no futuro (#14), lista de municípios vazia, com mais de 8 ou com código fora de 1.000.000 a 9.999.999 (`InvalidMunicipios`, #19), cadastro vazio (#13) e teto zero ou maior que o cadastro (`InvalidMaxClaims`, #20). O `claim` confere, nesta ordem: campanha aberta; dentro do prazo; teto de saques não atingido; saldo da campanha cobre o valor; `nullifier < R` (defesa contra a issue #339 do Caatinga); nullifier ainda não gasto; prova válida com os cinco sinais recalculados pelo próprio contrato. Só então grava o nullifier, atualiza os totais e transfere. Erros: `CampaignNotFound` (1), `CampaignClosed` (2), `CampaignExists` (3), `EnrollmentFrozen` (4, da v2, sem uso na v3: o cadastro nunca congela, quem congela é a raiz de cada campanha), `NonCanonicalNullifier` (5), `NonCanonicalRoot` (6, da v1), `AlreadyClaimed` (7), `InvalidProof` (8), `InvalidAmount` (9), `NonCanonicalCommitment` (10, também para folha fora do campo), `EnrollmentFull` (11), `DuplicateCommitment` (12, folha repetida), `NothingEnrolled` (13), `InvalidDeadline` (14), `ClaimWindowOver` (15), `AllClaimed` (16), `InsufficientFunds` (17), `ClaimWindowOpen` (18), `InvalidMunicipios` (19), `InvalidMaxClaims` (20), `EmptyEnrollment` (21).

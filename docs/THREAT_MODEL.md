# Modelo de ameaças do Mandacaru

Este documento diz o que o Mandacaru garante, contra quem, e o que ele não garante. Cada garantia aponta para o código e para o teste ou a transação que a demonstra. O que não foi verificado por nós está marcado como tal.

Escopo: o circuito `circuits/claim/main.circom`, os contratos `contracts/aid`, `contracts/verifier` e `contracts/token`, e os scripts em `scripts/`, como implantados na testnet (ver [`DEMO_TXS.md`](DEMO_TXS.md)). Não é um sistema de produção: é um protótipo de hackathon, sem auditoria.

Sobre "na testnet": os ataques por script (`attack:tampered`, `attack:swap-recipient`, `attack:replay`, `attack:alias`) e pela CLI (`attack:cli`) rodam contra os contratos implantados, mas são recusados na simulação do RPC, então não viram transação. As recusas gravadas no ledger são as transações FAILED do `attack:failed-tx` e da demo, enviadas sem simulação (seção 3).

> **English summary.** What the proof and the contract guarantee, each backed by a test or a testnet transaction (sections 2 and 3):
>
> - **G1, only enrolled families claim.** The circuit proves knowledge of the two secrets behind one leaf of the depth-16 Poseidon Merkle tree; the contract uses the root it stored, never one sent by the caller.
> - **G2, one claim per commitment per campaign.** The nullifier `Poseidon255(nullifierKey, scope)` is stored as spent before paying; replays fail with #7, and `nullifier >= r` fails with #5 (Caatinga issue #339).
> - **G3, nobody redirects the payout.** The contract hashes the recipient address itself and passes it as a public signal; swapping the recipient invalidates the proof (#8).
> - **G4, the claim does not reveal which family claimed.** The anonymity set is the campaign's enrolled list (64 in the demo), against anyone who only sees the chain.
> - **G5, auditable totals.** Anyone reads `stats`, `commitments` and `is_spent`, and recomputes the root with `npm run verify-root`.
>
> Limits (sections 4 and 5): single-party dev ceremony, so whoever ran it could forge proofs; the agency decides enrollment, publishes the root without on-chain recomputation, and is admin of the upgradable verifier (`check:wasm` shows the code running when it runs; a swap later undone shows only in the admin's `upgrade` history and, if proofs were forged, as more claims than enrolled families, which `verify-root` flags); one pool balance for all campaigns; IP and timing are visible to the relayer and the RPC node; testnet only, unaudited.

## 1. Atores e o que cada um sabe

| Ator | Confiança | O que sabe |
|---|---|---|
| Família | Guarda os próprios segredos | `nullifierKey` e `secret` (dois números aleatórios de 248 bits), a própria posição na lista, a carteira nova que gerou |
| Órgão (ou ONG) | Confiável para cadastrar quem deve receber, para não trocar o verifier e para não abrir campanhas fantasmas (ver seção 4) | O compromisso de cada família, ligado à identidade dela no cadastro; a raiz; o saldo do pool |
| Relayer | Não confiável para o dinheiro; vê metadados | O pacote de saque (campanha, destinatário, nullifier, prova), o IP e o horário de quem entregou |
| Nó RPC usado pela família | Não confiável; vê metadados | As leituras que o celular da família faz antes de provar: a lista de compromissos e a pergunta "este nullifier já foi gasto?" (seção 5) |
| Qualquer pessoa | Só leitura | Tudo que está na rede: compromissos publicados, raiz, nullifiers gastos, destinatários e valores pagos, totais da campanha |

## 2. O que a prova e o contrato garantem

### G1. Só saca quem está na lista

O circuito exige que quem prova conheça `nullifierKey` e `secret` cujo compromisso `Poseidon255(nullifierKey, secret)` é uma folha da árvore Merkle de profundidade 16 com a raiz publicada (`circuits/claim/main.circom`, `merkle_proof.circom`). Os 16 bits do índice da folha são restritos a 0 ou 1 (`bits.circom`), e o índice reconstruído tem de caber em 16 bits. O contrato usa a raiz que ele mesmo guardou em `open_campaign`, nunca uma raiz enviada por quem saca.

- Testes de witness, em `tests/circuit/claim.test.ts`: o gerador de witness honesto se recusa a produzir um witness com irmão errado no caminho, chave errada, raiz errada, índice fora da árvore ou índice apontando para outra folha. Esses testes mostram que o circuito calcula certo; sozinhos, não mostram que ele é bem restrito, porque o gerador honesto nunca tenta um valor fora das regras.
- Testes do sistema de restrições, em `tests/circuit/r1cs.test.ts`: leem o `main.r1cs` que o verifier implantado aplica. O witness honesto satisfaz as 4.299 restrições; existem exatamente 16 restrições booleanas; trocar um bit do índice por 2 no witness viola uma delas; e `recipientHash` entra numa restrição. Se a restrição booleana sumir (o que permitiria forjar a pertença à lista), o teste falha. Mudar só um dos quatro sinais públicos (`nullifierHash`, `root`, `scope`, `recipientHash`) no witness honesto viola alguma restrição: é condição necessária para que cada um esteja preso ao resto do circuito, não prova de unicidade (não rodamos o Picus).
- Ligação entre esse circuito e a chave implantada, em `tests/circuit/keys.test.ts`: a `circuit_final.zkey` deriva de `main.r1cs` e do powers of tau versionado (o `snarkjs zkey verify` confere a derivação), a zkey exporta a `verification_key.json` versionada, e o `vk.rs` embutido no verifier tem exatamente os bytes dessa VK.
- No contrato: `claim_with_other_root_fails` em `contracts/aid/src/test.rs`.
- Análise estática: o circomspect 0.9.0 (Trail of Bits), rodado uma vez à mão e fora do CI, analisou os quatro arquivos do circuito (o de constantes entra pelo include) e apontou dois avisos, ambos esperados: `recipientSq` aparece numa restrição só (é o quadrado que amarra o destinatário, o padrão do Tornado Cash) e o `<--` do `Num2Bits`, restrito logo em seguida pela booleana e pela soma, o que o teste do R1CS confere. Deu também três notas informativas sobre aritmética e comparação de campo, no contador do laço e no quadrado, que não envolvem sinais sub-restritos. Saída em [`evidencias/circomspect.log`](evidencias/circomspect.log). Não fizemos verificação formal (Picus); os testes cobrem as restrições que sabemos serem críticas, não todas as possíveis.

### G2. Um saque por compromisso, em cada campanha

O nullifier é `Poseidon255(nullifierKey, scope)`, uma saída pública do circuito. O contrato grava `Spent(campaign_id, nullifier)` em armazenamento persistente antes de transferir e recusa um nullifier já gravado com `AlreadyClaimed` (#7).

- Por que não há um segundo nullifier válido: o compromisso amarra `nullifierKey` (o Poseidon é resistente a colisões, então é computacionalmente inviável achar outro par de segredos com o mesmo compromisso), e o nullifier é determinístico a partir dele. A mesma família na mesma campanha sempre chega ao mesmo número.
- Por que `n + R` não serve como segundo nullifier: ao virar `Fr`, o valor é reduzido módulo R (no soroban-sdk 27.0.6, o `Fr::from_u256` que o aid chama antes do verifier faz essa redução, e o verifier do template aceita `x` e `x + R`, issue #339), e o contrato recusa `nullifier >= R` antes (seção 3, `NonCanonicalNullifier`). O teste `verifier_accepts_nullifier_plus_r_so_the_aid_check_is_needed` mostra, com a prova real e o WASM real do verifier, que `Fr::from_u256(n + R)` é igual a `Fr::from_u256(n)` e que o verifier aceita a prova com esse valor: sem a checagem do aid, `n + R` passaria como segundo nullifier.
- A garantia é por compromisso, não por pessoa: uma família cadastrada duas vezes (dois compromissos) saca duas vezes. Evitar cadastro duplicado é tarefa do cadastro do órgão, fora da cadeia.
- Armazenamento persistente, não temporário: na Stellar, uma entrada persistente que passa do prazo (TTL) é arquivada, não apagada, e precisa ser restaurada para ser tocada de novo, voltando como gasta. Uma entrada temporária seria apagada e reabriria o saque (o teste `spent_nullifier_is_persistent_with_a_120_day_ttl` prende o armazenamento e o prazo). O contrato grava cada nullifier com prazo de 120 dias; ler o nullifier (`has` no `claim`, `is_spent`) não renova esse prazo, e depois dele a entrada é arquivada.
- Testes: `claim_rejects_replay`, `claim_rejects_aliased_nullifier`, `verifier_accepts_nullifier_plus_r_so_the_aid_check_is_needed`, `claim_rejects_other_nullifier_with_the_same_proof`; na testnet, `attack:replay`, `attack:alias` e `attack:cli` recusados com #7 e #5 (ver `DEMO_TXS.md`).

### G3. Ninguém troca o destinatário

O circuito recebe `recipientHash` como entrada pública e o amarra numa restrição (`recipientSq <== recipientHash * recipientHash`). O contrato não aceita o hash de quem envia: ele mesmo calcula `sha256(XDR(recipient))` truncado a 248 bits a partir do endereço da chamada. Se o relayer, ou quem copiar a transação da fila, trocar o destinatário, os sinais públicos mudam e a prova deixa de valer.

- Por isso `claim` não exige assinatura de ninguém: qualquer um pode enviar, e enviar por outra pessoa não dá a ninguém o poder de desviar. Copiar e reenviar a transação de outro (front-running) só paga o mesmo destinatário mais cedo.
- Testes: `claim_rejects_swapped_recipient`, `claim_needs_no_signature_from_anyone`; na testnet, `attack:swap-recipient` e `attack:cli` recusados com #8, cada um com um controle (o mesmo pacote, com o destinatário original, seria aceito).
- Arte anterior: a amarração do destinatário é o padrão do Tornado Cash e também aparece no Stellar Private Payments (Nethermind). No protótipo do blog da Stellar, o circuito não amarra o destinatário e o contrato exige a assinatura dele (ver README, seção "O que já existe").

### G4. O saque não revela qual família sacou

A prova Groth16 é de conhecimento zero: ela não revela o índice da folha, o caminho nem os segredos. O nullifier não pode ser ligado ao compromisso sem `nullifierKey`, e o órgão só recebe o compromisso. O conjunto de anonimato de um saque é o de todas as famílias cadastradas na campanha (64 na demo), contra quem não tem nada além da rede.

- O escopo `sha256(XDR(endereço do aid) || campaign_id em u32 big-endian)` muda o nullifier a cada campanha e a cada instância do contrato: os saques da mesma família em campanhas diferentes não se ligam entre si. Os testes `proof_for_one_campaign_fails_in_another_with_the_same_list` e `proof_for_one_aid_fails_in_another_deployment` mostram que o escopo vem do contrato e entra na prova: a mesma prova, com a mesma lista e a mesma raiz, é recusada em outra campanha e em outro aid implantado. A mesma prova é aceita no aid para o qual foi feita (controle positivo). Quebrando o escopo de propósito, cada teste pega o seu caso: ignorando a campanha no escopo, o primeiro falha; usando sempre o endereço do aid do fixture, o segundo falha.
- Contra o órgão, o conjunto pode ser menor: se ele cadastrar compromissos fantasmas (seção 4), ele sabe quais saques são dele e os descarta, e o anonimato das famílias reais é só entre as reais.
- Outros limites dessa garantia: seção 5.

### G5. Contas auditáveis

Qualquer um lê `stats(campaign_id)` (cadastrados, saques, total pago, valor por família, raiz, aberta ou fechada), `commitments(campaign_id)` e `is_spent`. `npm run verify-root` recalcula a raiz a partir dos compromissos publicados e confere com a raiz da campanha. Os eventos `Claimed` registram cada saque (teste `valid_claim_publishes_the_claimed_event`) pelo nullifier.

- O que o contrato não impõe e só a auditoria fora dele pega: o contrato não limita `claimed` a `enrolled`, e aceita abrir uma campanha sem nenhum cadastro. Com a raiz certa e provas íntegras, isso não acontece (só há folhas cadastradas para provar); com uma raiz que não corresponde à lista, o `verify-root` acusa (seção 4). Se a cerimônia ou o verifier forem comprometidos, provas forjadas passam com nullifiers novos; o sinal na rede é `claimed` maior que `enrolled`, que o `verify-root` também acusa (teste de `auditProblems`). Com o pool financiado no valor exato, o sintoma é outro: famílias com nullifier livre cujo saque reverte por falta de saldo.

## 3. Defesas de implementação

| Ameaça | Defesa | Onde |
|---|---|---|
| Sinal público fora do campo. Na conversão para `Fr` o valor é reduzido módulo R (o `Fr::from_u256` do soroban-sdk 27.0.6, chamado pelo aid antes do verifier), e o verifier do template aceita `x` e `x + R` (issue #339 do Caatinga, aberta pelo mantenedor; não é descoberta nossa), então `n` e `n + R` passariam com a mesma prova e seriam dois nullifiers diferentes no armazenamento: saque duplo. | O contrato recusa `nullifier_hash >= R` com `NonCanonicalNullifier` (#5) antes de converter para `Fr`. A raiz (#6) e os compromissos (#10) passam pela mesma checagem no cadastro. Escopo e hash do destinatário são truncados a 248 bits, sempre menores que R. | `contracts/aid/src/lib.rs`; testes `claim_rejects_aliased_nullifier` e `verifier_accepts_nullifier_plus_r_so_the_aid_check_is_needed`; na testnet, `attack:alias` e `attack:cli` (#5) |
| Ordem dos sinais públicos trocada entre circuito e contrato. | A ordem (`nullifierHash`, `root`, `scope`, `recipientHash`) foi lida do `.sym` do circuito, não suposta, e é conferida dos dois lados. | `tests/circuit/claim.test.ts` (circuito); `claim_valid_pays_recipient_and_marks_spent` (contrato, com prova real) |
| Codificação diferente entre scripts e contrato (escopo, hash do destinatário, bytes da prova). | Vetores em `tests/vectors/encoding.json`, testados em TypeScript; o Rust usa `test_fixtures.rs`, gerado a partir deles por `scripts/export-fixtures.ts`. A codificação da prova é validada de ponta a ponta: uma prova real exportada pelo TypeScript é verificada pelo WASM real do verifier nos testes do aid. `orgao:setup` confere `scope_of` e `recipient_hash_of` do contrato implantado antes de qualquer escrita. | `tests/lib/field.test.ts`, `scope_and_recipient_hash_match_ts_vectors`, `claim_valid_pays_recipient_and_marks_spent` |
| Poseidon do circuito diferente do usado fora dele. | Os scripts calculam compromissos e a árvore com o WASM de um circuito de hash (`circuits/hash2`) que inclui o mesmo `poseidon255.circom`. O resultado é conferido contra 6 vetores do `soroban-poseidon` 27.0.0 oficial (3 de uma entrada, 3 de duas). | `tests/lib/poseidon.test.ts` |
| Mesma função de hash para compromisso, nullifier e nós da árvore, sem separação de domínio; folha vazia valendo 0. | A profundidade é fixa (16), então um nó interno não pode se passar por folha: o caminho teria de ter outro tamanho. Uma folha vazia só serviria a quem conhecesse uma pré-imagem de 0 pelo Poseidon. Um nullifier só coincidiria com um compromisso se o escopo fosse igual a um segredo aleatório de 248 bits. Argumento nosso, não auditado. | `circuits/claim/` |
| Valores fora do campo no witness. O calculador do circom reduz entradas módulo p sem avisar. | Os segredos nascem em `newFamily` com 248 bits, sempre menores que R. O oráculo de hash dos scripts (`poseidon.ts`) recusa valores `>= R`, e o `makeClaim` calcula o nullifier por ele, o que confere a `nullifierKey`; o `secret` não é checado de novo antes do witness do saque. | `scripts/lib/poseidon.ts`, `family.ts`; teste "recusa valores fora do campo" |
| Prova inválida. | O aid chama `try_verify_proof_embedded` e trata qualquer resultado que não seja `true` como `InvalidProof`. No ledger há os dois casos: prova forjada com pontos válidos (o verifier devolve `false`; nos eventos aparece só o erro #8 do aid) e prova com um ponto fora da curva (o host recusa com `Crypto/InvalidInput` e o aid devolve #8). | `claim_rejects_tampered_proof`, `claim_rejects_corrupted_proof_bytes`; `attack:failed-tx` e demo |
| Pagamento sem saldo no pool marcando o nullifier como gasto. | A transferência é a última ação; se falhar, a transação inteira reverte e o nullifier continua livre. | `claim_without_funds_reverts_and_keeps_nullifier_unspent` |
| Lista alterada depois da abertura. | `enroll` só funciona antes de `open_campaign` (`EnrollmentFrozen`, #4); `open_campaign` não reabre campanha existente (#3). | `enroll_after_open_is_frozen`, `open_twice_fails` |
| Lista grande demais para uma entrada de armazenamento. | `enroll` recusa passar de 1.024 compromissos (`EnrollmentFull`, #11). | `enroll_caps_at_max_enrolled` |
| Alguém além da admin cadastrando, abrindo ou fechando campanha. | `enroll`, `open_campaign` e `close_campaign` exigem a assinatura da admin. Um teste confere que a assinatura que o host exige é exatamente a da admin gravada no construtor; outro, que sem ela a recusa vem da autorização do host, não de outra regra. | `campaign_calls_require_exactly_the_admin_signature`, `only_admin_manages_campaigns` |
| Maleabilidade do Groth16 (dada uma prova válida, dá para derivar outra válida para as mesmas entradas). | Não afeta: o que marca o gasto é o nullifier, que é entrada pública, não a prova. | |
| Segredos da família vazando pelo repositório ou por logs. | `.secrets/` fica fora do git, com arquivos 0600. O input da prova (que contém os segredos) vive numa pasta 0700 fora do repositório, apagada no fim da prova, também se ela falhar ou o processo receber Ctrl+C ou SIGTERM (testado com um processo de verdade). A prova sai do `snarkjs groth16 fullprove`, que calcula o witness (com os segredos) só na memória; o que fica em `.artifacts/zk/claim/` depois (`proof.json`, `public.json`, `prove.json`) só tem dados que viram públicos no saque e um hash do input. O pacote entregue ao relayer não contém segredos. Chaves das identidades só são lidas em tempo de execução pelo `stellar keys show` e nunca impressas. | `scripts/lib/secret-dir.ts`, `make-claim.ts`, `family.ts`, `stellar.ts`; testes `secret-dir`, `prove` e `claim-package` |
| Contratos arquivados por falta de renovação. Na testnet, o verifier nasce com o TTL mínimo da rede (cerca de 7 dias) e nenhuma chamada o renova. | `npm run orgao:extend` renova código e instância dos três contratos, a lista e a campanha dos ids 1 a 10 (ou de quantos `--campaigns` pedir) e o saldo do pool. Rodado em 5/12: tudo vale até o ledger 9.197.338 (cerca de 180 dias). Não renova os saldos das carteiras (30 dias) nem os nullifiers gastos (120 dias); um nullifier arquivado volta como gasto quando restaurado. | `scripts/orgao/extend.ts`, teste `ttl`; [`evidencias/ttl-extend-testnet.log`](evidencias/ttl-extend-testnet.log) |

## 4. Em quem é preciso confiar

### Cerimônia de desenvolvimento

O `ctg zk build` gera localmente as duas fases do setup do Groth16: o powers of tau (`snarkjs powersoftau new`, uma contribuição) e a chave do circuito. O `ceremony.json` registra `"type": "dev-single-party"`. Quem tiver o material secreto dessas fases (o chamado lixo tóxico) consegue forjar provas e drenar o pool. Isso é aceitável numa demo de testnet. Em produção, seria preciso uma cerimônia com várias partes independentes, importada com `ctg zk import-ceremony`. Não alegamos cerimônia multipartes nem a hipótese de "um honesto entre N".

O que dá para conferir sem confiar em nós: o powers of tau usado está versionado (`ceremony/pot14_final.ptau`, sha256 `c894b4127f2c01b2170c703c29ea5f6b47a243b66ed16a3813c29938d89c8156`), e o teste `tests/circuit/keys.test.ts` mostra que a zkey deriva deste `main.r1cs` e desse ptau, e que a VK embutida no verifier é a dessa zkey. Isso garante que o verifier implantado verifica este circuito, e não outro com 4 sinais públicos. Não garante que o lixo tóxico foi destruído.

### O órgão

- **Elegibilidade.** O órgão decide quem entra na lista e poderia cadastrar compromissos fantasmas, cujos segredos ele mesmo guardaria, para sacar em nome de famílias inexistentes. A lista publicada e o `verify-root` tornam o tamanho da lista e cada compromisso auditáveis, mas conferir que cada compromisso corresponde a uma família real continua fora da cadeia (no cadastro do órgão). Fantasmas também reduzem o anonimato das famílias reais em relação ao órgão (G4).
- **A raiz não é conferida pelo contrato.** `open_campaign` aceita a raiz que o órgão envia; o contrato não calcula Poseidon. Se o órgão publicar uma raiz que não corresponde aos compromissos publicados (por exemplo, a raiz de uma árvore só com compromissos dele), o `verify-root` (que qualquer um roda) detecta. O contrato não impede: aceita até campanha sem cadastro e não limita os saques ao número de cadastrados. Nisso, o protótipo do blog da Stellar, que calcula a árvore no contrato, é mais forte.
- **Um pool só para todas as campanhas.** O aid guarda um saldo único. Um órgão desonesto poderia abrir uma campanha nova com valor alto e compromissos dele, e sacar o dinheiro reservado para as outras campanhas. O `orgao:setup` financia somando o que ainda devem as campanhas abertas de id 1 até 16 (ou até a campanha atual, se maior; `--scan` muda o limite), mas o contrato não separa os saldos.
- **Encerrar a campanha.** `close_campaign` encerra a qualquer momento: as famílias que ainda não sacaram ficam sem saque (censura), e o saldo fica parado no contrato, porque o aid não tem função de resgate.
- **Upgrade do verifier.** O verifier do template do Caatinga tem `upgrade`, e o admin é o órgão (`ctg deploy --source orgao`). Um órgão desonesto poderia trocar o WASM por um que aceite qualquer prova, ou que recuse todas. O `npm run check:wasm` (que o CI também roda a cada push na `main` e em cada pull request) compara o código que a testnet executa com o compilado deste repositório e confere que o aid chama esse verifier e esse token, então uma troca que continue no ar aparece para quem rodar; uma troca desfeita depois fica só no histórico de `upgrade` da conta admin e, se houve saque com prova forjada, como mais saques que famílias, que o `verify-root` acusa; impedir exigiria o admin numa multisig com prazo de espera, ou remover o upgrade depois do deploy.
- **Token de teste.** O órgão é admin do BRLt e pode emitir quanto quiser. Num uso real, o pool seria uma stablecoin existente, e o token não seria do órgão.

### O relayer

O relayer não consegue desviar o dinheiro (G3), mas vê o IP e o horário de quem entrega a prova e pode se recusar a enviar (censura). A família pode usar outro relayer ou enviar a transação sozinha. Enviando sozinha, a conta que paga a taxa aparece na rede, ligada ao saque. O protótipo não prevê remuneração do relayer; num uso real, ela viria do órgão ou de uma fração do saque.

## 5. Limites da privacidade

- **Na demo, um script gera os segredos de todas as famílias.** `npm run orgao:setup` cria 64 famílias sintéticas e grava os segredos em `.secrets/` para a demo rodar de ponta a ponta numa máquina só. No uso real, cada família gera os próprios segredos no celular e entrega só o compromisso. Quem gera os segredos consegue calcular os nullifiers e ligar cada saque à família: se o órgão gerar os segredos pelas famílias, a anonimidade em relação ao órgão desaparece.
- **Tamanho do conjunto.** O anonimato de um saque é o tamanho da lista da campanha, menos os fantasmas, se o adversário for o órgão. Com poucos cadastrados, ou com saques em horários que se correlacionam com eventos conhecidos (por exemplo, a família sacou logo depois de receber o aviso), a privacidade cai.
- **O nó RPC antes do saque.** Antes de provar, o script da família lê a lista e pergunta ao contrato se o nullifier dela já foi gasto (`is_spent`, uma simulação no RPC público da testnet). Quem opera esse RPC vê o nullifier e o IP de quem perguntou, e depois vê o mesmo nullifier no saque: liga o saque ao IP. Num uso real, o celular consultaria um nó próprio ou via Tor, ou pularia essa checagem.
- **A carteira nova depois do saque.** Ela recebe BRLt sem existir na rede (o token credita qualquer endereço). Para gastar, ela precisa virar uma conta: alguém tem de criá-la com a reserva mínima em XLM e ela precisa de XLM para as taxas. Quem cria a conta fica ligado a ela na rede; se a família fizer isso a partir de uma conta dela, ou juntar o dinheiro de várias campanhas na mesma carteira, quem olhar a rede liga as pontas. Saídas possíveis: reservas patrocinadas por um terceiro (por exemplo, o relayer) ou uma carteira de contrato. Com uma stablecoin real emitida como ativo clássico (USDC pelo contrato SAC), uma carteira G precisaria existir e ter trustline para receber, o que leva ao mesmo problema; uma carteira de contrato (endereço C) recebe sem trustline.
- **Valores iguais.** Todos os saques de uma campanha têm o mesmo valor. Isso ajuda o anonimato (não dá para separar famílias pelo valor) e é proposital.
- **Metadados de rede.** IP e horário ficam com o relayer (seção 4) e com o RPC (acima).

## 6. Fora do escopo

- **Coação.** Não há resistência a recibo: alguém pode obrigar a família a sacar para uma carteira escolhida por ele, ou a mostrar os segredos.
- **Perda ou roubo dos segredos.** Quem perde os segredos não consegue sacar; a reemissão seria um compromisso novo na próxima campanha. Quem rouba os segredos consegue sacar no lugar da família.
- **Limite de cadastro.** Até 1.024 famílias por campanha (`MAX_ENROLLED`, erro #11, testado), porque a lista de compromissos fica numa única entrada de armazenamento, que tem tamanho máximo. O circuito comporta 65.536 folhas; passar de 1.024 exigiria guardar a lista em várias entradas. Na testnet, só 64 cadastros foram exercitados.
- **Auditoria.** Nenhuma parte do código foi auditada. O Poseidon255 foi copiado sem alteração de `ymcrcat/soroban-privacy-pools` e conferido por vetores contra a implementação oficial; não foi revisado por nós linha a linha.
- **Mainnet.** Tudo roda na testnet. Os contratos, a cerimônia e o token não foram feitos para dinheiro real.

## 7. Issues abertas do Caatinga que tocam este projeto

| Issue | Efeito | O que fizemos |
|---|---|---|
| #339 | O verificador aceita sinal público fora do campo (`x` e `x + R`) | Checagem `< R` no aid (seção 3), testada e demonstrada na testnet |
| #356 | Inteiros grandes e IDs passados a `ctg read`/`ctg invoke` são tratados como apelidos de identidade | `--no-resolve-aliases` nas chamadas pela CLI; os scripts usam o cliente do `stellar-sdk` |
| #332 | O hash do circuito só considera os `.circom` do nível superior da pasta do circuito (subpastas e includes de fora ficam de fora) | Todos os `.circom` incluídos ficam no nível superior de `circuits/claim/` |
| #330 | `ctg zk verify-ceremony` marca como verificada sem rodar `zkey verify` | Não usamos cerimônia importada; rodamos o `zkey verify` nós mesmos (`tests/circuit/keys.test.ts`) |
| #360 | Exportar uma identidade empacota todas as chaves secretas | Não exportamos identidades; cada máquina gera as suas |

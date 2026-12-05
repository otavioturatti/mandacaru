# Modelo de ameaças do Mandacaru

Este documento diz o que o Mandacaru garante, contra quem, e o que ele não garante. Cada garantia aponta para o código e para o teste ou a transação que a demonstra. O que não foi verificado por nós está marcado como tal.

Escopo: o circuito `circuits/claim/main.circom`, os contratos `contracts/aid`, `contracts/verifier` e `contracts/token`, e os scripts em `scripts/`, como implantados na testnet (ver [`DEMO_TXS.md`](DEMO_TXS.md)). Não é um sistema de produção: é um protótipo de hackathon, sem auditoria.

## 1. Atores e o que cada um sabe

| Ator | Confiança | O que sabe |
|---|---|---|
| Família | Guarda os próprios segredos | `nullifierKey` e `secret` (dois números aleatórios de 248 bits), a própria posição na lista, a carteira nova que gerou |
| Órgão (ou ONG) | Confiável para cadastrar quem deve receber e para não trocar o verifier (ver seção 4) | O compromisso de cada família, ligado à identidade dela no cadastro; a raiz; o saldo do pool |
| Relayer | Não confiável para o dinheiro; vê metadados | O pacote de saque (campanha, destinatário, nullifier, prova), o IP e o horário de quem entregou |
| Qualquer pessoa | Só leitura | Tudo que está na rede: compromissos publicados, raiz, nullifiers gastos, destinatários e valores pagos, totais da campanha |

## 2. O que a prova e o contrato garantem

### G1. Só saca quem está na lista

O circuito exige que quem prova conheça `nullifierKey` e `secret` cujo compromisso `Poseidon255(nullifierKey, secret)` é uma folha da árvore Merkle de profundidade 16 com a raiz publicada (`circuits/claim/main.circom`, `merkle_proof.circom`). O contrato usa a raiz que ele mesmo guardou em `open_campaign`, nunca uma raiz enviada por quem saca.

- Testes: `tests/circuit/claim.test.ts` (o witness falha com irmão errado no caminho, chave errada, raiz errada, índice fora da árvore e índice apontando para outra folha); `claim_with_other_root_fails` em `contracts/aid/src/test.rs`.
- Na rede: `attack:tampered` (ponto da prova trocado por outro ponto válido da curva) é recusado com `InvalidProof` (#8).

### G2. Cada família saca no máximo uma vez por campanha

O nullifier é `Poseidon255(nullifierKey, scope)`, uma saída pública do circuito. O contrato grava `Spent(campaign_id, nullifier)` em armazenamento persistente antes de transferir e recusa um nullifier já gravado com `AlreadyClaimed` (#7).

- O nullifier é determinístico: a mesma família na mesma campanha sempre chega ao mesmo número, então não há como gerar um segundo nullifier válido com os mesmos segredos.
- Armazenamento persistente, não temporário: na Stellar, uma entrada persistente que passa do prazo (TTL) é arquivada, não apagada, e precisa ser restaurada para ser tocada de novo, voltando como gasta. Uma entrada temporária seria apagada e reabriria o saque. O contrato estende o prazo para 120 dias a cada uso.
- Testes: `claim_rejects_replay`; na rede, `attack:replay` e `attack:cli` recusados com #7 (ver `DEMO_TXS.md`).

### G3. Ninguém troca o destinatário

O circuito recebe `recipientHash` como entrada pública e o amarra numa restrição (`recipientSq <== recipientHash * recipientHash`). O contrato não aceita o hash de quem envia: ele mesmo calcula `sha256(XDR(recipient))` truncado a 248 bits a partir do endereço da chamada. Se o relayer, ou quem copiar a transação da fila, trocar o destinatário, os sinais públicos mudam e a prova deixa de valer.

- Por isso `claim` não exige assinatura de ninguém: qualquer um pode enviar, e enviar por outra pessoa não dá a ninguém o poder de desviar. Copiar e reenviar a transação de outro (front-running) só paga o mesmo destinatário mais cedo.
- Testes: `claim_rejects_swapped_recipient`, `claim_needs_no_signature_from_anyone`; na rede, `attack:swap-recipient` e `attack:cli` recusados com #8.
- Prior art: o protótipo de privacy pools da SDF declara que essa amarração ainda não estava implementada (ver README, seção "O que já existe").

### G4. O saque não revela qual família sacou

A prova Groth16 é de conhecimento zero: ela não revela o índice da folha, o caminho nem os segredos. O nullifier não pode ser ligado ao compromisso sem `nullifierKey`, e o órgão só recebe o compromisso. O conjunto de anonimato de um saque é o de todas as famílias cadastradas na campanha (64 na demo).

- O escopo `sha256(XDR(endereço do aid) || campaign_id)` muda o nullifier a cada campanha e a cada instância do contrato: os saques da mesma família em campanhas diferentes não se ligam entre si.
- Limites dessa garantia: seção 5.

### G5. Contas auditáveis

Qualquer um lê `stats(campaign_id)` (cadastrados, saques, total pago, valor por família, raiz, aberta ou fechada), `commitments(campaign_id)` e `is_spent`. `npm run verify-root` recalcula a raiz a partir dos compromissos publicados e confere com a raiz da campanha. Os eventos `Claimed` registram cada saque pelo nullifier.

## 3. Defesas de implementação

| Ameaça | Defesa | Onde |
|---|---|---|
| Sinal público fora do campo. O verificador reduz os sinais módulo R (issue #339 do Caatinga, aberta pelo mantenedor; não é descoberta nossa), então `n` e `n + R` passariam com a mesma prova e seriam dois nullifiers diferentes no armazenamento: saque duplo. | O contrato recusa `nullifier_hash >= R` com `NonCanonicalNullifier` (#5) antes de converter para `Fr`. A raiz (#6) e os compromissos (#10) passam pela mesma checagem no cadastro. Escopo e hash do destinatário são truncados a 248 bits, sempre menores que R. | `contracts/aid/src/lib.rs`; teste `claim_rejects_aliased_nullifier`; na rede, `attack:alias` e `attack:cli` (#5) |
| Ordem dos sinais públicos trocada entre circuito e contrato. | A ordem (`nullifierHash`, `root`, `scope`, `recipientHash`) foi lida do `.sym` do circuito, não suposta, e é conferida por teste. | `tests/circuit/claim.test.ts` |
| Codificação diferente entre scripts e contrato (escopo, hash do destinatário, bytes da prova). | Vetores compartilhados em `tests/vectors/encoding.json`, testados em TypeScript e em Rust; `orgao:setup` confere `scope_of` e `recipient_hash_of` do contrato implantado antes de qualquer escrita. A prova real do snarkjs é verificada pelo WASM real do verifier nos testes do aid. | `tests/lib/field.test.ts`, `scope_and_recipient_hash_match_ts_vectors` |
| Poseidon do circuito diferente do usado fora dele. | Os scripts calculam compromissos e a árvore com o WASM de um circuito de hash (`circuits/hash2`) que inclui o mesmo `poseidon255.circom`. O resultado é conferido contra vetores do `soroban-poseidon` 27.0.0 oficial. | `tests/lib/poseidon.test.ts` |
| Valores fora do campo no witness. O calculador do circom reduz entradas módulo p sem avisar. | Os scripts recusam valores `>= R` antes de chamar o witness. | `scripts/lib/poseidon.ts`; teste "recusa valores fora do campo" |
| Verifier que trava (ponto fora da curva) em vez de devolver falso. | O aid chama `try_verify_proof_embedded` e trata qualquer falha como `InvalidProof`. A transação FAILED registrada mostra a cadeia: o host recusa o ponto (`Crypto/InvalidInput`) e o aid devolve #8. | `claim_rejects_corrupted_proof_bytes`; `attack:failed-tx` |
| Pagamento sem saldo no pool marcando o nullifier como gasto. | A transferência é a última ação; se falhar, a transação inteira reverte e o nullifier continua livre. | `claim_without_funds_reverts_and_keeps_nullifier_unspent` |
| Lista alterada depois da abertura. | `enroll` só funciona antes de `open_campaign` (`EnrollmentFrozen`, #4); `open_campaign` não reabre campanha existente (#3). | `enroll_after_open_is_frozen`, `open_twice_fails` |
| Maleabilidade do Groth16 (dada uma prova válida, dá para derivar outra válida para as mesmas entradas). | Não afeta: o que marca o gasto é o nullifier, que é entrada pública, não a prova. | |
| Segredos da família vazando pelo repositório ou por logs. | `.secrets/` fica fora do git, com arquivos 0600; `input.json` (que contém os segredos) é apagado logo depois da prova; o pacote entregue ao relayer não contém segredos (teste `claim-package`). Chaves das identidades só são lidas em tempo de execução pelo `stellar keys show` e nunca impressas. | `scripts/lib/family.ts`, `make-claim.ts`, `stellar.ts` |

## 4. Em quem é preciso confiar

### Cerimônia de desenvolvimento

O `ctg zk build` gera localmente as duas fases do setup do Groth16: o powers of tau (`snarkjs powersoftau new`, uma contribuição) e a chave do circuito. O `ceremony.json` registra `"type": "dev-single-party"`. Quem tiver o material secreto dessas fases (o chamado lixo tóxico) consegue forjar provas e drenar o pool. Isso é aceitável numa demo de testnet. Em produção, seria preciso uma cerimônia com várias partes independentes, importada com `ctg zk import-ceremony`. Não alegamos cerimônia multipartes nem a hipótese de "um honesto entre N".

### O órgão

- **Elegibilidade.** O órgão decide quem entra na lista e poderia cadastrar compromissos fantasmas, cujos segredos ele mesmo guardaria, para sacar em nome de famílias inexistentes. A lista publicada e o `verify-root` tornam o tamanho da lista e cada compromisso auditáveis, mas conferir que cada compromisso corresponde a uma família real continua fora da cadeia (no cadastro do órgão).
- **A raiz não é conferida pelo contrato.** `open_campaign` aceita a raiz que o órgão envia; o contrato não calcula Poseidon. Se o órgão publicar uma raiz que não corresponde aos compromissos publicados, o `verify-root` (que qualquer um roda) detecta. O contrato não impede.
- **Upgrade do verifier.** O verifier do template do Caatinga tem `upgrade`, e o admin é o órgão (`ctg deploy --source orgao`). Um órgão desonesto poderia trocar o WASM por um que aceite qualquer prova, ou que recuse todas. Em produção, o admin do verifier precisaria ser uma multisig com prazo de espera, ou o upgrade seria removido depois do deploy.
- **Token de teste.** O órgão é admin do BRLt e pode emitir quanto quiser. Num uso real, o pool seria uma stablecoin existente, e o token não seria do órgão.
- **Saldo que sobra.** O aid não tem função para o órgão recolher o saldo depois de fechar a campanha. Fica parado no contrato. Isso é uma limitação do protótipo, não uma garantia.

### O relayer

O relayer não consegue desviar o dinheiro (G3), mas vê o IP e o horário de quem entrega a prova e pode se recusar a enviar (censura). A família pode usar outro relayer ou enviar a transação sozinha. Enviando sozinha, a conta que paga a taxa aparece na rede, ligada ao saque.

## 5. Limites da privacidade

- **Na demo, um script gera os segredos de todas as famílias.** `npm run orgao:setup` cria 64 famílias sintéticas e grava os segredos em `.secrets/` para a demo rodar de ponta a ponta numa máquina só. No uso real, cada família gera os próprios segredos no celular e entrega só o compromisso. Quem gera os segredos consegue calcular os nullifiers e ligar cada saque à família: se o órgão gerar os segredos pelas famílias, a anonimidade em relação ao órgão desaparece.
- **Tamanho do conjunto.** O anonimato de um saque é o tamanho da lista da campanha. Com poucos cadastrados, ou com saques em horários que se correlacionam com eventos conhecidos (por exemplo, a família sacou logo depois de receber o aviso), a privacidade cai.
- **A carteira nova depois do saque.** Ela recebe BRLt sem existir na rede (o token credita qualquer endereço), mas para gastar precisa de XLM para a taxa. Se a família financiar essa carteira a partir de uma conta ligada a ela, ou juntar o dinheiro de várias campanhas na mesma carteira, quem olhar a rede liga as pontas. Patrocínio de taxa (por exemplo, pelo próprio relayer) fica para depois.
- **Valores iguais.** Todos os saques de uma campanha têm o mesmo valor. Isso ajuda o anonimato (não dá para separar famílias pelo valor) e é proposital.
- **Metadados de rede.** IP e horário ficam com o relayer (seção 4).

## 6. Fora do escopo

- **Coação.** Não há resistência a recibo: alguém pode obrigar a família a sacar para uma carteira escolhida por ele, ou a mostrar os segredos.
- **Perda ou roubo dos segredos.** Quem perde os segredos não consegue sacar; a reemissão seria um compromisso novo na próxima campanha. Quem rouba os segredos consegue sacar no lugar da família.
- **Limite de cadastro.** Até 1.024 famílias por campanha (`MAX_ENROLLED`, erro #11), porque a lista de compromissos fica numa única entrada de armazenamento, que tem tamanho máximo. O circuito comporta 65.536 folhas; passar de 1.024 exigiria guardar a lista em várias entradas.
- **Auditoria.** Nenhuma parte do código foi auditada. O Poseidon255 foi copiado sem alteração de `ymcrcat/soroban-privacy-pools` e conferido por vetores contra a implementação oficial; não foi revisado por nós linha a linha.
- **Mainnet.** Tudo roda na testnet. Os contratos, a cerimônia e o token não foram feitos para dinheiro real.

## 7. Issues abertas do Caatinga que tocam este projeto

| Issue | Efeito | O que fizemos |
|---|---|---|
| #339 | O verificador aceita sinal público fora do campo (`x` e `x + R`) | Checagem `< R` no aid (seção 3), testada e demonstrada na rede |
| #356 | Inteiros grandes e IDs passados a `ctg read`/`ctg invoke` são tratados como apelidos de identidade | `--no-resolve-aliases` nas chamadas pela CLI; os scripts usam o cliente do `stellar-sdk` |
| #332 | O hash do circuito ignora includes fora da pasta do circuito | Todos os `.circom` incluídos ficam em `circuits/claim/` |
| #330 | `ctg zk verify-ceremony` marca como verificada sem rodar `zkey verify` | Não usamos cerimônia importada; registrado |
| #360 | Exportar uma identidade empacota todas as chaves secretas | Não exportamos identidades; cada máquina gera as suas |

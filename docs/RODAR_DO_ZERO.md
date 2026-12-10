# Rodar do zero: o passo 4 completo

Os passos 1 a 3 (ferramentas, projeto e testes, implantar o seu próprio grafo) estão no [README](../README.md#rodar-do-zero-ubuntu-2404-x86_64). Aqui está o passo 4 inteiro, com todos os comandos da demo e dos ataques e o que cada um mostra.

## 4. Cadastro, campanhas, saques e ataques

```bash
npm run orgao:setup -- --site --demonstracao   # 142 famílias sintéticas em três lotes e as campanhas 1 a 4 com os critérios delas; o órgão doa o que paga o teto de cada uma (sem --site, só os lotes 1 e 2 e as campanhas 1 a 3; o --demonstracao confirma que este aid é só de demonstração, porque o lote do site tem os segredos publicados)
npm run verify-root                    # recalcula a raiz do cadastro e, de cada campanha existente, a raiz e o hash dos critérios, e confere saques, teto e totais (com --campaign N, só a campanha N)
npm run doar -- --campaign 4 --amount 300   # um terceiro doa o que ainda falta (na testnet, o órgão emite os BRLt para ele antes); logo depois do setup, que já cobriu o teto, o script recusa e explica por quê
npm run familia:prove -- --family 1 --campaign 1    # carteira nova + prova; imprime o caminho do pacote
npm run relayer:submit -- .secrets/claims/campanha-1-<prefixo da família 1>.json
npm run familia:prove -- --family 1 --campaign 3    # a mesma família em outra campanha: outro nullifier
npm run familia:prove -- --family 37 --campaign 1   # cadastrada depois da abertura da campanha 1: o script recusa e diz por quê (sai com código 1)
npm run familia:prove -- --family 22 --campaign 2   # pacote de outra família, para o saque pela CLI
npm run relayer:submit:ctg -- .secrets/claims/campanha-2-<prefixo da família 22>.json   # o mesmo saque só com ctg invoke + ctg read --expect
npm run orgao:extend -- --campaigns 4  # renova o TTL dos contratos, do cadastro e das quatro campanhas (o verifier nasce com 7 dias)
npm run demo -- --pause 7              # um saque na campanha 1 e quatro fraudes: prova forjada enviada à rede, destinatário trocado, replay do saque e, em simulação, uma prova válida da campanha 1 (da família reservada, não a do saque) enviada à campanha 3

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

Para a campanha 4 receber a doação de um terceiro, como na nossa implantação, rode o setup em duas passadas, no lugar da primeira linha acima:

```bash
npm run orgao:setup -- --site --demonstracao --no-fund   # cadastra os três lotes e abre as quatro campanhas sem doar
npm run doar -- --campaign 4 --amount 300                # o doador doa 300 BRLt à campanha 4
npm run orgao:setup -- --site --demonstracao             # retoma, confere o que já está na rede e doa o que falta para o teto de cada campanha
```

No `attack:cli`, o pacote já sacado é o do `relayer:submit`; o ainda não sacado é qualquer outro arquivo de `.secrets/claims/` de uma família que não sacou. O script confere os dois estados antes de atacar. Sem `--family`, as fraudes que partem do pacote de uma família (`attack:tampered`, `attack:swap-recipient`, `attack:failed-tx` e `attack:cross-campaign`) usam a família reservada da campanha (`ATTACK_FAMILIES` em `scripts/lib/demo-v3.ts`: a 3 nas campanhas 1 e 3, a 15 na 2), que nunca saca; na campanha 4 não há família reservada, e esses ataques por script não rodam lá sem `--family` (as fraudes dela estão no site). Noutras campanhas, passe `--family` com uma família que também nunca vá sacar.

As campanhas da demo têm prazo de 60 dias (`--days` muda, no mínimo um dia). Depois do prazo, `npm run orgao:reclaim -- --campaign N` devolve a sobra ao órgão; antes dele, recusa com `ClaimWindowOpen` (#18). Na v3, prazo e devolução foram exercitados nos testes do contrato; o ensaio na testnet, com uma campanha de 8 minutos, é o da v2 ([`docs/evidencias/v2/prazo-e-devolucao-testnet.log`](evidencias/v2/prazo-e-devolucao-testnet.log)).

Os segredos das famílias, os pacotes de saque e as carteiras novas ficam em `.secrets/` (fora do git, arquivos legíveis só pelo dono); o cadastro da demo, com os segredos, o município e a renda de cada família, fica em `.secrets/registry-v3.json`. Na demo, um único script gera os segredos de todas; no uso real, cada família gera os seus no próprio celular e entrega ao órgão só o compromisso (ver o modelo de ameaças, seção 5).

## O site sobre o seu grafo

O site e o `npm run site:e2e` falam com o aid cujos IDs estão fixos em `web/src/config.ts`, e as credenciais de `web/public/demo/v3/` são folhas do cadastro dele: sem os passos abaixo, o `site:e2e` sacaria do nosso aid, não do seu. Depois do `orgao:setup -- --site --demonstracao`:

```bash
npm run familia:prove -- --family 43 --campaign 4   # a primeira família do lote do site (credencial nº 1)
npm run relayer:submit -- .secrets/claims/campanha-4-<prefixo da família 43>.json
npm run site:credentials:v3 -- --spent .secrets/claims/campanha-4-<prefixo da família 43>.json --hash <hash da transação desse saque>
# troque os três IDs de CONTRACTS em web/src/config.ts pelos do seu caatinga.artifacts.json
npm run site:e2e                                    # saque real com os módulos do site e as cinco fraudes (gasta uma credencial)
npm run site:dev                                    # o site, em http://localhost:5173/mandacaru/
```

O `site:credentials:v3` grava as 100 credenciais do seu cadastro e o pacote do saque já feito (usado na fraude do saque repetido) e confere tudo contra o contrato. As listas de transações do cadastro e das campanhas que o site mostra em "Confira você mesmo" (`REGISTRY_TXS`, `CAMPAIGN_TXS` e `FAILED_TXS`, no mesmo arquivo) continuam sendo as nossas até você trocá-las pelas suas.

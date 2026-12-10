# Código de terceiros

## Poseidon255 em Circom (BLS12-381)

- Arquivos: `circuits/claim/poseidon255.circom`, `circuits/claim/poseidon255_constants.circom`
- Origem: [ymcrcat/soroban-privacy-pools](https://github.com/ymcrcat/soroban-privacy-pools), pasta `circuits/`, commit `4112bf965e94d826ae0e9f519338b0e491b98d8b` (2026-02-20)
- Licença: MIT, "Copyright (c) 2024" (texto completo no fim deste arquivo)
- Alterações: nenhuma. Os arquivos são cópias byte a byte:

| Arquivo | SHA-256 |
|---|---|
| `poseidon255.circom` | `4efc667cc1d0091824eb0525cb0a19783639dfcdb57132aa5de3325bec2d0899` |
| `poseidon255_constants.circom` | `77aa69beaffe8686bae8cc022bc414203a81879c3aeac83247b8e94fa6657396` |

Por que confiar neles: as constantes foram geradas para o campo escalar do BLS12-381
(`0x73eda753...00000001`, conforme o cabeçalho do arquivo de constantes), e o teste
`tests/lib/poseidon.test.ts` confere o circuito contra vetores calculados pela
implementação oficial da Stellar, `soroban-poseidon` 27.0.0 (gerados por
`tools/poseidon-vectors`, salvos em `tests/vectors/poseidon.json`).

Por que ficam dentro de `circuits/claim/`: o Caatinga 3.14.1 só considera, no hash do
circuito, os includes que estão na pasta do próprio circuito (issue #332 do Caatinga).

## Token SEP-41 (BRLt)

- Arquivos: `contracts/token/src/{admin,allowance,balance,metadata,storage_types}.rs` (cópias sem alteração), `contracts/token/src/contract.rs` (alterado, com aviso no topo) e `contracts/token/src/lib.rs` (alterado; o aviso de alteração dele fica aqui, e não no arquivo, para não mexer no código-fonte do token implantado, que o `check:wasm` confere byte a byte contra a testnet)
- Origem: [stellar/soroban-examples](https://github.com/stellar/soroban-examples), pasta `token/`, commit `a9a06d13ae5f3c479b045f64f909e54cb01aaa27` (2026-11-26)
- Licença: Apache-2.0, cópia em `contracts/token/LICENSE-APACHE-2.0`
- Alterações em `contract.rs`: construtor só com `admin` (nome "Real de Teste", símbolo "BRLt" e 7 casas decimais fixos no código), sem `set_admin` e sem o leitor de allowance de teste, evento `Approve` no formato do `soroban-token-sdk` 27.0.6 (`expiration_ledger`), dependências fixadas no `soroban-sdk` 27.0.6. Alteração em `lib.rs`: reexporta `Token`, além de `TokenClient`; os módulos são os do original. Os testes em `contracts/token/src/test.rs` são nossos.

## Verificador Groth16 (template do Caatinga)

- Arquivos: `contracts/verifier/src/lib.rs` e `contracts/verifier/src/test.rs`
- Origem: scaffold `zk-verifier` do `@caatinga/core` 3.14.1 (`scaffolds/zk-verifier/src/`), criado pelo `ctg zk init --minimal`
- Licença: MIT, "Copyright (c) Caatinga contributors" (texto completo no fim deste arquivo)
- Alterações na v1: nenhuma. SHA-256 iguais aos do scaffold: `lib.rs` `0568751905f815c06c813ca9515816636711139bc012f2648e3e0e4b7895d12d`, `test.rs` `7c6d71ff151c472bf1617536ab60b0efa825fa93cdbd9e53065b5fd82f7431d0`. O `contracts/verifier/src/vk.rs` foi gerado pelo `ctg zk build claim --embed-vk` a partir da nossa chave.
- Alterações na v2 (commit `84669c1`): tiramos de `lib.rs` o construtor, o `DataKey`, as funções `admin` e `upgrade` e o erro `AdminNotSet`, para que ninguém troque o verificador depois do deploy; a verificação ficou como no scaffold. Em `test.rs`, os testes de admin e de upgrade deram lugar a `verifier_has_no_admin_and_cannot_be_upgraded`, e o teste de verificação do scaffold continua, com o contrato registrado sem admin.
- Revisão de 7/12 (commit `91821fd`): o teste de admin passa a ler as exportações do WASM compilado (`exported_functions`, sobre o mesmo `verifier.wasm` que o `check:wasm` confere).
- Alterações na v3 (commit `9838159`): três testes com a prova real da v3 (`embedded_vk_accepts_real_v3_proof_with_five_public_signals`, `embedded_vk_rejects_v3_proof_with_any_public_signal_changed` e `embedded_vk_rejects_v3_proof_with_four_public_signals`) e o `include!` de `contracts/verifier/src/test_fixtures.rs`, gerado por `scripts/export-fixtures.ts`.

## Poseidon no contrato aid (`soroban-poseidon`)

- Crate: [`soroban-poseidon`](https://github.com/stellar/rs-soroban-poseidon) 27.0.0, da Stellar Development Foundation, dependência do contrato `aid` pelo crates.io (não copiado para o repositório; versão travada no `Cargo.lock`)
- Licença: Apache-2.0 (o mesmo texto de `contracts/token/LICENSE-APACHE-2.0`)
- Uso: `PoseidonSponge::<3, Bls12381Fr>`, que chama a permutação Poseidon do host (feature `hazmat-crypto` do `soroban-sdk`), para os hashes da árvore Merkle que o contrato monta. A mesma versão já gerava os vetores de teste (`tools/poseidon-vectors`).

## Árvore Merkle incremental do contrato

- Arquivo: `contracts/aid/src/tree.rs`
- Código nosso. O desenho (uma fronteira com um nó por nível, cerca de um hash por folha inserida) é o da árvore incremental do Tornado Cash e do Semaphore; nenhum código foi copiado. Os 17 valores de subárvore vazia foram gerados pelos nossos scripts (`scripts/lib/tree.ts`) e são conferidos no teste `zeros_are_the_poseidon_hashes_of_empty_subtrees`.

## Decomposição em bits

- Arquivo: `circuits/claim/bits.circom`
- O template `Num2Bits` segue o padrão do `Num2Bits` do [circomlib](https://github.com/iden3/circomlib) (iden3, GPL-3.0): um sinal por bit, a restrição `b * (b - 1) === 0` e a soma ponderada igual à entrada. É a forma canônica dessa restrição, e o nosso arquivo tem a mesma construção, linha por linha, com o mesmo nome de template e os mesmos nomes de sinais (`in`, `out`); só os comentários e os nomes das variáveis locais são próprios. Registramos aqui a origem do padrão.

## Critérios da campanha no circuito (v3)

- Arquivo: `circuits/claim/criteria.circom`
- Código nosso. `AssertInList` (o produto das diferenças é zero) e `AssertLessEqThan` (a diferença cabe em n bits, com as duas entradas já limitadas a n bits pelo `Num2Bits` acima) são construções conhecidas, escritas aqui sem copiar código. O circomlib faz a mesma comparação no `LessThan`/`LessEqThan` com `Num2Bits(n + 1)`; não o trouxemos. A árvore de 8 folhas (`ListRoot`) usa o `Poseidon255` listado no início deste arquivo.

## Bibliotecas empacotadas no site (`web/`)

O `npm run site:build` junta no pacote publicado no GitHub Pages, sem alterar, código das bibliotecas abaixo e das dependências delas (versões travadas no `package-lock.json`; os textos das licenças estão em `node_modules/<pacote>/` depois do `npm ci`). O próprio site publica os avisos e os textos das licenças em [`web/public/licencas.txt`](web/public/licencas.txt), servido em <https://otavioturatti.github.io/mandacaru/licencas.txt> e ligado no rodapé da página, em português e inglês: o texto integral da GPL-3.0, o da Apache-2.0 e os avisos das demais licenças do pacote. A lista de pacotes desse arquivo vem do `build.license` do Vite, que não enxerga o código já embutido no build de navegador do `snarkjs` nem os módulos que o `ffjavascript` importa; por isso as bibliotecas da iden3 que entram por esses dois caminhos (`fastfile`, `@iden3/binfileutils`, `r1csfile` e `@iden3/bigarray`, embutidas no `snarkjs`; `wasmcurves` e `wasmbuilder`, importadas pelo `ffjavascript`; todas GPL-3.0) estão citadas à mão no mesmo arquivo. As dependências têm licenças MIT, Apache-2.0, BSD ou ISC, salvo as GPL-3.0 da última linha.

| Pacote | Licença | Para quê |
|---|---|---|
| `@stellar/stellar-sdk` | Apache-2.0 | RPC, cliente do contrato, chaves e assinatura |
| `buffer` | MIT | `Buffer` no navegador, para os argumentos do `claim` |
| `circom_runtime` | Apache-2.0 | roda o witness do circuito `hash2` (o Poseidon do navegador) |
| `@caatinga/zk` (`/browser`) | MIT | `serializeProof`, os bytes da prova no formato do verifier |
| `snarkjs` e as bibliotecas da iden3 que ele usa (`ffjavascript`, `wasmcurves`, `wasmbuilder`, `fastfile`, `@iden3/binfileutils`, `r1csfile`, `@iden3/bigarray`) | GPL-3.0 | a prova Groth16 no navegador (carregada só na primeira prova); no `licencas.txt`, o `snarkjs` e o `ffjavascript` vêm da lista do Vite, e as outras (embutidas no build de navegador do `snarkjs` ou importadas pelo `ffjavascript`) estão citadas à mão |

Como o pacote do site inclui código GPL-3.0, o pacote publicado, como um todo, segue os termos da GPL-3.0: ele leva uma cópia da licença (`licencas.txt`, acima), e o código-fonte correspondente é este repositório, citado no mesmo arquivo e no rodapé do site. O MIT do nosso código é compatível com ela. Os scripts de linha de comando usam o `snarkjs` como dependência e não redistribuem nada dele.

## Fontes do site (`web/`)

O site usa três famílias de fontes, todas sob a SIL Open Font License 1.1 (OFL-1.1), instaladas pelos pacotes do Fontsource (dependências de desenvolvimento, versões travadas no `package-lock.json`). O `npm run site:build` copia os arquivos `woff2` e `woff` do subconjunto latino para o pacote publicado, sem alterar; nada é carregado de CDN. O texto completo da licença está em `node_modules/@fontsource/<pacote>/LICENSE` depois do `npm ci`.

| Fonte | Pacote | Autores | Uso no site |
|---|---|---|---|
| Gloock | `@fontsource/gloock` 5.3.1 | The Gloock Project Authors ([duartp/gloock](https://github.com/duartp/gloock)) | títulos |
| Atkinson Hyperlegible Next | `@fontsource/atkinson-hyperlegible-next` 5.3.1 | The Atkinson Hyperlegible Next Project Authors ([googlefonts/atkinson-hyperlegible-next](https://github.com/googlefonts/atkinson-hyperlegible-next)) | texto |
| Atkinson Hyperlegible Mono | `@fontsource/atkinson-hyperlegible-mono` 5.3.1 | The Atkinson Hyperlegible Mono Project Authors ([googlefonts/atkinson-hyperlegible-next-mono](https://github.com/googlefonts/atkinson-hyperlegible-next-mono)) | hashes e endereços |

A OFL permite empacotar e redistribuir as fontes junto com o site; os nomes das fontes não foram alterados.

## Textos das licenças MIT

### ymcrcat/soroban-privacy-pools

```text
MIT License

Copyright (c) 2024

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### Caatinga

```text
MIT License

Copyright (c) Caatinga contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

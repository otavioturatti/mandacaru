# circomspect no CI: os 45 achados e por que cada um fica

O job `circomspect` do CI (`.github/workflows/ci.yml`) roda o circomspect 0.9.0 (Trail of Bits) com a curva do circuito sobre os templates próprios, os quatro arquivos abaixo, e compara o resumo da saída com [`tests/circuit/circomspect/esperado.txt`](../../../tests/circuit/circomspect/esperado.txt):

```
circomspect -c BLS12_381 -l INFO -s achados.sarif \
  circuits/claim/main.circom circuits/claim/criteria.circom \
  circuits/claim/merkle_proof.circom circuits/claim/bits.circom
```

O `poseidon255.circom` e o arquivo de constantes são de terceiros ([`THIRD_PARTY.md`](../../../THIRD_PARTY.md)) e ficam de fora; o circomspect só analisa os templates dos arquivos passados na linha de comando, não os dos incluídos. Os templates analisados são sete: `AidClaim`, `AssertInList`, `AssertLessEqThan`, `CriteriaHash`, `ListRoot`, `MerkleProof` e `Num2Bits`.

O resumo vem do SARIF, não do texto: o circomspect 0.9.0 analisa os templates numa ordem diferente a cada execução, e o texto não serve para comparar com um arquivo versionado. O script [`tests/circuit/circomspect/check.sh`](../../../tests/circuit/circomspect/check.sh) (`npm run circuit:circomspect`) falha se um achado aparecer, sumir ou mudar de linha, e também se o local de algum achado (`arquivo:linha:coluna`) não estiver nesta página. Saída em texto de uma rodada: [`circomspect-ci.log`](circomspect-ci.log).

Resultado: 45 achados, 2 avisos (`warning`) e 43 notas (`note`), os mesmos da rodada manual de [`circomspect-v3.log`](circomspect-v3.log), sem o Poseidon.

## Os 2 avisos

| Local | Regra | O que diz | Por que fica |
|---|---|---|---|
| `circuits/claim/bits.circom:12:9` | CS0005 | `out[i] <-- (in >> i) & 1` não restringe `out[i]` | É o padrão do `Num2Bits` do circomlib: o `<--` só calcula o bit, e duas restrições o prendem logo depois, a booleana `out[i] * (out[i] - 1) === 0` (linha 13) e a soma ponderada `acc === in` (linha 17). O Picus prova que os bits são únicos dada a entrada (`num2bits_16`, `num2bits_32` e o circuito inteiro, em [`picus-v3.log`](picus-v3.log)), e os mutantes sem a booleana ou sem a soma dão "sub-restrito". O `tests/circuit/r1cs.test.ts` confere que as 112 booleanas existem e que um bit fora de {0, 1} viola uma delas. |
| `circuits/claim/main.circom:100:5` | CS0017 | o intermediário `recipientSq` aparece numa restrição só | Proposital: `recipientSq <== recipientHash * recipientHash` existe só para que o sinal público `recipientHash` entre numa restrição (o padrão do Tornado Cash; o setup do snarkjs já acrescenta uma restrição por sinal público, e esta garante o mesmo sem depender disso). O próprio `recipientSq` é único, porque é o quadrado de uma entrada; o Picus confirma, no circuito inteiro, que todo sinal é único dadas as entradas. |

## As 43 notas

### Aritmética e comparação de valores de compilação (33 notas)

CS0003 ("comparação com elementos maiores que p/2") e CS0004 ("aritmética de campo pode estourar") sobre `var` e parâmetros de template: contadores de laço, índices de vetor, tamanhos de vetor, o `1 << levels` e o `assert(n <= 252)`. O compilador calcula esses valores antes de gerar as restrições, e eles são inteiros pequenos (no máximo 2^32, o peso depois da última volta do `Num2Bits(32)`; o resto não passa de 32), longe de p/2. Nenhum deles é sinal nem aparece no R1CS como incógnita.

| Arquivo | Locais | O que é |
|---|---|---|
| `bits.circom` | `circuits/claim/bits.circom:11:21`, `circuits/claim/bits.circom:11:28` | `i < n` e `i++` do laço |
| `bits.circom` | `circuits/claim/bits.circom:15:9` | `weight += weight`, o peso de cada bit, de 1 a 2^n |
| `criteria.circom` | `circuits/claim/criteria.circom:17:21`, `circuits/claim/criteria.circom:17:28` | laço do `AssertInList` |
| `criteria.circom` | `circuits/claim/criteria.circom:20:10` | índice `n - 1` de `prod[n - 1] === 0` |
| `criteria.circom` | `circuits/claim/criteria.circom:30:12` | `assert(n <= 252)`, conferido na compilação |
| `criteria.circom` | `circuits/claim/criteria.circom:40:13` | `var n = 1 << levels` (8 folhas) |
| `criteria.circom` | `circuits/claim/criteria.circom:44:17` | tamanho `n - 1` do vetor de componentes |
| `criteria.circom` | `circuits/claim/criteria.circom:45:21`, `circuits/claim/criteria.circom:45:25`, `circuits/claim/criteria.circom:45:32` | primeiro laço do `ListRoot` (`i < n / 2`, `n / 2`, `i++`) |
| `criteria.circom` | `circuits/claim/criteria.circom:47:31`, `circuits/claim/criteria.circom:48:31` | índices `2 * i` e `2 * i + 1` das folhas |
| `criteria.circom` | `circuits/claim/criteria.circom:50:18`, `circuits/claim/criteria.circom:50:25`, `circuits/claim/criteria.circom:50:29`, `circuits/claim/criteria.circom:50:36` | segundo laço do `ListRoot` (`n / 2`, `i < n - 1`, `n - 1`, `i++`) |
| `criteria.circom` | `circuits/claim/criteria.circom:52:26`, `circuits/claim/criteria.circom:53:26` | índices `2 * (i - n / 2)` e `+ 1` dos filhos |
| `criteria.circom` | `circuits/claim/criteria.circom:55:16` | índice `n - 2` da raiz |
| `criteria.circom` | `circuits/claim/criteria.circom:66:21`, `circuits/claim/criteria.circom:66:28` | laço do `CriteriaHash` |
| `main.circom` | `circuits/claim/main.circom:59:21`, `circuits/claim/main.circom:59:32` | laço dos irmãos do caminho |
| `main.circom` | `circuits/claim/main.circom:72:21`, `circuits/claim/main.circom:72:38` | laço dos municípios para o `CriteriaHash` |
| `main.circom` | `circuits/claim/main.circom:81:21`, `circuits/claim/main.circom:81:38` | laço dos municípios para o `AssertInList` |
| `merkle_proof.circom` | `circuits/claim/merkle_proof.circom:20:16` | tamanho `depth + 1` do vetor `cur` |
| `merkle_proof.circom` | `circuits/claim/merkle_proof.circom:23:21`, `circuits/claim/merkle_proof.circom:23:32` | laço dos níveis |
| `merkle_proof.circom` | `circuits/claim/merkle_proof.circom:29:13` | índice `i + 1` |

### Aritmética de campo nas restrições, de propósito (9 notas)

CS0004 sobre expressões com sinais. As restrições do circuito são equações no corpo finito por definição; o que importa é que cada equação diga o que se quer dizer no corpo, e não nos inteiros.

| Local | Expressão | Por que está certo no corpo |
|---|---|---|
| `circuits/claim/bits.circom:13:9` | `out[i] * (out[i] - 1) === 0` | No corpo primo não há divisores de zero: o produto é zero só se `out[i]` for 0 ou 1. |
| `circuits/claim/bits.circom:14:9` | `acc += out[i] * weight` (a soma de `acc === in`) | Com bits em {0, 1}, a soma vai de 0 a 2^n - 1, menor que r para n até 254 (r > 2^254 no BLS12-381): não dá a volta, e a decomposição é única. O Picus prova isso para n = 16, 32 e 254. |
| `circuits/claim/criteria.circom:16:17` | `value - list[0]` | O primeiro fator do produto. A diferença é zero no corpo só se `value == list[0]`. |
| `circuits/claim/criteria.circom:18:21` | `prod[i - 1] * (value - list[i])` | O produto das diferenças é zero só se algum fator for zero (sem divisores de zero), ou seja, se `value` for um dos itens da lista. |
| `circuits/claim/criteria.circom:34:17` | `in[1] - in[0]` | A diferença dá a volta no corpo quando `in[0] > in[1]`, e é isso que a faixa pega: com as duas entradas em [0, 2^n), a volta dá um valor maior ou igual a r - 2^n + 1, que não cabe em n bits (comentário nas linhas 23 a 28 de `criteria.circom`). As duas faixas vêm do `main.circom` (linhas 87 a 90). Essa propriedade não é de unicidade e o Picus não a vê (mutante `sem_faixa_da_renda` em [`picus-v3.log`](picus-v3.log)); quem a cobre são os testes de witness (renda e renda máxima fora de 32 bits, renda "negativa") e do R1CS (as 32 booleanas da diferença). |
| `circuits/claim/main.circom:101:21` | `recipientHash * recipientHash` | O valor do quadrado não importa; a restrição só existe para prender o sinal público (ver o aviso CS0017 acima). |
| `circuits/claim/merkle_proof.circom:25:21` | `bits.out[i] * (siblings[i] - cur[i])` | Com o bit em {0, 1}, `swap` é 0 ou exatamente `siblings[i] - cur[i]`. |
| `circuits/claim/merkle_proof.circom:27:30` | `cur[i] + swap[i]` | Esquerda: `cur[i]` (bit 0) ou `siblings[i]` (bit 1), identidade exata no corpo. |
| `circuits/claim/merkle_proof.circom:28:30` | `siblings[i] - swap[i]` | Direita: `siblings[i]` (bit 0) ou `cur[i]` (bit 1), idem. |

### Cálculo do witness fora das restrições (1 nota)

| Local | Expressão | Por que fica |
|---|---|---|
| `circuits/claim/bits.circom:12:21` | `in >> i`, dentro de `out[i] <-- (in >> i) & 1` | É a dica que o gerador de witness usa para calcular os bits, sobre o inteiro que representa `in`. Para `in` menor que 2^n dá os bits certos; para qualquer outro valor, a dica só faz o witness honesto falhar nas restrições das linhas 13 e 17, nunca aceita uma prova falsa. É o mesmo `<--` do aviso CS0005. |

## Quando a saída mudar

Uma mudança no circuito que mexa em linha ou coluna de um achado faz o job falhar, mesmo que só um comentário tenha mudado: é de propósito, para que alguém olhe. Para atualizar, rode `ATUALIZAR=1 npm run circuit:circomspect` (com o circomspect 0.9.0 no `PATH` ou em `CIRCOMSPECT`), revise o diff do `esperado.txt` e acerte os locais nesta página; achado novo precisa de linha nova, com a justificativa.

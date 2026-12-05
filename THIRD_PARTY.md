# Código de terceiros

## Poseidon255 em Circom (BLS12-381)

- Arquivos: `circuits/claim/poseidon255.circom`, `circuits/claim/poseidon255_constants.circom`
- Origem: [ymcrcat/soroban-privacy-pools](https://github.com/ymcrcat/soroban-privacy-pools), pasta `circuits/`, commit `4112bf965e94d826ae0e9f519338b0e491b98d8b` (2026-02-20)
- Licença: MIT, "Copyright (c) 2024" (texto completo no repositório de origem)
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

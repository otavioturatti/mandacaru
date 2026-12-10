// Parte pura de commitments.ts, sem dependência do Node: usada pelos scripts e pelo site (web/).
import { MAX_ENROLLED, PAGE_SIZE } from "../aid-types.ts";

/**
 * Junta a lista de compromissos publicada em páginas de 256, na ordem das folhas,
 * até a primeira página incompleta ou até a capacidade do contrato (256 páginas),
 * para que uma RPC com defeito não prenda a leitura num laço sem fim.
 */
export async function readCommitments(fetchPage: (page: number) => Promise<bigint[]>): Promise<bigint[]> {
  const all: bigint[] = [];
  for (let page = 0; ; page++) {
    const items = (await fetchPage(page)).map((c) => BigInt(c));
    if (items.length > PAGE_SIZE) {
      throw new Error(`a página ${page} veio com ${items.length} compromissos; o contrato guarda no máximo ${PAGE_SIZE}`);
    }
    all.push(...items);
    if (items.length < PAGE_SIZE || all.length === MAX_ENROLLED) return all;
  }
}

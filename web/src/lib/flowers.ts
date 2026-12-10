// As flores do campo: cada família do cadastro único vira uma flor de mandacaru desenhada
// a partir da folha que o órgão publicou. Os bytes da folha escolhem pequenas
// variações (pétalas, giro, tamanho, deslocamento), para que todas sejam diferentes sem
// que nenhuma se destaque. Nada aqui depende de segredo: a folha é pública.

export type FlowerTraits = {
  /** Pétalas de cada anel. */
  petals: number;
  /** Giro em graus, dentro do intervalo entre duas pétalas. */
  rotation: number;
  /** Escala da flor (1 = a maior). */
  scale: number;
  /** Deslocamento dentro da célula, em unidades do campo (célula de 40). */
  jx: number;
  jy: number;
};

export const PETAL_COUNTS = [11, 12, 13, 14, 15] as const;
export const CELL = 40;
export const COLUMNS = 10;
export const JITTER = 6;

const byteOf = (c: bigint, k: number) => Number((c >> BigInt(8 * k)) & 0xffn);
const round1 = (x: number) => Math.round(x * 10) / 10;

export function flowerTraits(commitment: bigint): FlowerTraits {
  const petals = PETAL_COUNTS[byteOf(commitment, 0) % PETAL_COUNTS.length];
  return {
    petals,
    rotation: round1((byteOf(commitment, 1) / 256) * (360 / petals)),
    scale: round1((0.84 + (byteOf(commitment, 2) / 255) * 0.16) * 100) / 100,
    jx: round1(((byteOf(commitment, 3) / 255) * 2 - 1) * JITTER),
    jy: round1(((byteOf(commitment, 4) / 255) * 2 - 1) * JITTER),
  };
}

/** Colunas do campo para `count` flores: o mais perto de um quadrado, nunca menos de 10. */
export const columnsFor = (count: number) => Math.max(COLUMNS, Math.ceil(Math.sqrt(count)));

/** Centro da célula da flor `index` (ordem do cadastro publicado), em linhas de `columns`. */
export function cellCenter(index: number, columns = COLUMNS): { x: number; y: number } {
  return {
    x: CELL / 2 + (index % columns) * CELL,
    y: CELL / 2 + Math.floor(index / columns) * CELL,
  };
}

/** Altura do campo para `count` flores em linhas de `columns`. */
export const fieldHeight = (count: number, columns = COLUMNS) => Math.max(1, Math.ceil(count / columns)) * CELL;

// As flores do campo: cada família da campanha vira uma flor de mandacaru desenhada a
// partir do compromisso que ela publicou. Os bytes do compromisso escolhem pequenas
// variações (pétalas, giro, tamanho, deslocamento), para que todas sejam diferentes sem
// que nenhuma se destaque. Nada aqui depende de segredo: o compromisso é público.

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

/** Centro da célula da flor `index` (ordem da lista publicada), em linhas de 10. */
export function cellCenter(index: number): { x: number; y: number } {
  return {
    x: CELL / 2 + (index % COLUMNS) * CELL,
    y: CELL / 2 + Math.floor(index / COLUMNS) * CELL,
  };
}

/** Altura do campo para `count` flores. */
export const fieldHeight = (count: number) => Math.max(1, Math.ceil(count / COLUMNS)) * CELL;

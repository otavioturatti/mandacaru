/**
 * Valor de `--nome valor` na linha de comando, ou `undefined` se a flag não veio.
 * Flag presente sem valor (no fim da linha ou seguida de outra `--flag`) é erro, para
 * não cair em silêncio no valor padrão.
 */
export function flag(name: string, argv: string[] = process.argv): string | undefined {
  const i = argv.indexOf(`--${name}`);
  if (i < 0) return undefined;
  const value = argv[i + 1];
  if (value === undefined || value.startsWith("--")) throw new Error(`--${name} precisa de um valor`);
  return value;
}

/** `--nome N` como inteiro não negativo, com valor padrão. */
export function intFlag(name: string, fallback: number, argv: string[] = process.argv): number {
  const raw = flag(name, argv);
  if (raw === undefined) return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0) throw new Error(`--${name} precisa ser um inteiro não negativo, recebeu "${raw}"`);
  return n;
}

/** `--nome N` como inteiro positivo (1 ou mais), com valor padrão. */
export function positiveIntFlag(name: string, fallback: number, argv: string[] = process.argv): number {
  const n = intFlag(name, fallback, argv);
  if (n < 1) throw new Error(`--${name} precisa ser um inteiro positivo, recebeu "${n}"`);
  return n;
}

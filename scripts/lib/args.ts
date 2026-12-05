/** Valor de `--nome valor` na linha de comando, se houver. */
export function flag(name: string, argv: string[] = process.argv): string | undefined {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : undefined;
}

/** `--nome N` como inteiro não negativo, com valor padrão. */
export function intFlag(name: string, fallback: number, argv: string[] = process.argv): number {
  const raw = flag(name, argv);
  if (raw === undefined) return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0) throw new Error(`--${name} precisa ser um inteiro não negativo, recebeu "${raw}"`);
  return n;
}

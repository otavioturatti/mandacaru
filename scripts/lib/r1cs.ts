import { readFileSync } from "node:fs";

/** Combinação linear: fio do witness -> coeficiente (o fio 0 é a constante 1). */
export type LC = Map<number, bigint>;

export type R1cs = {
  prime: bigint;
  nWires: number;
  nPubOut: number;
  nPubIn: number;
  nPrvIn: number;
  /** Cada restrição é A · B = C sobre o campo. */
  constraints: [LC, LC, LC][];
};

const le = (bytes: Uint8Array): bigint => {
  let x = 0n;
  for (let i = bytes.length - 1; i >= 0; i--) x = (x << 8n) | BigInt(bytes[i]);
  return x;
};

/** Lê um .r1cs do circom (formato binário da iden3, versão 1: cabeçalho e restrições). */
export function readR1cs(path: string): R1cs {
  const buf = readFileSync(path);
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (buf.subarray(0, 4).toString("latin1") !== "r1cs") throw new Error(`${path} não é um arquivo r1cs`);
  const nSections = view.getUint32(8, true);
  let offset = 12;
  let header: Omit<R1cs, "constraints"> & { n8: number; nConstraints: number } | undefined;
  let constraintsAt = -1;
  for (let s = 0; s < nSections; s++) {
    const type = view.getUint32(offset, true);
    const size = Number(view.getBigUint64(offset + 4, true));
    const start = offset + 12;
    if (type === 1) {
      const n8 = view.getUint32(start, true);
      const p = start + 4 + n8;
      header = {
        n8,
        prime: le(buf.subarray(start + 4, p)),
        nWires: view.getUint32(p, true),
        nPubOut: view.getUint32(p + 4, true),
        nPubIn: view.getUint32(p + 8, true),
        nPrvIn: view.getUint32(p + 12, true),
        nConstraints: view.getUint32(p + 24, true),
      };
    } else if (type === 2) {
      constraintsAt = start;
    }
    offset = start + size;
  }
  if (!header || constraintsAt < 0) throw new Error(`${path}: faltam as seções de cabeçalho ou de restrições`);

  const { n8, nConstraints, ...rest } = header;
  let pos = constraintsAt;
  const readLC = (): LC => {
    const lc: LC = new Map();
    const nTerms = view.getUint32(pos, true);
    pos += 4;
    for (let t = 0; t < nTerms; t++) {
      const wire = view.getUint32(pos, true);
      lc.set(wire, le(buf.subarray(pos + 4, pos + 4 + n8)));
      pos += 4 + n8;
    }
    return lc;
  };
  const constraints: [LC, LC, LC][] = [];
  for (let c = 0; c < nConstraints; c++) constraints.push([readLC(), readLC(), readLC()]);
  return { ...rest, constraints };
}

/** Lê o .sym do circom: nome do sinal -> fio no witness (sinais eliminados pelo otimizador ficam de fora). */
export function readSym(path: string): Map<string, number> {
  const map = new Map<string, number>();
  for (const line of readFileSync(path, "utf8").trim().split("\n")) {
    const [, wire, , name] = line.split(",");
    if (Number(wire) >= 0) map.set(name, Number(wire));
  }
  return map;
}

const mod = (x: bigint, p: bigint) => ((x % p) + p) % p;

function inv(x: bigint, p: bigint): bigint {
  let [a, b, u, v] = [mod(x, p), p, 1n, 0n];
  while (b !== 0n) {
    const q = a / b;
    [a, b, u, v] = [b, a - q * b, v, u - q * v];
  }
  if (a !== 1n) throw new Error("sem inverso");
  return mod(u, p);
}

function evalLC(lc: LC, w: bigint[], p: bigint): bigint {
  let acc = 0n;
  for (const [wire, coef] of lc) acc += coef * w[wire];
  return mod(acc, p);
}

/** Índices das restrições que o witness não satisfaz. */
export function unsatisfied(r1cs: R1cs, w: bigint[]): number[] {
  const p = r1cs.prime;
  const bad: number[] = [];
  r1cs.constraints.forEach(([a, b, c], i) => {
    if (mod(evalLC(a, w, p) * evalLC(b, w, p) - evalLC(c, w, p), p) !== 0n) bad.push(i);
  });
  return bad;
}

/**
 * Restrições "binárias": C vazio e B proporcional a A a menos da constante, ou seja,
 * (αL + β)(γL + δ) = 0 para uma mesma forma linear L, com duas raízes distintas.
 * Elas forçam L a um conjunto de dois valores; é a forma da booleana b·(b − 1) = 0,
 * inclusive quando o otimizador substitui o bit por uma combinação de outros fios.
 */
export function booleanConstraints(r1cs: R1cs): number[] {
  const p = r1cs.prime;
  const out: number[] = [];
  r1cs.constraints.forEach(([a, b, c], i) => {
    if (c.size !== 0) return;
    const aw = [...a.keys()].filter((k) => k !== 0);
    const bw = [...b.keys()].filter((k) => k !== 0);
    if (aw.length === 0 || aw.length !== bw.length || !aw.every((k) => b.has(k))) return;
    const lambda = mod(b.get(aw[0])! * inv(a.get(aw[0])!, p), p);
    if (!aw.every((k) => mod(b.get(k)! - lambda * a.get(k)!, p) === 0n)) return;
    // Raízes em L = forma de A sem constante: A = L + a0 e B = λL + b0. Distintas se b0 != λ·a0.
    const a0 = a.get(0) ?? 0n;
    const b0 = b.get(0) ?? 0n;
    if (mod(b0 - lambda * a0, p) !== 0n) out.push(i);
  });
  return out;
}

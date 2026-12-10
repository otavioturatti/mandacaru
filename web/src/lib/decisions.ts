// Decisões do site separadas do DOM e da rede, para serem testadas: qual explicação mostrar
// para o erro que o contrato devolveu numa fraude, quando descartar a prova de controle,
// qual credencial sortear e como ler o pacote do saque já feito.
import type { ClaimPackage } from "../../../scripts/lib/shared/claim.ts";

export type AttackId = "replay" | "swap" | "forged" | "cross";

/** O erro que cada fraude espera do contrato: AlreadyClaimed (#7) no replay, InvalidProof (#8) nas outras. */
export const EXPECTED_CODE: Record<AttackId, number> = { replay: 7, swap: 8, forged: 8, cross: 8 };

/**
 * Qual explicação acompanha a recusa. "expected" é a explicação fixa da fraude; as outras
 * dizem o que de fato barrou o saque. O claim confere, nesta ordem: campanha fechada (#2),
 * prazo (#15), teto (#16), saldo (#17), nullifier fora do campo (#5), nullifier gasto (#7)
 * e só então a prova (#8). Por isso um #7 numa fraude que esperava #8 quer dizer que a
 * credencial da prova de controle foi sacada enquanto isso.
 */
export type WhyKind = "expected" | "controlSpent" | "closed" | "windowOver" | "allClaimed" | "funds" | "other";

const BY_CODE: Record<number, WhyKind> = { 2: "closed", 15: "windowOver", 16: "allClaimed", 17: "funds" };

export function whyKind(id: AttackId, code: number): WhyKind {
  if (code === EXPECTED_CODE[id]) return "expected";
  if (code === 7) return "controlSpent";
  return BY_CODE[code] ?? "other";
}

type Sim = { accepted: boolean; code?: number };

/**
 * A prova de controle (uma prova válida, não enviada, de outra credencial) não serve mais
 * se o controle deixou de ser aceito ou se a fraude bateu no nullifier já gasto: a
 * credencial dela sacou. Aí o site a descarta, e a próxima fraude gera outra.
 */
export function controlIsStale(id: AttackId, outcome: { control?: Sim; attack: Sim }): boolean {
  if (id === "replay") return false;
  if (outcome.control && !outcome.control.accepted) return true;
  return !outcome.attack.accepted && outcome.attack.code === 7;
}

/**
 * O resultado do sorteio de uma credencial livre: outra que se encaixa e não sacou; a
 * própria selecionada, quando ela é a única livre; ou nenhuma.
 */
export type Pick = { kind: "other"; number: number } | { kind: "onlySelected"; number: number } | { kind: "exhausted" };

/**
 * Sorteia, entre as credenciais `candidates` (as que se encaixam), uma livre diferente de
 * `selected`. Se não houver, confere a própria `selected` (se ela também se encaixa) antes
 * de declarar o esgotamento: a última credencial livre continua sacável.
 */
export async function pickFreeCredential(opts: {
  candidates: readonly number[];
  selected: number;
  isFree: (n: number) => Promise<boolean>;
  shuffle?: (ns: number[]) => number[];
}): Promise<Pick> {
  const others = opts.candidates.filter((n) => n !== opts.selected);
  const order = (opts.shuffle ?? shuffled)([...others]);
  for (const n of order) if (await opts.isFree(n)) return { kind: "other", number: n };
  if (opts.selected > 0 && opts.candidates.includes(opts.selected) && (await opts.isFree(opts.selected))) {
    return { kind: "onlySelected", number: opts.selected };
  }
  return { kind: "exhausted" };
}

function shuffled(ns: number[]): number[] {
  for (let i = ns.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ns[i], ns[j]] = [ns[j], ns[i]];
  }
  return ns;
}

/**
 * O pacote do saque já feito publicado com o site (web/public/demo/v3/saque-ja-feito.json).
 * Sem pacote, não há replay; sem `hash` (gravado sem --hash), o replay roda sem o link da
 * transação.
 */
export function parseSpentPackage(json: unknown): { pkg: ClaimPackage; hash?: string } | undefined {
  if (typeof json !== "object" || json === null) return undefined;
  const o = json as { package?: unknown; hash?: unknown };
  if (typeof o.package !== "object" || o.package === null) return undefined;
  const hash = typeof o.hash === "string" && /^[0-9a-f]{64}$/i.test(o.hash) ? o.hash : undefined;
  return { pkg: o.package as ClaimPackage, hash };
}

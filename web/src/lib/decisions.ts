// Decisões do site separadas do DOM e da rede, para serem testadas: qual explicação mostrar
// para o erro que o contrato devolveu numa fraude, quando descartar a prova de controle,
// qual credencial sortear, quando ligar o modo de reserva, por onde passam as fraudes e
// como ler o pacote do saque já feito.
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

/**
 * Por que o modo de reserva (lib/reserve.ts) está ligado, ou `undefined` se está
 * desligado. Sem credencial livre ("exhausted"), ele liga sozinho e não desliga; fora
 * isso, liga se o visitante pediu, pela caixa ("chosen") ou pelo endereço ("url").
 */
export type ReserveReason = "exhausted" | "url" | "chosen";

export function reserveReason(o: { exhausted: boolean; chosen: boolean; fromUrl: boolean }): ReserveReason | undefined {
  if (o.exhausted) return "exhausted";
  if (o.chosen) return o.fromUrl ? "url" : "chosen";
  return undefined;
}

/** O endereço pede o modo de reserva: `?reserva=1` (ou `?reserva`, `=sim`, `=true`, `=yes`). */
export function reserveFromUrl(search: string): boolean {
  const v = new URLSearchParams(search).get("reserva");
  return v !== null && ["", "1", "sim", "true", "yes"].includes(v.trim().toLowerCase());
}

/** A credencial do modo de reserva: uma que já sacou, ou, se nenhuma sacou ainda, uma livre. */
export type ReservePick = { kind: "spent" | "free"; number: number } | { kind: "none" };

/**
 * Sorteia a credencial do modo de reserva entre as `candidates` (as que se encaixam): de
 * preferência uma que já sacou (o aid a recusa com AlreadyClaimed), diferente de
 * `selected`; se nenhuma outra sacou, a própria `selected`, se ela sacou; se nenhuma sacou
 * ainda, uma livre (o aid aceitaria, mas nada é enviado). `isFree` é a consulta is_spent.
 */
export async function pickReserveCredential(opts: {
  candidates: readonly number[];
  selected: number;
  isFree: (n: number) => Promise<boolean>;
  shuffle?: (ns: number[]) => number[];
}): Promise<ReservePick> {
  const others = opts.candidates.filter((n) => n !== opts.selected);
  const order = (opts.shuffle ?? shuffled)([...others]);
  let free: number | undefined;
  for (const n of order) {
    if (!(await opts.isFree(n))) return { kind: "spent", number: n };
    free ??= n;
  }
  const selectedFits = opts.selected > 0 && opts.candidates.includes(opts.selected);
  if (selectedFits && !(await opts.isFree(opts.selected))) return { kind: "spent", number: opts.selected };
  if (free !== undefined) return { kind: "free", number: free };
  if (selectedFits) return { kind: "free", number: opts.selected };
  return { kind: "none" };
}

/**
 * Por onde passam as fraudes que partem de uma prova válida (troca de carteira, prova
 * adulterada e prova de outra campanha): pelo claim do aid, com a prova de outra
 * credencial livre; ou direto pelo verifier, no modo de reserva ou quando não há outra
 * credencial livre (`free` é o resultado do sorteio da credencial livre, se houve).
 */
export function attackRoute(reserveOn: boolean, free?: Pick): "aid" | "verifier" {
  if (reserveOn) return "verifier";
  return free === undefined || free.kind === "other" ? "aid" : "verifier";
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

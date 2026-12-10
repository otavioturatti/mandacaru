import { brl } from "../../scripts/lib/shared/stellar.ts";
import type { Lang } from "./i18n.ts";

/** Valor em BRLt (7 casas): em português, o mesmo texto do `brl` dos scripts. */
export function money(units: bigint, lang: Lang): string {
  if (lang === "pt") return brl(units);
  const neg = units < 0n;
  const abs = neg ? -units : units;
  const whole = abs / 10_000_000n;
  const cents = (abs % 10_000_000n) / 100_000n;
  return `${neg ? "-" : ""}${whole.toLocaleString("en-US")}.${cents.toString().padStart(2, "0")} BRLt`;
}

/** Elemento do campo em hexadecimal com 64 dígitos. */
export const hex64 = (x: bigint) => x.toString(16).padStart(64, "0");

/** Começo e fim de um texto longo (hash, endereço), para caber na tela. */
export function middle(text: string, head = 8, tail = 6): string {
  return text.length <= head + tail + 1 ? text : `${text.slice(0, head)}…${text.slice(-tail)}`;
}

/** Instante do ledger (segundos) em data e hora UTC. */
export function utcDate(seconds: bigint, lang: Lang): string {
  const d = new Date(Number(seconds) * 1000);
  const text = d.toLocaleString(lang === "pt" ? "pt-BR" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  });
  return `${text} UTC`;
}

/** Instante do ledger (segundos) só com a data, em UTC. */
export function utcDay(seconds: bigint, lang: Lang): string {
  return new Date(Number(seconds) * 1000).toLocaleDateString(lang === "pt" ? "pt-BR" : "en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Instante do ledger (segundos) como data curta, em UTC ("8 de fev. de 2027", "8 Feb 2027"). */
export function utcShortDay(seconds: bigint, lang: Lang): string {
  return new Date(Number(seconds) * 1000).toLocaleDateString(lang === "pt" ? "pt-BR" : "en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Milissegundos em segundos, com uma casa (vírgula em português). */
export function seconds(ms: number, lang: Lang): string {
  return (ms / 1000).toLocaleString(lang === "pt" ? "pt-BR" : "en-US", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

export function integer(n: number, lang: Lang): string {
  return n.toLocaleString(lang === "pt" ? "pt-BR" : "en-US");
}

export function megabytes(bytes: number, lang: Lang): string {
  return (bytes / 1_000_000).toLocaleString(lang === "pt" ? "pt-BR" : "en-US", { maximumFractionDigits: 1 });
}

/** Renda em centavos como reais ("R$ 500,00"; em inglês, "R$ 500.00"). */
export function reais(centavos: number, lang: Lang): string {
  const value = (centavos / 100).toLocaleString(lang === "pt" ? "pt-BR" : "en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  // Espaço que não quebra: o "R$" não fica sozinho no fim da linha.
  return `R$\u00a0${value}`;
}

/** Lista com "e" (ou "and") antes do último item. */
export function listOf(items: string[], lang: Lang): string {
  return new Intl.ListFormat(lang === "pt" ? "pt-BR" : "en", { type: "conjunction" }).format(items);
}

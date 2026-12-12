// O que o site sabe dizer sobre um erro, além dos erros do contrato (ContractCallError):
// o código de um CodedError lançado pelo nosso código, ou uma falha de rede reconhecida
// pela mensagem (o stellar-sdk e o fetch não lançam erro com código). A falha de rede vira
// `rpc`; a do friendbot já vem com o código `friendbot` de lib/chain.ts.
import { CodedError } from "../../../scripts/lib/shared/coded-error.ts";

export type Classified = { code: string; params: Record<string, string | number> };

/** Mensagens de falha de rede do fetch (Chrome, Firefox, Safari, Node), do cliente HTTP do stellar-sdk e de HTTP 429/5xx. */
const NETWORK = [
  /failed to fetch/i,
  /fetch failed/i,
  /networkerror/i,
  /network error/i,
  /load failed/i,
  /timeout/i,
  /timed out/i,
  /status code (429|5\d\d)/i,
  /HTTP (429|5\d\d)/,
  /ECONN(RESET|REFUSED|ABORTED)/,
  /ETIMEDOUT|ENOTFOUND|EAI_AGAIN/,
  /socket hang up/i,
];

export const isNetworkFailure = (message: string): boolean => NETWORK.some((r) => r.test(message));

/** O código e os parâmetros do erro, ou `undefined` se não há o que traduzir. */
export function classifyError(e: unknown): Classified | undefined {
  if (e instanceof CodedError) return { code: e.code, params: e.params };
  const message = e instanceof Error ? e.message : typeof e === "string" ? e : "";
  if (message && isNetworkFailure(message)) return { code: "rpc", params: { detail: message } };
  return undefined;
}

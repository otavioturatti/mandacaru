import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { contract, Keypair, rpc } from "@stellar/stellar-sdk";

export const NETWORK = {
  name: "testnet",
  rpcUrl: "https://soroban-testnet.stellar.org",
  networkPassphrase: "Test SDF Network ; September 2015",
} as const;

export const EXPLORER = "https://stellar.expert/explorer/testnet";
export const txLink = (hash: string) => `${EXPLORER}/tx/${hash}`;

/**
 * Horário (segundos) do último ledger fechado: o relógio que o contrato usa nos prazos,
 * e não o do computador. Lido do JSON-RPC cru porque o getLatestLedger() do
 * stellar-sdk 16.0.1 não decodifica o cabeçalho dos ledgers do protocolo 30
 * (XdrReaderError: unknown StellarValueType member for value 3; item 3 do
 * docs/FRICTION_LOG.md, issue #384 do Caatinga).
 */
export async function ledgerTime(): Promise<bigint> {
  const res = await fetch(NETWORK.rpcUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getLatestLedger" }),
  });
  if (!res.ok) throw new Error(`getLatestLedger: HTTP ${res.status}`);
  return ledgerTimeFrom(await res.json());
}

/** closeTime da resposta crua do getLatestLedger. */
export function ledgerTimeFrom(body: unknown): bigint {
  const t = (body as { result?: { closeTime?: unknown } } | undefined)?.result?.closeTime;
  if (typeof t !== "string" || !/^\d+$/.test(t)) {
    throw new Error(`getLatestLedger sem closeTime válido: ${JSON.stringify(body).slice(0, 200)}`);
  }
  return BigInt(t);
}

/** Erros do contrato aid (mesmos códigos do enum AidError em contracts/aid/src/lib.rs). */
export const AID_ERRORS: Record<number, string> = {
  1: "CampaignNotFound",
  2: "CampaignClosed",
  3: "CampaignExists",
  4: "EnrollmentFrozen",
  5: "NonCanonicalNullifier",
  6: "NonCanonicalRoot",
  7: "AlreadyClaimed",
  8: "InvalidProof",
  9: "InvalidAmount",
  10: "NonCanonicalCommitment",
  11: "EnrollmentFull",
  12: "DuplicateCommitment",
  13: "NothingEnrolled",
  14: "InvalidDeadline",
  15: "ClaimWindowOver",
  16: "AllClaimed",
  17: "InsufficientFunds",
  18: "ClaimWindowOpen",
};

/** Lê `Error(Contract, #N)` de uma mensagem de erro da simulação. */
export function contractErrorFrom(message: string): { code: number; name: string } | undefined {
  const m = message.match(/Error\(Contract, #(\d+)\)/);
  if (!m) return undefined;
  const code = Number(m[1]);
  return { code, name: AID_ERRORS[code] ?? `erro #${code}` };
}

/** O contrato recusou a chamada com um erro próprio (AidError). */
export class ContractCallError extends Error {
  constructor(
    readonly method: string,
    readonly code: number,
    readonly errorName: string,
  ) {
    super(`${method} recusado pelo contrato: ${errorName} (#${code})`);
  }
}

export type ContractName = "aid" | "token" | "verifier";

/** ID do contrato na testnet, lido do caatinga.artifacts.json que o `ctg deploy` escreve. */
export function contractId(name: ContractName): string {
  const artifacts = JSON.parse(readFileSync("caatinga.artifacts.json", "utf8"));
  const id = artifacts.networks?.[NETWORK.name]?.contracts?.[name]?.contractId;
  if (!id) throw new Error(`${name} não está no caatinga.artifacts.json: rode \`npx ctg deploy --network testnet --source orgao\``);
  return id;
}

/** Nome da identidade do Stellar CLI para um papel (orgao, relayer ou doador), trocável por variável de ambiente. */
export function identity(role: "orgao" | "relayer" | "doador"): string {
  if (role === "orgao") return process.env.MANDACARU_ORGAO ?? "orgao";
  if (role === "relayer") return process.env.MANDACARU_RELAYER ?? "relayer";
  return process.env.MANDACARU_DOADOR ?? "doador";
}

/** Chave da identidade, lida na hora com `stellar keys show`. Nunca é impressa nem gravada. */
export function keypairOf(name: string): Keypair {
  const secret = execFileSync("stellar", ["keys", "show", name], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
  return Keypair.fromSecret(secret);
}

/** Cliente do contrato montado a partir da spec publicada on-chain. Sem signer, só leitura. */
export async function clientFor(name: ContractName, signer?: Keypair): Promise<contract.Client> {
  return contract.Client.from({
    contractId: contractId(name),
    rpcUrl: NETWORK.rpcUrl,
    networkPassphrase: NETWORK.networkPassphrase,
    ...(signer
      ? { publicKey: signer.publicKey(), ...contract.basicNodeSigner(signer, NETWORK.networkPassphrase) }
      : {}),
  });
}

type Assembled = contract.AssembledTransaction<unknown>;

async function assemble(client: contract.Client, method: string, args: Record<string, unknown>): Promise<Assembled> {
  const fn = (client as unknown as Record<string, (a: Record<string, unknown>) => Promise<Assembled>>)[method];
  if (typeof fn !== "function") throw new Error(`o contrato não tem o método ${method}`);
  return fn.call(client, args);
}

/** Valor da simulação; se o contrato recusou, lança ContractCallError com o nome do erro. */
function simulated<T>(method: string, tx: Assembled): T {
  const simError = (tx.simulation as { error?: string } | undefined)?.error;
  if (simError) {
    const e = contractErrorFrom(simError);
    if (e) throw new ContractCallError(method, e.code, e.name);
    throw new Error(`${method}: simulação falhou: ${simError.split("\n")[0]}`);
  }
  const r = tx.result as unknown;
  if (r && typeof r === "object" && "isErr" in r && typeof (r as { isErr: unknown }).isErr === "function") {
    const res = r as { isErr(): boolean; unwrap(): T };
    if (res.isErr()) throw new Error(`${method}: o contrato devolveu erro sem código`);
    return res.unwrap();
  }
  return r as T;
}

/** Leitura (só simulação, nada é enviado). */
export async function read<T>(client: contract.Client, method: string, args: Record<string, unknown> = {}): Promise<T> {
  return simulated<T>(method, await assemble(client, method, args));
}

/** Escrita: simula, para cedo se o contrato recusar, assina e envia. Devolve o hash da transação. */
export async function invoke<T>(
  client: contract.Client,
  method: string,
  args: Record<string, unknown> = {},
): Promise<{ result: T; hash: string }> {
  const tx = await assemble(client, method, args);
  simulated<T>(method, tx);
  const sent = await tx.signAndSend();
  const hash = sent.sendTransactionResponse?.hash ?? "";
  const status = sent.getTransactionResponse?.status;
  if (status !== rpc.Api.GetTransactionStatus.SUCCESS) {
    throw new Error(`${method}: a transação ${hash} terminou com status ${status}`);
  }
  const r = sent.result as unknown;
  const value =
    r && typeof r === "object" && "unwrap" in r && typeof (r as { unwrap: unknown }).unwrap === "function"
      ? (r as { unwrap(): T }).unwrap()
      : (r as T);
  return { result: value, hash };
}

/** Formata unidades do BRLt (7 casas) para leitura humana. */
export function brl(units: bigint): string {
  const neg = units < 0n;
  const abs = neg ? -units : units;
  const whole = abs / 10_000_000n;
  const cents = (abs % 10_000_000n) / 100_000n;
  return `${neg ? "-" : ""}${whole.toLocaleString("pt-BR")},${cents.toString().padStart(2, "0")} BRLt`;
}

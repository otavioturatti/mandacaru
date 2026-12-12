// Leituras e envios do site, pelas mesmas funções dos scripts (scripts/lib/shared/stellar.ts):
// o cliente dinâmico do stellar-sdk lê a interface do contrato na rede, simula e envia.
import { Keypair, rpc, type contract } from "@stellar/stellar-sdk";
import type { CampaignStatsV3, RegistryStats } from "../../../scripts/lib/aid-types.ts";
import { claimArgs, type ClaimArgs, type ClaimPackage } from "../../../scripts/lib/shared/claim.ts";
import { CodedError } from "../../../scripts/lib/shared/coded-error.ts";
import { readCommitments } from "../../../scripts/lib/shared/commitments.ts";
import { clientAt, ContractCallError, invoke, NETWORK, read } from "../../../scripts/lib/shared/stellar.ts";
import { CONTRACTS, FRIENDBOT_URL, SECOND_RPC } from "../config.ts";

type Readers = { aid: contract.Client; token: contract.Client };
let readers: Promise<Readers> | undefined;

/** Clientes só de leitura (sem conta, sem assinatura) do aid e do token. */
export function readersOf(): Promise<Readers> {
  readers ??= Promise.all([clientAt(CONTRACTS.aid), clientAt(CONTRACTS.token)])
    .then(([aid, token]) => ({ aid, token }))
    .catch((e) => {
      readers = undefined;
      throw e;
    });
  return readers;
}

/**
 * stats(campaign_id) da v3, com os critérios na ordem que o contrato gravou na abertura;
 * `undefined` se a campanha não existe (CampaignNotFound).
 */
export async function campaignStats(campaignId: number): Promise<CampaignStatsV3 | undefined> {
  const { aid } = await readersOf();
  try {
    return await read<CampaignStatsV3>(aid, "stats", { campaign_id: campaignId });
  } catch (e) {
    if (e instanceof ContractCallError && e.errorName === "CampaignNotFound") return undefined;
    throw e;
  }
}

/** As campanhas do aid, de 1 em diante, até a primeira que não existe. */
export async function listCampaigns(limit = 50): Promise<{ id: number; stats: CampaignStatsV3 }[]> {
  const out: { id: number; stats: CampaignStatsV3 }[] = [];
  for (let id = 1; id <= limit; id++) {
    const stats = await campaignStats(id);
    if (!stats) break;
    out.push({ id, stats });
  }
  return out;
}

/** As folhas do cadastro único, em páginas de 256 (como o leavesOf dos scripts). */
export async function leavesOf(): Promise<bigint[]> {
  const { aid } = await readersOf();
  return readCommitments((page) => read<bigint[]>(aid, "leaves", { page }));
}

/** registry_stats(): total e raiz atual do cadastro único. */
export async function registryStats(): Promise<RegistryStats> {
  const { aid } = await readersOf();
  return read<RegistryStats>(aid, "registry_stats", {});
}

export async function isSpent(campaignId: number, nullifierHash: bigint): Promise<boolean> {
  const { aid } = await readersOf();
  return read<boolean>(aid, "is_spent", { campaign_id: campaignId, nullifier_hash: nullifierHash });
}

export async function balanceOf(address: string): Promise<bigint> {
  const { token } = await readersOf();
  return read<bigint>(token, "balance", { id: address });
}

let verifierReader: Promise<contract.Client> | undefined;

/** Cliente só de leitura do verifier, criado só quando o modo de reserva precisa dele. */
function verifierOf(): Promise<contract.Client> {
  verifierReader ??= clientAt(CONTRACTS.verifier).catch((e) => {
    verifierReader = undefined;
    throw e;
  });
  return verifierReader;
}

/**
 * Simula `verify_proof_embedded(proof, pub_signals)` no verifier implantado, sem conta e
 * sem assinatura: a mesma chamada que o aid faz dentro do claim, com a chave de
 * verificação embutida no contrato. Devolve o que o verifier devolve (true ou false).
 * Nada é enviado. Os sinais vão na ordem do circuito (lib/reserve.ts, aidSignals).
 */
export async function simulateVerify(proof: ClaimArgs["proof"], signals: readonly bigint[]): Promise<boolean> {
  const verifier = await verifierOf();
  return read<boolean>(verifier, "verify_proof_embedded", { proof, pub_signals: [...signals] });
}

/** Resultado da simulação de um claim: aceito, ou o erro do contrato. Nada é enviado. */
export type Simulation = { accepted: true } | { accepted: false; code: number; name: string };

/** Simula o claim sem conta e sem assinatura, como o `simulateClaim` de scripts/attack/common.ts. */
export async function simulateClaim(args: ClaimArgs): Promise<Simulation> {
  const { aid } = await readersOf();
  try {
    await read(aid, "claim", args);
    return { accepted: true };
  } catch (e) {
    if (e instanceof ContractCallError) return { accepted: false, code: e.code, name: e.errorName };
    throw e;
  }
}

/** O que a segunda RPC disse: a mesma raiz e o mesmo criteria_hash, ou que não respondeu. */
export type SecondOpinion = { status: "ok" } | { status: "unreachable"; detail: string };

/**
 * Lê o stats(campaign_id) numa segunda RPC pública, de outro provedor (config.ts,
 * SECOND_RPC), e compara a raiz e o criteria_hash com os que a RPC principal deu. Os dois
 * são gravados na abertura e não mudam, então atraso de ledger entre as RPCs não importa.
 * Se não baterem, lança `secondRpcMismatch` e nada é provado: uma das duas está errada ou
 * adulterada. Se a segunda não responder, devolve `unreachable` e o saque segue só com a
 * principal (o site diz isso no passo da árvore).
 */
export async function secondOpinion(campaignId: number, main: { root: bigint; criteriaHash: bigint }): Promise<SecondOpinion> {
  let other: CampaignStatsV3;
  try {
    const aid = await clientAt(CONTRACTS.aid, undefined, SECOND_RPC.url);
    other = await read<CampaignStatsV3>(aid, "stats", { campaign_id: campaignId });
  } catch (e) {
    return { status: "unreachable", detail: (e as Error)?.message ?? String(e) };
  }
  if (BigInt(other.root) !== main.root || BigInt(other.criteria_hash) !== main.criteriaHash) {
    throw new CodedError(
      "secondRpcMismatch",
      `a RPC ${SECOND_RPC.name} devolveu outra raiz ou outro hash dos critérios para a campanha ${campaignId}`,
      { name: SECOND_RPC.name, campaign: campaignId },
    );
  }
  return { status: "ok" };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Cria e financia pelo friendbot uma conta descartável da testnet e espera ela aparecer
 * na RPC. É o papel do relayer: só ela assina e paga a taxa. A chave vive só na memória.
 * No site, o relayer é o próprio navegador do visitante: o friendbot e a RPC veem o IP dele.
 * Se o friendbot falhar, o erro tem o código `friendbot`, e o site oferece o modo de reserva,
 * que não cria conta nem envia transação.
 */
export async function throwawayRelayer(fetchImpl: typeof fetch = fetch): Promise<Keypair> {
  const relayer = Keypair.random();
  const server = new rpc.Server(NETWORK.rpcUrl);
  const exists = async () => {
    try {
      await server.getAccount(relayer.publicKey());
      return true;
    } catch {
      return false;
    }
  };
  let funded = false;
  let lastError = "";
  for (let attempt = 1; attempt <= 3 && !funded; attempt++) {
    try {
      const res = await fetchImpl(`${FRIENDBOT_URL}/?addr=${encodeURIComponent(relayer.publicKey())}`);
      funded = res.ok;
      if (!res.ok) lastError = `friendbot: HTTP ${res.status}`;
    } catch (e) {
      lastError = `friendbot: ${(e as Error).message}`;
    }
    // Uma resposta perdida pode ter criado a conta mesmo assim: confere na RPC antes de repetir.
    if (!funded) funded = await exists();
    if (!funded && attempt < 3) await sleep(3000);
  }
  if (!funded) throw new CodedError("friendbot", lastError, { detail: lastError });
  for (let i = 0; i < 20; i++) {
    if (await exists()) return relayer;
    await sleep(1500);
  }
  throw new CodedError("relayerMissing", "a conta do relayer não apareceu na rede depois do friendbot");
}

/**
 * O relayer envia o saque: simula, para cedo se o contrato recusar, assina e envia,
 * exatamente como `npm run relayer:submit` (invoke de scripts/lib/shared/stellar.ts).
 * Nenhuma assinatura da família nem do destinatário.
 */
export async function submitClaim(pkg: ClaimPackage, relayer: Keypair): Promise<string> {
  const aid = await clientAt(CONTRACTS.aid, relayer);
  const { hash } = await invoke(aid, "claim", claimArgs(pkg));
  return hash;
}

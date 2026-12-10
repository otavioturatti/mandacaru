// Leituras e envios do site, pelas mesmas funções dos scripts (scripts/lib/shared/stellar.ts):
// o cliente dinâmico do stellar-sdk lê a interface do contrato na rede, simula e envia.
import { Keypair, rpc, type contract } from "@stellar/stellar-sdk";
import type { CampaignStats } from "../../../scripts/lib/aid-types.ts";
import { claimArgs, type ClaimArgs, type ClaimPackage } from "../../../scripts/lib/shared/claim.ts";
import { readCommitments } from "../../../scripts/lib/shared/commitments.ts";
import { clientAt, ContractCallError, invoke, NETWORK, read } from "../../../scripts/lib/shared/stellar.ts";
import { CONTRACTS, FRIENDBOT_URL } from "../config.ts";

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

/** stats(campaign_id); `undefined` se a campanha não existe (CampaignNotFound). */
export async function campaignStats(campaignId: number): Promise<CampaignStats | undefined> {
  const { aid } = await readersOf();
  try {
    return await read<CampaignStats>(aid, "stats", { campaign_id: campaignId });
  } catch (e) {
    if (e instanceof ContractCallError && e.errorName === "CampaignNotFound") return undefined;
    throw e;
  }
}

/** As campanhas do aid, de 1 em diante, até a primeira que não existe. */
export async function listCampaigns(limit = 50): Promise<{ id: number; stats: CampaignStats }[]> {
  const out: { id: number; stats: CampaignStats }[] = [];
  for (let id = 1; id <= limit; id++) {
    const stats = await campaignStats(id);
    if (!stats) break;
    out.push({ id, stats });
  }
  return out;
}

/** A lista de compromissos publicada de uma campanha, em páginas de 256 (como o commitmentsOf dos scripts). */
export async function commitmentsOf(campaignId: number): Promise<bigint[]> {
  const { aid } = await readersOf();
  return readCommitments((page) => read<bigint[]>(aid, "commitments", { campaign_id: campaignId, page }));
}

export async function isSpent(campaignId: number, nullifierHash: bigint): Promise<boolean> {
  const { aid } = await readersOf();
  return read<boolean>(aid, "is_spent", { campaign_id: campaignId, nullifier_hash: nullifierHash });
}

export async function balanceOf(address: string): Promise<bigint> {
  const { token } = await readersOf();
  return read<bigint>(token, "balance", { id: address });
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

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Cria e financia pelo friendbot uma conta descartável da testnet e espera ela aparecer
 * na RPC. É o papel do relayer: só ela assina e paga a taxa. A chave vive só na memória.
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
  if (!funded) throw new Error(lastError);
  for (let i = 0; i < 20; i++) {
    if (await exists()) return relayer;
    await sleep(1500);
  }
  throw new Error("a conta do relayer não apareceu na rede depois do friendbot");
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

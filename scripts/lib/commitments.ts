import type { contract } from "@stellar/stellar-sdk";
import { readCommitments } from "./shared/commitments.ts";
import { read } from "./stellar.ts";

// A leitura em páginas vive em shared/commitments.ts, que o site (web/) também usa.
export { readCommitments } from "./shared/commitments.ts";

/** A lista de compromissos de uma campanha, lida do contrato aid. */
export function commitmentsOf(aid: contract.Client, campaignId: number): Promise<bigint[]> {
  return readCommitments((page) => read<bigint[]>(aid, "commitments", { campaign_id: campaignId, page }));
}

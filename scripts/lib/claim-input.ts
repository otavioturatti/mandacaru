import { chmodSync, writeFileSync } from "node:fs";
import type { Family } from "./family.ts";
import { claimInput } from "./shared/claim.ts";
import type { MerklePath } from "./tree.ts";

// O input em si (claimInput) vive em shared/claim.ts, que o site (web/) também usa.
export { claimInput, type ClaimInput } from "./shared/claim.ts";

/** Grava o input da prova. Contém segredos: use uma pasta de withSecretDir, e só o dono lê o arquivo. */
export function writeClaimInput(
  f: Family,
  path: MerklePath,
  root: bigint,
  scope: bigint,
  recipientHash: bigint,
  file: string,
): void {
  writeFileSync(file, JSON.stringify(claimInput(f, path, root, scope, recipientHash), null, 2) + "\n", { mode: 0o600 });
  chmodSync(file, 0o600);
}

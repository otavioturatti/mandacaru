import { chmodSync, writeFileSync } from "node:fs";
import type { Family } from "./family.ts";
import type { MerklePath } from "./tree.ts";

/** Entradas do circuito claim, em decimal, com os mesmos nomes dos sinais. */
export type ClaimInput = {
  nullifierKey: string;
  secret: string;
  pathSiblings: string[];
  leafIndex: string;
  root: string;
  scope: string;
  recipientHash: string;
};

export function claimInput(f: Family, path: MerklePath, root: bigint, scope: bigint, recipientHash: bigint): ClaimInput {
  return {
    nullifierKey: f.nullifierKey.toString(),
    secret: f.secret.toString(),
    pathSiblings: path.siblings.map(String),
    leafIndex: path.index.toString(),
    root: root.toString(),
    scope: scope.toString(),
    recipientHash: recipientHash.toString(),
  };
}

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

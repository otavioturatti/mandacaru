// Cadastro único da v3 do lado do órgão (e, na demonstração, das famílias sintéticas):
// os segredos, o município, a renda e a folha de cada família, na ordem do cadastro,
// em .secrets/registry-v3.json (fora do git, legível só pelo dono). Na rede vão só as folhas.
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { contract } from "@stellar/stellar-sdk";
import type { LoteName } from "./demo-v3.ts";
import type { RegistryFamily } from "./registry.ts";
import { readCommitments } from "./shared/commitments.ts";
import { read } from "./stellar.ts";

/** Família do cadastro com o lote em que entrou. */
export type StoredFamily = RegistryFamily & { lote: LoteName };

const secretsDir = () => process.env.MANDACARU_SECRETS_DIR ?? ".secrets";
export const registryFile = () => join(secretsDir(), "registry-v3.json");

const FIELDS = ["nullifierKey", "secret", "commitment", "attrs", "leaf"] as const;

export function hasRegistry(): boolean {
  return existsSync(registryFile());
}

/** As famílias do cadastro, na ordem das folhas (a família N é a de índice N - 1). */
export function loadRegistry(): StoredFamily[] {
  if (!hasRegistry()) return [];
  const data = JSON.parse(readFileSync(registryFile(), "utf8")) as Record<string, string | number>[];
  return data.map((d) => ({
    nullifierKey: BigInt(d.nullifierKey),
    secret: BigInt(d.secret),
    commitment: BigInt(d.commitment),
    attrs: BigInt(d.attrs),
    leaf: BigInt(d.leaf),
    municipio: Number(d.municipio),
    renda: Number(d.renda),
    lote: d.lote as LoteName,
  }));
}

/** Grava o cadastro inteiro (0600, numa pasta 0700). */
export function saveRegistry(families: StoredFamily[]): void {
  mkdirSync(secretsDir(), { recursive: true, mode: 0o700 });
  const data = families.map((x) => ({
    ...Object.fromEntries(FIELDS.map((k) => [k, x[k].toString()])),
    municipio: x.municipio,
    renda: x.renda,
    lote: x.lote,
  }));
  writeFileSync(registryFile(), JSON.stringify(data, null, 2) + "\n", { mode: 0o600 });
  chmodSync(registryFile(), 0o600);
}

/** A família de número `n` (1 a N) do cadastro salvo. */
export function registryFamily(n: number): StoredFamily {
  const all = loadRegistry();
  if (!Number.isInteger(n) || n < 1 || n > all.length) {
    throw new Error(`use --family entre 1 e ${all.length} (famílias do cadastro em ${registryFile()})`);
  }
  return all[n - 1];
}

/** As folhas do cadastro único publicadas no contrato aid v3, na ordem, lidas em páginas. */
export function leavesOf(aid: contract.Client): Promise<bigint[]> {
  return readCommitments((page) => read<bigint[]>(aid, "leaves", { page }));
}

/** As folhas salvas são, na mesma ordem, o começo das publicadas (ou todas)? */
export function isPrefixOf(saved: readonly bigint[], onChain: readonly bigint[]): boolean {
  return saved.length <= onChain.length && saved.every((leaf, i) => leaf === onChain[i]);
}

import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { randomField } from "./field.ts";
import { poseidon2 } from "./poseidon.ts";

/** Segredos de uma família. Só o `commitment` vai para o contrato. */
export type Family = { nullifierKey: bigint; secret: bigint; commitment: bigint };

export async function newFamily(): Promise<Family> {
  const nullifierKey = randomField();
  const secret = randomField();
  return { nullifierKey, secret, commitment: await poseidon2(nullifierKey, secret) };
}

const secretsDir = () => process.env.MANDACARU_SECRETS_DIR ?? ".secrets";
const familiesFile = (campaignId: number) => join(secretsDir(), `families-campaign-${campaignId}.json`);

/** Grava os segredos em .secrets/ (fora do git), legível só pelo dono do arquivo. */
export function saveFamilies(campaignId: number, families: Family[]): void {
  mkdirSync(secretsDir(), { recursive: true, mode: 0o700 });
  const file = familiesFile(campaignId);
  const data = families.map((f) => ({
    nullifierKey: f.nullifierKey.toString(),
    secret: f.secret.toString(),
    commitment: f.commitment.toString(),
  }));
  writeFileSync(file, JSON.stringify(data, null, 2) + "\n", { mode: 0o600 });
  chmodSync(file, 0o600);
}

export function hasFamilies(campaignId: number): boolean {
  return existsSync(familiesFile(campaignId));
}

export function loadFamilies(campaignId: number): Family[] {
  const data = JSON.parse(readFileSync(familiesFile(campaignId), "utf8")) as Record<keyof Family, string>[];
  return data.map((f) => ({
    nullifierKey: BigInt(f.nullifierKey),
    secret: BigInt(f.secret),
    commitment: BigInt(f.commitment),
  }));
}

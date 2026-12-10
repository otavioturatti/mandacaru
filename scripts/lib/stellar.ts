import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { Keypair, type contract } from "@stellar/stellar-sdk";
import { clientAt, NETWORK } from "./shared/stellar.ts";

// Rede, erros do contrato, leitura e envio vivem em shared/stellar.ts, que o site (web/)
// também usa; aqui fica o que depende do Node (artefatos do deploy e chaves do Stellar CLI).
export {
  AID_ERRORS,
  brl,
  ContractCallError,
  contractErrorFrom,
  EXPLORER,
  invoke,
  ledgerTime,
  ledgerTimeFrom,
  NETWORK,
  read,
  txLink,
} from "./shared/stellar.ts";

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
  return clientAt(contractId(name), signer);
}

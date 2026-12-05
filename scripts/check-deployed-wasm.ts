// Confere que o WASM compilado agora a partir do código é, byte a byte, o que a
// testnet executa: para cada contrato, compara o sha256 do arquivo compilado com
// o wasmHash que o `ctg deploy` gravou em caatinga.artifacts.json e com o código
// que a própria rede devolve para aquele contractId (leitura pública, sem chave).
// Depois lê a instância do aid na rede e confere que ele chama exatamente o
// verifier e o token conferidos acima.
//
//   npx ctg build && npm run check:wasm
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { Contract, rpc } from "@stellar/stellar-sdk";
import { addressesInInstance, linkVerdict, wasmVerdict, type LinkRow, type WasmRow } from "./lib/wasm-check.ts";
import { NETWORK } from "./lib/stellar.ts";

type Artifacts = {
  networks: Record<string, { contracts: Record<string, { wasmHash: string; wasmPath: string; contractId: string }> }>;
};

const sha256 = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
const artifacts: Artifacts = JSON.parse(readFileSync("caatinga.artifacts.json", "utf8"));
const contracts = artifacts.networks[NETWORK.name]?.contracts ?? {};
const server = new rpc.Server(NETWORK.rpcUrl);

const rows: WasmRow[] = [];
for (const [name, c] of Object.entries(contracts)) {
  const row = {
    name,
    local: sha256(readFileSync(c.wasmPath)),
    recorded: c.wasmHash,
    onchain: sha256(await server.getContractWasmByContractId(c.contractId)),
  };
  rows.push(row);
  const same = row.local === row.recorded && row.local === row.onchain;
  console.log(`${same ? "✓" : "✗"} ${name.padEnd(9)} ${row.local}  ${same ? "igual ao código on-chain" : "DIVERGE"}  (${c.contractId})`);
}

// O aid guarda na instância os endereços do verifier e do token que ele chama no claim.
const links: LinkRow[] = [];
if (contracts.aid) {
  const { entries } = await server.getLedgerEntries(new Contract(contracts.aid.contractId).getFootprint());
  const storage = entries[0]?.val.contractData().val().instance().storage() ?? [];
  const onchain = addressesInInstance(storage);
  links.push({ key: "Verifier", expected: contracts.verifier?.contractId ?? "(não registrado)", onchain: onchain.Verifier });
  links.push({ key: "Token", expected: contracts.token?.contractId ?? "(não registrado)", onchain: onchain.Token });
  for (const l of links) {
    const same = l.onchain === l.expected;
    console.log(`${same ? "✓" : "✗"} aid chama ${l.key.padEnd(8)} ${l.onchain ?? "(ausente)"}  ${same ? "o registrado" : "DIVERGE"}`);
  }
}

const verdicts = [wasmVerdict(rows), linkVerdict(links)];
const problems = verdicts.flatMap((v) => v.problems);
if (problems.length > 0) {
  for (const p of problems) console.error(`✗ ${p}`);
  process.exit(1);
}
console.log(
  `✓ Os ${rows.length} contratos compilados são, byte a byte, os que a ${NETWORK.name} executa, e o aid chama o verifier e o token conferidos.`,
);

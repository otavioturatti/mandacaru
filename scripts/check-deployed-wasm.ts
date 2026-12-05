// Confere que o WASM compilado agora a partir do código é, byte a byte, o que
// está implantado na testnet: compara o sha256 de cada arquivo com o wasmHash
// que o `ctg deploy` gravou em caatinga.artifacts.json.
//
//   npx ctg build && npm run check:wasm
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

type Artifacts = {
  networks: Record<string, { contracts: Record<string, { wasmHash: string; wasmPath: string; contractId: string }> }>;
};

const network = process.argv[2] ?? "testnet";
const artifacts: Artifacts = JSON.parse(readFileSync("caatinga.artifacts.json", "utf8"));
const contracts = artifacts.networks[network]?.contracts;
if (!contracts) throw new Error(`caatinga.artifacts.json não tem a rede ${network}`);

let ok = true;
for (const [name, c] of Object.entries(contracts)) {
  const local = createHash("sha256").update(readFileSync(c.wasmPath)).digest("hex");
  const same = local === c.wasmHash;
  ok &&= same;
  console.log(`${same ? "✓" : "✗"} ${name.padEnd(9)} ${local}  ${same ? "igual ao implantado" : `implantado: ${c.wasmHash}`}  (${c.contractId})`);
}
if (!ok) {
  console.error("✗ O WASM compilado difere do implantado.");
  process.exit(1);
}
console.log(`✓ Os ${Object.keys(contracts).length} contratos compilados são os implantados na ${network}.`);

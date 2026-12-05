// Gera contracts/aid/src/test_fixtures.rs: uma prova real (família 2 de 4) para
// os testes do contrato aid, com o aid num endereço fixo e um destinatário fixo.
// A prova só vale para a chave de verificação embutida no verifier atual: se o
// circuito for recompilado (`ctg zk build`), rode este script de novo.
// Depois, copie a prova nova para o smoke do caatinga.config.ts
// (tests/smoke-config.test.ts falha enquanto os dois divergirem).
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import vectors from "../tests/vectors/encoding.json" with { type: "json" };
import { writeClaimInput } from "./lib/claim-input.ts";
import { newFamily } from "./lib/family.ts";
import { PUBLIC_SIGNAL_ORDER, recipientHashOf, scopeOf } from "./lib/field.ts";
import { poseidon2 } from "./lib/poseidon.ts";
import { proofBytes, proveClaim } from "./lib/proof.ts";
import { withSecretDir } from "./lib/secret-dir.ts";
import { buildTree } from "./lib/tree.ts";

const scope = scopeOf(vectors.aidContractId, vectors.campaignId);
const recipientHash = recipientHashOf(vectors.recipient);
if (scope !== BigInt(vectors.scope) || recipientHash !== BigInt(vectors.recipientHash)) {
  throw new Error("scripts/lib/field.ts diverge de tests/vectors/encoding.json");
}

const families = [await newFamily(), await newFamily(), await newFamily(), await newFamily()];
const tree = await buildTree(families.map((f) => f.commitment));
const who = 2;
const { proof, publicSignals } = await withSecretDir(async (dir) => {
  const inputPath = join(dir, "input.json");
  writeClaimInput(families[who], tree.path(who), tree.root, scope, recipientHash, inputPath);
  return proveClaim(inputPath);
});

const nullifierHash = await poseidon2(families[who].nullifierKey, scope);
const expected: Record<string, bigint> = { nullifierHash, root: tree.root, scope, recipientHash };
PUBLIC_SIGNAL_ORDER.forEach((name, i) => {
  if (BigInt(publicSignals[i]) !== expected[name]) throw new Error(`public.json[${i}] não é ${name}`);
});

const be32 = (x: bigint) => Buffer.from(x.toString(16).padStart(64, "0"), "hex");
const rsArray = (bytes: Uint8Array, indent = "    ") => {
  const rows: string[] = [];
  for (let i = 0; i < bytes.length; i += 16) {
    rows.push(indent + [...bytes.subarray(i, i + 16)].map((b) => `0x${b.toString(16).padStart(2, "0")}`).join(", ") + ",");
  }
  return `[\n${rows.join("\n")}\n${indent.slice(4)}]`;
};
const p = proofBytes(proof);

const rs = `// @generated por scripts/export-fixtures.ts; não editar à mão.
// Prova real da família ${who} de ${families.length}, com o aid em AID_ID e o
// pagamento indo para RECIPIENT. Vale só para a VK embutida no verifier atual.

pub const AID_ID: &str = "${vectors.aidContractId}";
pub const RECIPIENT: &str = "${vectors.recipient}";
pub const CAMPAIGN_ID: u32 = ${vectors.campaignId};

pub const SCOPE: [u8; 32] = ${rsArray(be32(scope), "    ")};
pub const RECIPIENT_HASH: [u8; 32] = ${rsArray(be32(recipientHash), "    ")};
pub const ROOT: [u8; 32] = ${rsArray(be32(tree.root), "    ")};
pub const NULLIFIER: [u8; 32] = ${rsArray(be32(nullifierHash), "    ")};

pub const COMMITMENTS: [[u8; 32]; ${families.length}] = [
${families.map((f) => "    " + rsArray(be32(f.commitment), "        ") + ",").join("\n")}
];

pub const PROOF_A: [u8; 96] = ${rsArray(p.a)};
pub const PROOF_B: [u8; 192] = ${rsArray(p.b)};
pub const PROOF_C: [u8; 96] = ${rsArray(p.c)};
`;
writeFileSync("contracts/aid/src/test_fixtures.rs", rs);
console.log("contracts/aid/src/test_fixtures.rs gravado");

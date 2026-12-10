// Fixtures da v3 (cadastro único com critérios por campanha): provas reais do circuito
// claim v3 para os testes dos contratos. Grava:
//
//   contracts/verifier/src/test_fixtures.rs   uma prova com os 5 sinais públicos, para os
//                                             testes do verifier e para o smoke do ctg
//   contracts/aid/src/test_fixtures.rs        o cenário completo, o arquivo que os testes
//                                             do aid compilam (lib.rs, mod test_fixtures)
//   tests/vectors/aid_v3_fixtures.rs          o mesmo cenário, cópia idêntica fora do
//                                             contrato (tests/lib/fixtures-copies.test.ts
//                                             confere que as duas são iguais byte a byte)
//
// O script também copia a prova do verifier para o smoke do caatinga.config.ts
// (tests/smoke-config.test.ts confere que as duas são a mesma).
//
// As provas só valem para a chave de verificação embutida no verifier atual: se o
// circuito for recompilado (`ctg zk build`), rode este script de novo. Cada execução
// sorteia famílias novas: os testes devem usar os nomes das constantes, nunca os valores.
import { readFileSync, writeFileSync } from "node:fs";
import { StrKey } from "@stellar/stellar-sdk";
import * as snarkjs from "snarkjs";
import vectors from "../tests/vectors/encoding.json" with { type: "json" };
import { recipientHashOf, scopeOf } from "./lib/field.ts";
import { CLAIM } from "./lib/proof.ts";
import {
  criteriaHashOf,
  fitsCriteria,
  newRegistryFamily,
  padMunicipios,
  proveRegistryClaim,
  type Criteria,
  type RegistryFamily,
} from "./lib/registry.ts";
import { buildTree, type MerkleTree } from "./lib/tree.ts";

/** As duas cópias do cenário do aid: a que os testes do contrato compilam e a de tests/vectors. */
const AID_OUTS = ["contracts/aid/src/test_fixtures.rs", "tests/vectors/aid_v3_fixtures.rs"] as const;
const VERIFIER_OUT = "contracts/verifier/src/test_fixtures.rs";

const scopeCheck = scopeOf(vectors.aidContractId, vectors.campaignId);
if (scopeCheck !== BigInt(vectors.scope) || recipientHashOf(vectors.recipient) !== BigInt(vectors.recipientHash)) {
  throw new Error("scripts/lib/field.ts diverge de tests/vectors/encoding.json");
}

// Códigos IBGE conferidos na API de localidades do IBGE
// (https://servicodados.ibge.gov.br/api/v1/localidades/municipios/<código>).
const IBGE = {
  canoas: 4304606,
  eldoradoDoSul: 4306767,
  saoLeopoldo: 4318705,
  portoAlegre: 4314902,
  petrolina: 2611101,
  juazeiro: 2918407,
  campinaGrande: 2504009,
  mossoro: 2408003,
} as const;
const NOMES: Record<number, string> = {
  [IBGE.canoas]: "Canoas/RS",
  [IBGE.eldoradoDoSul]: "Eldorado do Sul/RS",
  [IBGE.saoLeopoldo]: "São Leopoldo/RS",
  [IBGE.portoAlegre]: "Porto Alegre/RS",
  [IBGE.petrolina]: "Petrolina/PE",
  [IBGE.juazeiro]: "Juazeiro/BA",
  [IBGE.campinaGrande]: "Campina Grande/PB",
  [IBGE.mossoro]: "Mossoró/RN",
};

const AID_ID = vectors.aidContractId;
const CAMPAIGN_A = 1;
const CAMPAIGN_B = 2;
// A: 4 municípios (o circuito completa até 8 repetindo o último), até R$ 800,00 por pessoa.
const CRITERIA_A: Criteria = {
  municipios: [IBGE.canoas, IBGE.eldoradoDoSul, IBGE.saoLeopoldo, IBGE.portoAlegre],
  rendaMax: 80_000,
};
// B: outros critérios, com Canoas também na lista, até R$ 600,00 por pessoa.
const CRITERIA_B: Criteria = {
  municipios: [IBGE.canoas, IBGE.petrolina, IBGE.juazeiro, IBGE.campinaGrande, IBGE.mossoro],
  rendaMax: 60_000,
};
const RECIPIENT_1 = vectors.recipient; // 32 bytes 0x09
const RECIPIENT_2 = StrKey.encodeEd25519PublicKey(Buffer.alloc(32, 0x0b)); // 32 bytes 0x0b, sem chave secreta conhecida

// Famílias: as 4 primeiras entram antes da campanha A; as 2 últimas, depois dela e antes da B.
const SPEC = [
  { municipio: IBGE.canoas, renda: 45_000 }, // 0: A e B
  { municipio: IBGE.portoAlegre, renda: 70_000 }, // 1: só A (Porto Alegre não está em B)
  { municipio: IBGE.canoas, renda: 75_000 }, // 2: só A (renda acima do limite de B)
  { municipio: IBGE.petrolina, renda: 30_000 }, // 3: só B
  { municipio: IBGE.juazeiro, renda: 20_000 }, // 4: só B; cadastrada depois da abertura de A
  { municipio: IBGE.canoas, renda: 10_000 }, // 5: A e B pelos critérios, mas cadastrada depois da abertura de A
];
const FIRST_BATCH = 4;

const families: RegistryFamily[] = [];
for (const s of SPEC) families.push(await newRegistryFamily(s));
const leaves = families.map((f) => f.leaf);
const treeA = await buildTree(leaves.slice(0, FIRST_BATCH)); // raiz gravada pela campanha A
const treeAll = await buildTree(leaves); // raiz gravada pela campanha B
const criteriaHashA = await criteriaHashOf(CRITERIA_A);
const criteriaHashB = await criteriaHashOf(CRITERIA_B);
const campaigns = {
  A: { id: CAMPAIGN_A, criteria: CRITERIA_A, criteriaHash: criteriaHashA, scope: scopeOf(AID_ID, CAMPAIGN_A), tree: treeA },
  B: { id: CAMPAIGN_B, criteria: CRITERIA_B, criteriaHash: criteriaHashB, scope: scopeOf(AID_ID, CAMPAIGN_B), tree: treeAll },
};

const vk = JSON.parse(readFileSync(`${CLAIM.artifactsDir}/verification_key.json`, "utf8"));

type Claim = {
  name: string;
  doc: string;
  campaignId: number;
  family: number;
  recipient: string;
  signals: bigint[];
  proof: { a: Buffer; b: Buffer; c: Buffer };
};

async function prove(
  name: string,
  doc: string,
  family: number,
  campaign: "A" | "B",
  recipient: string,
  tree: MerkleTree = campaigns[campaign].tree,
): Promise<Claim> {
  const c = campaigns[campaign];
  const f = families[family];
  if (!fitsCriteria(f, c.criteria)) throw new Error(`a família ${family} não se encaixa na campanha ${campaign}`);
  const p = await proveRegistryClaim({ family: f, tree, criteria: c.criteria, scope: c.scope, recipientHash: recipientHashOf(recipient) });
  // Confere com o verificador do snarkjs antes de gravar.
  if (!(await snarkjs.groth16.verify(vk, p.publicSignals, p.proof))) throw new Error(`${name}: a prova não verifica`);
  console.log(`${name}: prova da família ${family} para a campanha ${campaign} conferida`);
  return { name, doc, campaignId: c.id, family, recipient, signals: p.publicSignals.map(BigInt), proof: p.bytes };
}

const claims: Claim[] = [
  await prove("CLAIM_A_FAMILY_0", "família 0 na campanha A, para RECIPIENT_1: válida", 0, "A", RECIPIENT_1),
  await prove("CLAIM_B_FAMILY_0", "a mesma família 0 na campanha B, para RECIPIENT_1: válida (outro nullifier, outros critérios)", 0, "B", RECIPIENT_1),
  await prove(
    "CLAIM_A_FAMILY_1",
    "família 1 na campanha A, para RECIPIENT_2: válida em A; enviada à campanha B, tem de dar InvalidProof (Porto Alegre não está na lista de B, e o escopo, a raiz e o criteriaHash de B são outros)",
    1,
    "A",
    RECIPIENT_2,
  ),
  await prove("CLAIM_B_FAMILY_4", "família 4 (cadastrada depois da abertura de A) na campanha B, para RECIPIENT_2: válida", 4, "B", RECIPIENT_2),
  await prove(
    "CLAIM_A_FAMILY_5_LATE",
    "família 5 (cadastrada depois da abertura de A) com os critérios de A, contra a raiz das 6 folhas (ROOT_B): a campanha A guardou ROOT_A, então tem de dar InvalidProof",
    5,
    "A",
    RECIPIENT_1,
    treeAll,
  ),
];

await (globalThis as { curve_bls12381?: { terminate(): Promise<void> } }).curve_bls12381?.terminate();

// ---------------------------------------------------------------- Rust

const be32 = (x: bigint) => Buffer.from(x.toString(16).padStart(64, "0"), "hex");
const rsBytes = (bytes: Uint8Array, indent: string) => {
  const rows: string[] = [];
  for (let i = 0; i < bytes.length; i += 16) {
    rows.push(indent + "    " + [...bytes.subarray(i, i + 16)].map((b) => `0x${b.toString(16).padStart(2, "0")}`).join(", ") + ",");
  }
  return `[\n${rows.join("\n")}\n${indent}]`;
};
const rsList = (items: bigint[], indent: string) =>
  `[\n${items.map((x) => `${indent}    ${rsBytes(be32(x), indent + "    ")},`).join("\n")}\n${indent}]`;
const reais = (centavos: number) => `R$ ${(centavos / 100).toFixed(2).replace(".", ",")}`;
const listaDoc = (c: Criteria) =>
  `${c.municipios.map((m) => `${NOMES[m]} ${m}`).join(", ")}; completada até 8: [${padMunicipios(c.municipios).join(", ")}]`;
const fits = (f: RegistryFamily) =>
  (["A", "B"] as const).filter((k) => fitsCriteria(f, campaigns[k].criteria)).join(" e ") || "nenhuma";

const claimRs = (c: Claim) => `/// ${c.doc}.
pub const ${c.name}: ClaimFixture = ClaimFixture {
    campaign_id: ${c.campaignId},
    recipient: "${c.recipient}",
    family: ${c.family},
    nullifier: ${rsBytes(be32(c.signals[0]), "    ")},
    proof_a: ${rsBytes(c.proof.a, "    ")},
    proof_b: ${rsBytes(c.proof.b, "    ")},
    proof_c: ${rsBytes(c.proof.c, "    ")},
    pub_signals: ${rsList(c.signals, "    ")},
    pub_signals_dec: [
${c.signals.map((x) => `        "${x}",`).join("\n")}
    ],
};`;

const aidRs = `// @generated por scripts/export-fixtures.ts (npm run fixtures:aid); não editar à mão.
//
// Provas reais do circuito claim v3 (docs/design-v3.html) para os testes do contrato aid
// v3. Valem só para a VK embutida em contracts/verifier/src/vk.rs (cerimônia em
// docs/evidencias/v3/cerimonia-claim-v3.log). Cada execução do script sorteia famílias
// novas: escreva os testes contra os nomes, nunca contra os valores.
//
// Fórmulas (todas com o Poseidon255 de 2 entradas, P2, o mesmo do soroban-poseidon):
//   folha        = P2(P2(nullifierKey, secret), P2(municipio, renda))
//   criteriaHash = P2(hm, rendaMax), hm = árvore de 8 folhas sobre os municípios
//                  completados até 8 repetindo o último (nó = P2(esq, dir), 7 hashes)
//   scope        = sha256(XDR(Address do aid) || campaign_id u32 big-endian), byte 0 zerado
//   nullifier    = P2(nullifierKey, scope); recipientHash = sha256(XDR(Address)), byte 0 zerado
// Sinais públicos, nesta ordem: nullifierHash, root, scope, recipientHash, criteriaHash.
//
// Município e renda entram no hash como u32 convertidos para elemento do campo. A ordem
// dos municípios muda o hash: use MUNICIPIOS_A e MUNICIPIOS_B na ordem dada.
//
// Cenário que as provas supõem (a raiz de cada campanha é a do cadastro na abertura):
//   1. aid registrado em AID_ID (env.register_at), como na v2;
//   2. enroll(LEAVES_1): famílias 0 a 3 (LEAVES[..ENROLLED_AT_A]); a raiz do cadastro passa
//      a ser ROOT_A;
//   3. open_campaign(CAMPAIGN_A, ..., MUNICIPIOS_A, RENDA_MAX_A): grava ROOT_A e
//      CRITERIA_HASH_A, com ENROLLED_AT_A = ${FIRST_BATCH} famílias cadastradas;
//   4. enroll(LEAVES_2): famílias 4 e 5 (LEAVES[ENROLLED_AT_A..]); a raiz do cadastro passa
//      a ser ROOT_B;
//   5. open_campaign(CAMPAIGN_B, ..., MUNICIPIOS_B, RENDA_MAX_B): grava ROOT_B e
//      CRITERIA_HASH_B, com ENROLLED_AT_B = ${leaves.length} famílias cadastradas.
//
// Cenários cobertos: a família 0 é elegível nas duas campanhas e tem duas provas
// (CLAIM_A_FAMILY_0 e CLAIM_B_FAMILY_0); a família 4 foi cadastrada depois da abertura
// de A e tem prova na campanha B (CLAIM_B_FAMILY_4).
//
// Campanhas:
//   A (campaign_id ${CAMPAIGN_A}): ${listaDoc(CRITERIA_A)}; renda até ${reais(CRITERIA_A.rendaMax)} (${CRITERIA_A.rendaMax} centavos)
//   B (campaign_id ${CAMPAIGN_B}): ${listaDoc(CRITERIA_B)}; renda até ${reais(CRITERIA_B.rendaMax)} (${CRITERIA_B.rendaMax} centavos)
//
// Famílias (índice = posição da folha no cadastro):
${families.map((f, i) => `//   ${i}: ${NOMES[f.municipio]} ${f.municipio}, renda ${reais(f.renda)} (${f.renda} centavos); critérios de: ${fits(f)}${i >= FIRST_BATCH ? "; cadastrada depois da abertura de A" : ""}`).join("\n")}
//
// Destinatários: RECIPIENT_1 (32 bytes 0x09, o mesmo de tests/vectors/encoding.json) e
// RECIPIENT_2 (32 bytes 0x0b). Nenhum dos dois tem chave secreta conhecida; só recebem.
//
// Provas (ClaimFixture: campanha, destinatário, nullifier, os pontos não comprimidos como
// na v2, PROOF_A com 96 bytes, PROOF_B com 192 e PROOF_C com 96, e os 5 sinais públicos
// em bytes big-endian e em decimal, para o smoke):
${claims.map((c) => `//   ${c.name}: ${c.doc}`).join("\n")}

#![allow(dead_code)]

pub const AID_ID: &str = "${AID_ID}";
pub const RECIPIENT_1: &str = "${RECIPIENT_1}";
pub const RECIPIENT_2: &str = "${RECIPIENT_2}";
/// O destinatário da v2 (o mesmo RECIPIENT_1).
pub const RECIPIENT: &str = RECIPIENT_1;

pub const CAMPAIGN_A: u32 = ${CAMPAIGN_A};
pub const MUNICIPIOS_A: [u32; ${CRITERIA_A.municipios.length}] = [${CRITERIA_A.municipios.join(", ")}];
pub const RENDA_MAX_A: u32 = ${CRITERIA_A.rendaMax};
pub const CRITERIA_HASH_A: [u8; 32] = ${rsBytes(be32(criteriaHashA), "")};
pub const SCOPE_A: [u8; 32] = ${rsBytes(be32(campaigns.A.scope), "")};

pub const CAMPAIGN_B: u32 = ${CAMPAIGN_B};
pub const MUNICIPIOS_B: [u32; ${CRITERIA_B.municipios.length}] = [${CRITERIA_B.municipios.join(", ")}];
pub const RENDA_MAX_B: u32 = ${CRITERIA_B.rendaMax};
pub const CRITERIA_HASH_B: [u8; 32] = ${rsBytes(be32(criteriaHashB), "")};
pub const SCOPE_B: [u8; 32] = ${rsBytes(be32(campaigns.B.scope), "")};

pub const RECIPIENT_HASH_1: [u8; 32] = ${rsBytes(be32(recipientHashOf(RECIPIENT_1)), "")};
pub const RECIPIENT_HASH_2: [u8; 32] = ${rsBytes(be32(recipientHashOf(RECIPIENT_2)), "")};

/// Todas as folhas do cadastro, na ordem do enroll (índice = família).
pub const LEAVES: [[u8; 32]; ${leaves.length}] = ${rsList(leaves, "")};
/// Folhas das famílias 0 a 3, cadastradas antes da campanha A (LEAVES[..ENROLLED_AT_A]).
pub const LEAVES_1: [[u8; 32]; ${FIRST_BATCH}] = ${rsList(leaves.slice(0, FIRST_BATCH), "")};
/// Folhas das famílias 4 e 5, cadastradas depois da campanha A e antes da B (LEAVES[ENROLLED_AT_A..]).
pub const LEAVES_2: [[u8; 32]; ${leaves.length - FIRST_BATCH}] = ${rsList(leaves.slice(FIRST_BATCH), "")};
/// Famílias cadastradas quando a campanha A abre.
pub const ENROLLED_AT_A: u32 = ${FIRST_BATCH};
/// Famílias cadastradas quando a campanha B abre.
pub const ENROLLED_AT_B: u32 = ${leaves.length};
/// Raiz do cadastro com LEAVES_1 (a que a campanha A grava).
pub const ROOT_A: [u8; 32] = ${rsBytes(be32(treeA.root), "")};
/// Raiz do cadastro com LEAVES_1 e LEAVES_2 (a que a campanha B grava).
pub const ROOT_B: [u8; 32] = ${rsBytes(be32(treeAll.root), "")};

pub struct ClaimFixture {
    pub campaign_id: u32,
    pub recipient: &'static str,
    /// Índice da família no cadastro (só para leitura; não vai para o contrato).
    pub family: u32,
    /// O mesmo que pub_signals[0].
    pub nullifier: [u8; 32],
    /// G1 não comprimido (x || y), 96 bytes.
    pub proof_a: [u8; 96],
    /// G2 não comprimido (x.c1 || x.c0 || y.c1 || y.c0), 192 bytes.
    pub proof_b: [u8; 192],
    /// G1 não comprimido (x || y), 96 bytes.
    pub proof_c: [u8; 96],
    /// nullifierHash, root, scope, recipientHash, criteriaHash, em bytes big-endian.
    pub pub_signals: [[u8; 32]; 5],
    /// Os mesmos 5 sinais em decimal (o formato do public.json e do smoke).
    pub pub_signals_dec: [&'static str; 5],
}

${claims.map(claimRs).join("\n\n")}
`;

const smoke = claims[0];
const verifierRs = `// @generated por scripts/export-fixtures.ts (npm run fixtures:aid); não editar à mão.
// Prova real do circuito claim v3, a mesma ${smoke.name} de tests/vectors/aid_v3_fixtures.rs:
// ${smoke.doc}.
// Vale só para a VK embutida em vk.rs. O smoke do caatinga.config.ts usa esta mesma
// prova (o script a copia para lá; tests/smoke-config.test.ts confere).
// Sinais públicos, nesta ordem: NULLIFIER, ROOT, SCOPE, RECIPIENT_HASH, CRITERIA_HASH.

pub const NULLIFIER: [u8; 32] = ${rsBytes(be32(smoke.signals[0]), "")};
pub const ROOT: [u8; 32] = ${rsBytes(be32(smoke.signals[1]), "")};
pub const SCOPE: [u8; 32] = ${rsBytes(be32(smoke.signals[2]), "")};
pub const RECIPIENT_HASH: [u8; 32] = ${rsBytes(be32(smoke.signals[3]), "")};
pub const CRITERIA_HASH: [u8; 32] = ${rsBytes(be32(smoke.signals[4]), "")};

pub const PROOF_A: [u8; 96] = ${rsBytes(smoke.proof.a, "")};
pub const PROOF_B: [u8; 192] = ${rsBytes(smoke.proof.b, "")};
pub const PROOF_C: [u8; 96] = ${rsBytes(smoke.proof.c, "")};
`;

// O smoke do caatinga.config.ts verifica a mesma prova no verifier implantado.
const hexLines = (hex: string) => hex.match(/.{1,96}/g)!.map((l) => `    "${l}"`).join(" +\n");
const smokeProof = `const SMOKE_PROOF = {
  a:
${hexLines(smoke.proof.a.toString("hex"))},
  b:
${hexLines(smoke.proof.b.toString("hex"))},
  c:
${hexLines(smoke.proof.c.toString("hex"))}
};`;
const smokeSignals = `const SMOKE_SIGNALS = [\n${smoke.signals.map((x) => `  "${x}"`).join(",\n")}\n];`;
const config = readFileSync("caatinga.config.ts", "utf8");
const newConfig = config
  .replace(/const SMOKE_PROOF = \{[\s\S]*?\n\};/, () => smokeProof)
  .replace(/const SMOKE_SIGNALS = \[[\s\S]*?\n\];/, () => smokeSignals);
if (!newConfig.includes(smokeProof) || !newConfig.includes(smokeSignals)) {
  throw new Error("não achei SMOKE_PROOF e SMOKE_SIGNALS no caatinga.config.ts");
}

for (const out of AID_OUTS) writeFileSync(out, aidRs);
writeFileSync(VERIFIER_OUT, verifierRs);
writeFileSync("caatinga.config.ts", newConfig);
console.log(`${AID_OUTS.join(", ")}, ${VERIFIER_OUT} e o smoke do caatinga.config.ts gravados`);

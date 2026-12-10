// Ataque: família cadastrada que não se encaixa nos critérios da campanha tenta provar.
//   --reason municipio: município fora da lista da campanha (renda dentro do limite);
//   --reason renda:     município da lista, renda acima do limite.
// Duas tentativas, as duas sem prova nenhuma (o witness do circuito falha):
//   1. com os atributos verdadeiros: o circuito recusa o critério (município fora da
//      lista, ou renda acima do limite);
//   2. mentindo o atributo (um município da lista, ou a renda no limite): a folha calculada
//      não é a cadastrada, e a raiz da árvore não fecha.
// As conferências de proveRegistryClaim (que param antes, com mensagem clara) são puladas
// de propósito: as entradas vão direto ao circuito, como faria um cliente adulterado.
// Nada é enviado à rede: sem prova não há o que enviar.
//
// Cada tentativa só conta como recusada se o witness falhou no ponto esperado: o
// AssertInList (município) ou o AssertLessEqThan (renda) com os atributos verdadeiros, e a
// conferência da raiz (`root === merkle.root`, main.circom) na mentira. Qualquer outro erro
// (snarkjs que não instalou, artefato que falta) sai com código 1.
//
//   npm run attack:not-eligible -- --reason municipio|renda [--campaign 1] [--family N]
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Keypair } from "@stellar/stellar-sdk";
import type { CampaignStatsV3 } from "../lib/aid-types.ts";
import { flag, intFlag } from "../lib/args.ts";
import { CRITERION_TEMPLATE, failedAt, MAIN_TEMPLATE, rootCheckLine, witnessFailures, type WitnessFrame } from "../lib/attack-verdicts.ts";
import { municipioName, reais } from "../lib/demo-v3.ts";
import { recipientHashOf, scopeOf } from "../lib/field.ts";
import { proveClaim } from "../lib/proof.ts";
import { claimInputV3, criteriaHashOf, writeClaimInputV3, type FamilyAttributes } from "../lib/registry.ts";
import { leavesOf, loadRegistry } from "../lib/registry-store.ts";
import { withSecretDir } from "../lib/secret-dir.ts";
import { clientFor, contractId, read } from "../lib/stellar.ts";
import { buildTree } from "../lib/tree.ts";

const CIRCUIT_DIR = "circuits/claim";
const REASON = flag("reason");
if (REASON !== "municipio" && REASON !== "renda") throw new Error("use --reason municipio ou --reason renda");
const CAMPAIGN = intFlag("campaign", 1);
const FAMILY = intFlag("family", 0);

const aid = await clientFor("aid");
const s = await read<CampaignStatsV3>(aid, "stats", { campaign_id: CAMPAIGN });
const criteria = { municipios: s.municipios.map(Number), rendaMax: Number(s.renda_max) };
const leaves = (await leavesOf(aid)).slice(0, s.enrolled);
const tree = await buildTree(leaves);
if (tree.root !== BigInt(s.root)) throw new Error("a raiz da campanha não é a das folhas publicadas na abertura");
const criteriaHash = await criteriaHashOf(criteria);

const inList = (a: FamilyAttributes) => criteria.municipios.includes(a.municipio);
const wanted = (a: FamilyAttributes) =>
  REASON === "municipio" ? !inList(a) && a.renda <= criteria.rendaMax : inList(a) && a.renda > criteria.rendaMax;
const registry = loadRegistry();
const index =
  FAMILY > 0 ? FAMILY - 1 : registry.findIndex((f) => leaves.includes(f.leaf) && wanted(f));
const family = registry[index];
if (!family || !leaves.includes(family.leaf) || !wanted(family)) {
  throw new Error(`nenhuma família cadastrada na abertura da campanha ${CAMPAIGN} com ${REASON === "municipio" ? "município fora da lista" : "renda acima do limite"}`);
}
console.log(`Campanha ${CAMPAIGN}: ${criteria.municipios.map(municipioName).join(", ")}; renda até ${reais(criteria.rendaMax)}`);
console.log(`Família ${index + 1} do cadastro (folha ${tree.leaves.indexOf(family.leaf)} da árvore da campanha): ${municipioName(family.municipio)}, renda ${reais(family.renda)} por pessoa\n`);

/** "AidClaim_74:62" vira "AidClaim, main.circom:62: root === merkle.root;" (o template e a linha do fonte). */
function circuitLine(where: string): string {
  const [template, line] = where.split(":");
  const base = template.replace(/_\d+$/, "");
  for (const file of readdirSync(CIRCUIT_DIR).filter((f) => f.endsWith(".circom"))) {
    const lines = readFileSync(join(CIRCUIT_DIR, file), "utf8").split("\n");
    if (lines.some((l) => l.startsWith(`template ${base}(`))) return `${base}, ${file}:${line}: ${lines[Number(line) - 1]?.trim()}`;
  }
  return where;
}

const recipient = Keypair.random().publicKey();
async function attempt(label: string, attrs: FamilyAttributes, expected: WitnessFrame | { template: string }): Promise<boolean> {
  const input = claimInputV3({
    family: { ...family, ...attrs },
    path: tree.path(tree.leaves.indexOf(family.leaf)),
    root: tree.root,
    scope: scopeOf(contractId("aid"), CAMPAIGN),
    recipientHash: recipientHashOf(recipient),
    criteria,
    criteriaHash,
  });
  try {
    await withSecretDir(async (dir) => {
      writeClaimInputV3(input, `${dir}/input.json`);
      return proveClaim(`${dir}/input.json`);
    });
    console.error(`✗ ${label}: o circuito gerou uma prova`);
    return false;
  } catch (e) {
    // O snarkjs diz em qual template e linha do circuito a restrição falhou.
    const frames = witnessFailures(e);
    const where = "line" in expected ? `${expected.template}, linha ${expected.line}` : expected.template;
    if (!failedAt(frames, expected)) {
      console.error(`✗ ${label}: falhou, mas não em ${where}; isso não prova nada sobre o circuito`);
      console.error(`    ${(e instanceof Error ? e.message : String(e)).split("\n")[0].slice(0, 160)}`);
      for (const f of frames) console.error(`    Assert Failed no circuito: ${circuitLine(`${f.template}:${f.line}`)}`);
      return false;
    }
    console.log(`✓ ${label}: o witness falhou em ${where}, nenhuma prova gerada`);
    for (const f of frames) console.log(`    Assert Failed no circuito: ${circuitLine(`${f.template}:${f.line}`)}`);
    return true;
  }
}

const honest = await attempt(
  `com os atributos verdadeiros (${municipioName(family.municipio)}, ${reais(family.renda)})`,
  family,
  { template: CRITERION_TEMPLATE[REASON] },
);
const rootCheck = { template: MAIN_TEMPLATE, line: rootCheckLine(readFileSync(join(CIRCUIT_DIR, "main.circom"), "utf8")) };
const lie: FamilyAttributes =
  REASON === "municipio" ? { municipio: criteria.municipios[0], renda: family.renda } : { municipio: family.municipio, renda: criteria.rendaMax };
const lying = await attempt(
  `mentindo ${REASON === "municipio" ? `o município (${municipioName(lie.municipio)})` : `a renda (${reais(lie.renda)})`}`,
  lie,
  rootCheck,
);
if (!honest || !lying) process.exit(1);
console.log("\n✓ Sem prova, não há saque: nada foi enviado à rede, e a campanha não mudou");
process.exit(0);

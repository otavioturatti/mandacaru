// Os ataques que terminam antes da prova (attack:not-eligible e attack:late-family) só
// contam como recusados se falharam pelo motivo esperado. Os casos reais usam o gerador
// de witness do circuito: a família de fora da lista falha no AssertInList, a de renda
// acima do limite no AssertLessEqThan, e a mentira do município na conferência da raiz.
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import vectors from "../vectors/encoding.json" with { type: "json" };
import {
  CRITERION_TEMPLATE,
  failedAt,
  MAIN_TEMPLATE,
  refusedAsLateFamily,
  rootCheckLine,
  witnessFailures,
} from "../../scripts/lib/attack-verdicts.ts";
import { recipientHashOf, scopeOf } from "../../scripts/lib/field.ts";
import { claimInputV3, criteriaHashOf, newRegistryFamily, type Criteria, type FamilyAttributes, type RegistryFamily } from "../../scripts/lib/registry.ts";
import { buildTree, type MerkleTree } from "../../scripts/lib/tree.ts";
import { witnessCalculator } from "../../scripts/lib/witness.ts";

const ART = ".artifacts/zk/claim";
const CANOAS = 4304606;
const PORTO_ALEGRE = 4314902;
const NOVO_HAMBURGO = 4313409;
const CRITERIA: Criteria = { municipios: [CANOAS, PORTO_ALEGRE], rendaMax: 80_000 };
const ROOT_LINE = rootCheckLine(readFileSync("circuits/claim/main.circom", "utf8"));

let tree: MerkleTree;
let fora: RegistryFamily;
let acima: RegistryFamily;

beforeAll(async () => {
  fora = await newRegistryFamily({ municipio: NOVO_HAMBURGO, renda: 40_000 });
  acima = await newRegistryFamily({ municipio: CANOAS, renda: 80_001 });
  tree = await buildTree([fora.leaf, acima.leaf]);
});

/**
 * O erro do witness da família `f` declarando os atributos `attrs` (os dela, ou uma mentira).
 * Cada tentativa usa um gerador novo, como o snarkjs faz a cada prova: o mesmo gerador
 * acumula as mensagens de erro das chamadas anteriores.
 */
async function witnessError(f: RegistryFamily, attrs: FamilyAttributes = f): Promise<unknown> {
  const input = claimInputV3({
    family: { ...f, ...attrs },
    path: tree.path(tree.leaves.indexOf(f.leaf)),
    root: tree.root,
    scope: scopeOf(vectors.aidContractId, vectors.campaignId),
    recipientHash: recipientHashOf(vectors.recipient),
    criteria: CRITERIA,
    criteriaHash: await criteriaHashOf(CRITERIA),
  });
  const calc = await witnessCalculator(`${ART}/main_js`, "main.wasm");
  return calc.calculateWitness(input, true).then(
    () => undefined,
    (e: unknown) => e,
  );
}

describe("attack:not-eligible só conta a falha esperada do witness", () => {
  it("a conferência da raiz é a linha de `root === merkle.root;` em main.circom", () => {
    const lines = readFileSync("circuits/claim/main.circom", "utf8").split("\n");
    expect(lines[ROOT_LINE - 1].trim()).toBe("root === merkle.root;");
    expect(() => rootCheckLine("template X() {}")).toThrow(/root === merkle.root/);
  });

  it("município fora da lista: falha no AssertInList, e não no AssertLessEqThan", async () => {
    const frames = witnessFailures(await witnessError(fora));
    expect(failedAt(frames, { template: CRITERION_TEMPLATE.municipio })).toBe(true);
    expect(failedAt(frames, { template: CRITERION_TEMPLATE.renda })).toBe(false);
  });

  it("renda acima do limite: falha no AssertLessEqThan, e não no AssertInList", async () => {
    const frames = witnessFailures(await witnessError(acima));
    expect(failedAt(frames, { template: CRITERION_TEMPLATE.renda })).toBe(true);
    expect(failedAt(frames, { template: CRITERION_TEMPLATE.municipio })).toBe(false);
  });

  it("mentindo o município: falha na conferência da raiz, e não no critério", async () => {
    const frames = witnessFailures(await witnessError(fora, { municipio: CANOAS, renda: fora.renda }));
    expect(failedAt(frames, { template: MAIN_TEMPLATE, line: ROOT_LINE })).toBe(true);
    expect(failedAt(frames, { template: CRITERION_TEMPLATE.municipio })).toBe(false);
  });

  it("um erro que não veio do circuito (snarkjs sem instalar, artefato que falta) não conta como recusa", () => {
    for (const e of [new Error("Cannot find module 'snarkjs'"), new Error("ENOENT: no such file, open 'main.wasm'"), "HTTP 500"]) {
      const frames = witnessFailures(e);
      expect(frames).toEqual([]);
      expect(failedAt(frames, { template: CRITERION_TEMPLATE.municipio })).toBe(false);
      expect(failedAt(frames, { template: MAIN_TEMPLATE, line: ROOT_LINE })).toBe(false);
    }
  });

  it("lê o template sem o sufixo numérico e a linha, sem repetidos", () => {
    const e = new Error("Assert Failed.\nError in template AssertInList_12 line: 20\nError in template AidClaim_74 line: 82\nError in template AssertInList_12 line: 20");
    expect(witnessFailures(e)).toEqual([
      { template: "AssertInList", line: 20 },
      { template: "AidClaim", line: 82 },
    ]);
  });
});

describe("attack:late-family só conta a recusa por cadastro depois da abertura", () => {
  it("aceita a mensagem do familia:prove (make-claim.ts) e recusa outras", () => {
    expect(refusedAsLateFamily("a família 37 foi cadastrada depois da abertura da campanha 1: não está na raiz dela")).toBe(true);
    expect(refusedAsLateFamily("a raiz da campanha não é a das folhas publicadas na abertura")).toBe(false);
    expect(refusedAsLateFamily("a família 37 não está no cadastro publicado")).toBe(false);
    expect(refusedAsLateFamily("fetch failed")).toBe(false);
  });
});

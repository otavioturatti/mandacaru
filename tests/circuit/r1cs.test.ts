// Soundness do circuito: os testes de claim.test.ts usam o gerador de witness
// honesto, que nunca produz bits fora de {0, 1}. Estes testes olham o próprio
// sistema de restrições (main.r1cs) que o verifier aplica: se uma restrição de
// segurança sumir (a booleana dos bits do índice, que permitiria forjar a pertença
// ao cadastro, ou as das faixas de renda, que permitiriam passar do limite), eles falham.
import { beforeAll, describe, expect, it } from "vitest";
import vectors from "../vectors/encoding.json" with { type: "json" };
import { recipientHashOf, R, scopeOf } from "../../scripts/lib/field.ts";
import { booleanConstraints, readR1cs, readSym, unsatisfied, type R1cs } from "../../scripts/lib/r1cs.ts";
import { claimInputV3, criteriaHashOf, newRegistryFamily, PUBLIC_SIGNAL_ORDER_V3 } from "../../scripts/lib/registry.ts";
import { buildTree } from "../../scripts/lib/tree.ts";
import { witnessCalculator } from "../../scripts/lib/witness.ts";

const ART = ".artifacts/zk/claim";
let r1cs: R1cs;
let sym: Map<string, number>;
let honest: bigint[];

beforeAll(async () => {
  r1cs = readR1cs(`${ART}/main.r1cs`);
  sym = readSym(`${ART}/main.sym`);
  const calc = await witnessCalculator(`${ART}/main_js`, "main.wasm");
  const fams = [
    await newRegistryFamily({ municipio: 4304606, renda: 10_000 }),
    await newRegistryFamily({ municipio: 2611101, renda: 20_000 }),
    await newRegistryFamily({ municipio: 4314902, renda: 70_000 }),
  ];
  const tree = await buildTree(fams.map((f) => f.leaf));
  const criteria = { municipios: [4304606, 4314902], rendaMax: 80_000 };
  const input = claimInputV3({
    family: fams[2],
    path: tree.path(2),
    root: tree.root,
    scope: scopeOf(vectors.aidContractId, vectors.campaignId),
    recipientHash: recipientHashOf(vectors.recipient),
    criteria,
    criteriaHash: await criteriaHashOf(criteria),
  });
  honest = await calc.calculateWitness(input, true);
});

describe("sistema de restrições do claim v3 (main.r1cs)", () => {
  it("é sobre o campo escalar do BLS12-381, com 5 sinais públicos e 6.772 restrições (cabe no ptau de 2^14)", () => {
    expect(r1cs.prime).toBe(R);
    expect(r1cs.nPubOut + r1cs.nPubIn).toBe(5);
    expect(r1cs.constraints.length).toBe(6772);
    // O ctg zk build escolhe o ptau pelo número de restrições (log2 arredondado para cima, + 1):
    // até 8.192 restrições ele usa o de 2^14, o mesmo de ceremony/pot14_final.ptau.
    expect(r1cs.constraints.length).toBeLessThanOrEqual(8192);
  });

  it("o witness honesto satisfaz todas as restrições", () => {
    expect(unsatisfied(r1cs, honest)).toEqual([]);
  });

  it("tem 112 restrições booleanas b·(b − 1) = 0: 16 bits do índice e 32 de renda, de rendaMax e da diferença", () => {
    expect(booleanConstraints(r1cs).length).toBe(16 + 32 + 32 + 32);
  });

  it.each(["main.merkle.bits.out[14]", "main.rendaBits.out[30]", "main.rendaMaxBits.out[0]", "main.rendaLeq.diff.out[30]"])(
    "um bit fora de {0, 1} em %s viola uma restrição booleana",
    (name) => {
      const wire = sym.get(name);
      expect(wire).toBeGreaterThan(0);
      const forged = [...honest];
      forged[wire!] = 2n;
      const broken = new Set(unsatisfied(r1cs, forged));
      expect(booleanConstraints(r1cs).some((i) => broken.has(i))).toBe(true);
    },
  );

  // Os bits continuam os do índice honesto (2): só o índice passa a valer 2 + 2^16. Sem a
  // restrição que reconstrói o índice a partir dos bits (`acc === in`, bits.circom), esse
  // witness satisfaria todas as restrições.
  it("o índice da folha + 2^16 no witness honesto, com os mesmos bits, viola alguma restrição", () => {
    const wire = sym.get("main.leafIndex");
    expect(wire).toBeGreaterThan(0);
    expect(honest[wire!]).toBe(2n);
    const forged = [...honest];
    forged[wire!] = honest[wire!] + 2n ** 16n;
    expect(unsatisfied(r1cs, forged).length).toBeGreaterThan(0);
  });

  // Condição necessária, não prova de unicidade (essa é a do Picus, em tests/circuit/picus/):
  // mudar só um sinal público no witness honesto, mantendo todo o resto, quebra alguma restrição.
  it.each(PUBLIC_SIGNAL_ORDER_V3.map((n) => `main.${n}`))("mudar só %s no witness honesto viola alguma restrição", (name) => {
    const wire = sym.get(name);
    expect(wire).toBeGreaterThan(0);
    const forged = [...honest];
    forged[wire!] = (forged[wire!] + 1n) % R;
    expect(unsatisfied(r1cs, forged).length).toBeGreaterThan(0);
  });

  it("recipientHash entra numa restrição (não é um sinal público solto)", () => {
    const wire = sym.get("main.recipientHash");
    expect(wire).toBe(4);
    expect(r1cs.constraints.some(([a, b]) => a.has(wire!) && b.has(wire!))).toBe(true);
  });

  it("criteriaHash é o 5º sinal público e entra numa restrição", () => {
    const wire = sym.get("main.criteriaHash");
    expect(wire).toBe(5);
    expect(r1cs.constraints.some(([a, b, c]) => a.has(wire!) || b.has(wire!) || c.has(wire!))).toBe(true);
  });
});

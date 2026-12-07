// Soundness do circuito: os testes de claim.test.ts usam o gerador de witness
// honesto, que nunca produz bits fora de {0, 1}. Estes testes olham o próprio
// sistema de restrições (main.r1cs) que o verifier implantado aplica: se uma
// restrição de segurança sumir (por exemplo a booleana dos bits do índice, cuja
// falta permite forjar a pertença à lista), eles falham.
import { beforeAll, describe, expect, it } from "vitest";
import vectors from "../vectors/encoding.json" with { type: "json" };
import { claimInput } from "../../scripts/lib/claim-input.ts";
import { newFamily } from "../../scripts/lib/family.ts";
import { recipientHashOf, R, scopeOf } from "../../scripts/lib/field.ts";
import { booleanConstraints, readR1cs, readSym, unsatisfied, type R1cs } from "../../scripts/lib/r1cs.ts";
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
  const fams = [await newFamily(), await newFamily(), await newFamily()];
  const tree = await buildTree(fams.map((f) => f.commitment));
  const input = claimInput(
    fams[2],
    tree.path(2),
    tree.root,
    scopeOf(vectors.aidContractId, vectors.campaignId),
    recipientHashOf(vectors.recipient),
  );
  honest = await calc.calculateWitness(input, true);
});

describe("sistema de restrições do claim (main.r1cs)", () => {
  it("é sobre o campo escalar do BLS12-381, com 4 sinais públicos e 4.299 restrições", () => {
    expect(r1cs.prime).toBe(R);
    expect(r1cs.nPubOut + r1cs.nPubIn).toBe(4);
    expect(r1cs.constraints.length).toBe(4299);
  });

  it("o witness honesto satisfaz todas as restrições", () => {
    expect(unsatisfied(r1cs, honest)).toEqual([]);
  });

  it("cada um dos 16 bits do índice da folha tem a restrição b·(b − 1) = 0", () => {
    const bits = booleanConstraints(r1cs);
    expect(bits.length).toBe(16);
  });

  it("um bit fora de {0, 1} no witness viola a restrição booleana", () => {
    const wire = sym.get("main.merkle.bits.out[14]");
    expect(wire).toBeGreaterThan(0);
    const forged = [...honest];
    forged[wire!] = 2n;
    const broken = new Set(unsatisfied(r1cs, forged));
    expect(booleanConstraints(r1cs).some((i) => broken.has(i))).toBe(true);
  });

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

  // Condição necessária, não prova de unicidade (o Picus não rodou): mudar só um
  // sinal público no witness honesto, mantendo todo o resto, quebra alguma restrição.
  it.each(["main.nullifierHash", "main.root", "main.scope", "main.recipientHash"])(
    "mudar só %s no witness honesto viola alguma restrição",
    (name) => {
      const wire = sym.get(name);
      expect(wire).toBeGreaterThan(0);
      const forged = [...honest];
      forged[wire!] = (forged[wire!] + 1n) % R;
      expect(unsatisfied(r1cs, forged).length).toBeGreaterThan(0);
    },
  );

  it("recipientHash entra numa restrição (não é um sinal público solto)", () => {
    const wire = sym.get("main.recipientHash");
    expect(wire).toBe(4);
    expect(r1cs.constraints.some(([a, b]) => a.has(wire!) && b.has(wire!))).toBe(true);
  });
});

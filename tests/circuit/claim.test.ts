import { existsSync, readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import vectors from "../vectors/encoding.json" with { type: "json" };
import { claimInput } from "../../scripts/lib/claim-input.ts";
import { newFamily, type Family } from "../../scripts/lib/family.ts";
import { PUBLIC_SIGNAL_ORDER, recipientHashOf, scopeOf } from "../../scripts/lib/field.ts";
import { poseidon2 } from "../../scripts/lib/poseidon.ts";
import { buildTree } from "../../scripts/lib/tree.ts";
import { witnessCalculator, type WitnessCalculator } from "../../scripts/lib/witness.ts";

const ART = ".artifacts/zk/claim";
let calc: WitnessCalculator;
let fams: Family[];
let tree: Awaited<ReturnType<typeof buildTree>>;
const scope = scopeOf(vectors.aidContractId, vectors.campaignId);
const recipientHash = recipientHashOf(vectors.recipient);

beforeAll(async () => {
  calc = await witnessCalculator(`${ART}/main_js`, "main.wasm");
  fams = [await newFamily(), await newFamily(), await newFamily()];
  tree = await buildTree(fams.map((f) => f.commitment));
});

const validInput = () => claimInput(fams[1], tree.path(1), tree.root, scope, recipientHash);

describe("circuito claim (AidClaim(16))", () => {
  it("família válida gera nullifierHash == poseidon2(nullifierKey, scope)", async () => {
    const w = await calc.calculateWitness(validInput(), true);
    expect(w[1]).toBe(await poseidon2(fams[1].nullifierKey, scope));
  });

  it("falha com irmão errado no caminho", async () => {
    const input = validInput();
    input.pathSiblings[3] = (BigInt(input.pathSiblings[3]) + 1n).toString();
    await expect(calc.calculateWitness(input, true)).rejects.toThrow();
  });

  it("falha com nullifierKey errado", async () => {
    const input = validInput();
    input.nullifierKey = fams[0].nullifierKey.toString();
    await expect(calc.calculateWitness(input, true)).rejects.toThrow();
  });

  it("falha com raiz errada", async () => {
    const input = validInput();
    input.root = (tree.root + 1n).toString();
    await expect(calc.calculateWitness(input, true)).rejects.toThrow();
  });

  it("falha com leafIndex = 65536 (fora da árvore de profundidade 16)", async () => {
    const input = validInput();
    input.leafIndex = "65536";
    await expect(calc.calculateWitness(input, true)).rejects.toThrow();
  });

  it("falha quando leafIndex aponta para outra folha", async () => {
    const input = validInput();
    input.leafIndex = "0";
    await expect(calc.calculateWitness(input, true)).rejects.toThrow();
  });

  it("os sinais públicos saem na ordem de PUBLIC_SIGNAL_ORDER (conferido no .sym)", () => {
    const sym = readFileSync(`${ART}/main.sym`, "utf8");
    // linhas: índice,índiceNoWitness,componente,nome
    const witnessIndex = new Map(
      sym.trim().split("\n").map((l) => {
        const [, w, , name] = l.split(",");
        return [name, Number(w)] as const;
      }),
    );
    PUBLIC_SIGNAL_ORDER.forEach((name, i) => expect(witnessIndex.get(`main.${name}`)).toBe(i + 1));
  });

  // Só existe depois de `ctg zk prove claim`; sem prova, o teste aparece como pulado.
  it.skipIf(!existsSync(`${ART}/public.json`) || !existsSync("circuits/claim/input.json"))(
    "public.json da última prova segue PUBLIC_SIGNAL_ORDER",
    async () => {
      const input = JSON.parse(readFileSync("circuits/claim/input.json", "utf8"));
      const pub = JSON.parse(readFileSync(`${ART}/public.json`, "utf8"));
      const expected: Record<string, string> = {
        nullifierHash: (await poseidon2(BigInt(input.nullifierKey), BigInt(input.scope))).toString(),
        root: input.root,
        scope: input.scope,
        recipientHash: input.recipientHash,
      };
      expect(pub).toEqual(PUBLIC_SIGNAL_ORDER.map((n) => expected[n]));
    },
  );
});

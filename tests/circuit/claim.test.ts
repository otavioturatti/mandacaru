// Circuito claim v3 (cadastro único com critérios por campanha, docs/design-v3.html),
// pelo gerador de witness do próprio circuito: o que ele aceita e o que ele recusa.
// As entradas vêm das funções dos scripts (registry.ts), então "o witness passa" também
// prova que folha, raiz e criteriaHash calculados em TypeScript são os do circuito.
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import vectors from "../vectors/encoding.json" with { type: "json" };
import { R, recipientHashOf, scopeOf } from "../../scripts/lib/field.ts";
import { poseidon2 } from "../../scripts/lib/poseidon.ts";
import {
  claimInputV3,
  criteriaHashOf,
  municipiosRoot,
  newRegistryFamily,
  PUBLIC_SIGNAL_ORDER_V3,
  type Criteria,
  type RegistryFamily,
} from "../../scripts/lib/registry.ts";
import { readSym } from "../../scripts/lib/r1cs.ts";
import { newFamily } from "../../scripts/lib/family.ts";
import { buildTree, type MerkleTree } from "../../scripts/lib/tree.ts";
import { witnessCalculator, type WitnessCalculator } from "../../scripts/lib/witness.ts";

const ART = ".artifacts/zk/claim";
// Códigos IBGE conferidos na API de localidades do IBGE.
const CANOAS = 4304606;
const ELDORADO_DO_SUL = 4306767;
const SAO_LEOPOLDO = 4318705;
const PORTO_ALEGRE = 4314902;
const PETROLINA = 2611101;
const U32 = 2n ** 32n;

// Campanha "Enchente RS": 4 municípios (completados até 8 repetindo o último), até R$ 800,00.
const ENCHENTE: Criteria = { municipios: [CANOAS, ELDORADO_DO_SUL, SAO_LEOPOLDO, PORTO_ALEGRE], rendaMax: 80_000 };

let calc: WitnessCalculator;
let sym: Map<string, number>;
let fams: Record<"canoas" | "limite" | "petrolina" | "acima" | "portoAlegre", RegistryFamily>;
let tree: MerkleTree;
let criteriaHash: bigint;
const scope = scopeOf(vectors.aidContractId, vectors.campaignId);
const recipientHash = recipientHashOf(vectors.recipient);

beforeAll(async () => {
  calc = await witnessCalculator(`${ART}/main_js`, "main.wasm");
  sym = readSym(`${ART}/main.sym`);
  fams = {
    canoas: await newRegistryFamily({ municipio: CANOAS, renda: 45_000 }),
    limite: await newRegistryFamily({ municipio: SAO_LEOPOLDO, renda: 80_000 }),
    petrolina: await newRegistryFamily({ municipio: PETROLINA, renda: 30_000 }),
    acima: await newRegistryFamily({ municipio: CANOAS, renda: 80_001 }),
    portoAlegre: await newRegistryFamily({ municipio: PORTO_ALEGRE, renda: 0 }),
  };
  tree = await buildTree(Object.values(fams).map((f) => f.leaf));
  criteriaHash = await criteriaHashOf(ENCHENTE);
});

function inputFor(f: RegistryFamily, criteria: Criteria = ENCHENTE, hash = criteriaHash) {
  const index = tree.leaves.indexOf(f.leaf);
  return claimInputV3({ family: f, path: tree.path(index), root: tree.root, scope, recipientHash, criteria, criteriaHash: hash });
}

/** Valor de um sinal no witness, pelo .sym (falha se o otimizador tiver eliminado o sinal). */
function signal(w: bigint[], name: string): bigint {
  const wire = sym.get(name);
  if (wire === undefined) throw new Error(`${name} não está no .sym`);
  return w[wire];
}

describe("circuito claim v3 (AidClaim(16, 8))", () => {
  it("família do cadastro que se encaixa nos critérios gera nullifierHash == P2(nullifierKey, scope)", async () => {
    const w = await calc.calculateWitness(inputFor(fams.canoas), true);
    expect(w[1]).toBe(await poseidon2(fams.canoas.nullifierKey, scope));
  });

  // Os fios vêm do .sym. O otimizador do circom elimina main.criteria.out (fica igual ao
  // sinal público criteriaHash); o witness só passa se os dois forem iguais, e o teste
  // "criteriaHash diferente ... falha", mais abaixo, mostra que a igualdade é conferida.
  it("compromisso, atributos, folha e criteriaHash calculados em TypeScript são os mesmos do circuito", async () => {
    const w = await calc.calculateWitness(inputFor(fams.canoas), true);
    expect(signal(w, "main.familyCommit.out")).toBe(fams.canoas.commitment);
    expect(signal(w, "main.attrs.out")).toBe(fams.canoas.attrs);
    expect(signal(w, "main.leaf.out")).toBe(fams.canoas.leaf);
    expect(signal(w, "main.criteria.h.in[0]")).toBe(await municipiosRoot(ENCHENTE.municipios));
    expect(signal(w, "main.criteriaHash")).toBe(criteriaHash);
  });

  it("renda igual ao limite passa (o limite é inclusivo)", async () => {
    await expect(calc.calculateWitness(inputFor(fams.limite), true)).resolves.toBeDefined();
  });

  it("lista com menos de 8 municípios, completada repetindo o último, passa para o último da lista", async () => {
    await expect(calc.calculateWitness(inputFor(fams.portoAlegre), true)).resolves.toBeDefined();
    const so = { municipios: [PORTO_ALEGRE], rendaMax: 1 };
    await expect(calc.calculateWitness(inputFor(fams.portoAlegre, so, await criteriaHashOf(so)), true)).resolves.toBeDefined();
  });

  it("família de município fora da lista não gera witness", async () => {
    await expect(calc.calculateWitness(inputFor(fams.petrolina), true)).rejects.toThrow();
  });

  it("família com renda acima do limite não gera witness", async () => {
    await expect(calc.calculateWitness(inputFor(fams.acima), true)).rejects.toThrow();
  });

  it("criteriaHash diferente do da lista e da renda máxima falha", async () => {
    await expect(calc.calculateWitness(inputFor(fams.canoas, ENCHENTE, criteriaHash + 1n), true)).rejects.toThrow();
    const outra = { municipios: [CANOAS, PETROLINA], rendaMax: 80_000 };
    await expect(calc.calculateWitness(inputFor(fams.canoas, ENCHENTE, await criteriaHashOf(outra)), true)).rejects.toThrow();
  });

  it("não dá para pôr o próprio município na lista nem subir a renda máxima mantendo o criteriaHash da campanha", async () => {
    const lista = inputFor(fams.petrolina);
    lista.municipios[7] = String(PETROLINA);
    await expect(calc.calculateWitness(lista, true)).rejects.toThrow();
    const renda = inputFor(fams.acima);
    renda.rendaMax = "80001";
    await expect(calc.calculateWitness(renda, true)).rejects.toThrow();
  });

  describe("renda e rendaMax fora de [0, 2^32)", () => {
    // Estes casos não saem das funções dos scripts (que recusam a faixa): folha, árvore e
    // criteriaHash são montados à mão, para que a única coisa errada seja a faixa.
    async function rawCase(renda: bigint, rendaMax: bigint) {
      const fam = await newFamily();
      const leaf = await poseidon2(fam.commitment, await poseidon2(BigInt(CANOAS), renda));
      const t = await buildTree([leaf]);
      const hm = await municipiosRoot([CANOAS]);
      return {
        nullifierKey: fam.nullifierKey.toString(),
        secret: fam.secret.toString(),
        municipio: String(CANOAS),
        renda: renda.toString(),
        pathSiblings: t.path(0).siblings.map(String),
        leafIndex: "0",
        municipios: Array(8).fill(String(CANOAS)),
        rendaMax: rendaMax.toString(),
        root: t.root.toString(),
        scope: scope.toString(),
        recipientHash: recipientHash.toString(),
        criteriaHash: (await poseidon2(hm, rendaMax)).toString(),
      };
    }

    it("controle: o mesmo caminho montado à mão, com valores na faixa, passa", async () => {
      await expect(calc.calculateWitness(await rawCase(U32 - 2n, U32 - 1n), true)).resolves.toBeDefined();
    });

    // A diferença rendaMax - renda cabe em 32 bits nos três casos: só a faixa de cada um recusa.
    it("renda >= 2^32 é recusada (renda = 2^32 + 1, rendaMax = 2^32 + 5)", async () => {
      await expect(calc.calculateWitness(await rawCase(U32 + 1n, U32 + 5n), true)).rejects.toThrow();
    });

    it("rendaMax >= 2^32 é recusada (renda = 10, rendaMax = 2^32 + 5)", async () => {
      await expect(calc.calculateWitness(await rawCase(10n, U32 + 5n), true)).rejects.toThrow();
    });

    it("renda 'negativa' (R - 1 no campo) é recusada mesmo com rendaMax = 10", async () => {
      await expect(calc.calculateWitness(await rawCase(R - 1n, 10n), true)).rejects.toThrow();
    });
  });

  it("falha com irmão errado no caminho", async () => {
    const input = inputFor(fams.canoas);
    input.pathSiblings[3] = (BigInt(input.pathSiblings[3]) + 1n).toString();
    await expect(calc.calculateWitness(input, true)).rejects.toThrow();
  });

  it("falha com nullifierKey de outra família", async () => {
    const input = inputFor(fams.canoas);
    input.nullifierKey = fams.limite.nullifierKey.toString();
    await expect(calc.calculateWitness(input, true)).rejects.toThrow();
  });

  it("falha com raiz errada", async () => {
    const input = inputFor(fams.canoas);
    input.root = (tree.root + 1n).toString();
    await expect(calc.calculateWitness(input, true)).rejects.toThrow();
  });

  it("falha com município ou renda diferentes dos cadastrados na folha", async () => {
    const municipio = inputFor(fams.canoas);
    municipio.municipio = String(PORTO_ALEGRE);
    await expect(calc.calculateWitness(municipio, true)).rejects.toThrow();
    const renda = inputFor(fams.canoas);
    renda.renda = "44999";
    await expect(calc.calculateWitness(renda, true)).rejects.toThrow();
  });

  // 65.537 = 2^16 + 1 tem os mesmos 16 bits baixos do índice 1 (a folha de fams.limite).
  it("falha com leafIndex = 2^16 + 1 (fora da árvore de profundidade 16, com os bits do índice certo)", async () => {
    const input = inputFor(fams.limite);
    expect(input.leafIndex).toBe("1");
    input.leafIndex = (2n ** 16n + 1n).toString();
    await expect(calc.calculateWitness(input, true)).rejects.toThrow();
  });

  it("falha quando leafIndex aponta para outra folha", async () => {
    const input = inputFor(fams.limite);
    input.leafIndex = "0";
    await expect(calc.calculateWitness(input, true)).rejects.toThrow();
  });

  it("os sinais públicos saem na ordem de PUBLIC_SIGNAL_ORDER_V3 (conferido no .sym)", () => {
    const text = readFileSync(`${ART}/main.sym`, "utf8");
    const witnessIndex = new Map(
      text.trim().split("\n").map((l) => {
        const [, w, , name] = l.split(",");
        return [name, Number(w)] as const;
      }),
    );
    PUBLIC_SIGNAL_ORDER_V3.forEach((name, i) => expect(witnessIndex.get(`main.${name}`)).toBe(i + 1));
  });
});

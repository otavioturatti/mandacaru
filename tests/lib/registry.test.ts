// v3: cadastro único com critérios por campanha. Confere as fórmulas do desenho
// (docs/design-v3.html) contra o Poseidon dos scripts, a regra de completar a lista de
// municípios até 8 repetindo o último e as faixas de renda e de município.
import { describe, expect, it } from "vitest";
import { newFamily } from "../../scripts/lib/family.ts";
import { poseidon2 } from "../../scripts/lib/poseidon.ts";
import {
  attrsOf,
  claimInputV3,
  criteriaHashOf,
  fitsCriteria,
  leafOf,
  MAX_MUNICIPIOS,
  municipiosRoot,
  newRegistryFamily,
  padMunicipios,
  PUBLIC_SIGNAL_ORDER_V3,
} from "../../scripts/lib/registry.ts";
import { buildTree } from "../../scripts/lib/tree.ts";

// Códigos IBGE conferidos na API de localidades do IBGE
// (servicodados.ibge.gov.br/api/v1/localidades/municipios/<código>).
const CANOAS = 4304606;
const ELDORADO_DO_SUL = 4306767;
const SAO_LEOPOLDO = 4318705;
const PORTO_ALEGRE = 4314902;
const PETROLINA = 2611101;

const U32 = 2 ** 32;

describe("lista de municípios da campanha", () => {
  it("completa até 8 repetindo o último", () => {
    expect(padMunicipios([CANOAS])).toEqual(Array(8).fill(CANOAS));
    expect(padMunicipios([CANOAS, ELDORADO_DO_SUL, SAO_LEOPOLDO])).toEqual([
      CANOAS,
      ELDORADO_DO_SUL,
      SAO_LEOPOLDO,
      SAO_LEOPOLDO,
      SAO_LEOPOLDO,
      SAO_LEOPOLDO,
      SAO_LEOPOLDO,
      SAO_LEOPOLDO,
    ]);
    const eight = [1100015, 1100023, 1100031, 1100049, 1100056, 1100064, 1100072, 1100080];
    expect(padMunicipios(eight)).toEqual(eight);
    expect(MAX_MUNICIPIOS).toBe(8);
  });

  it("não altera a lista recebida", () => {
    const list = [CANOAS, PORTO_ALEGRE];
    padMunicipios(list);
    expect(list).toEqual([CANOAS, PORTO_ALEGRE]);
  });

  it("recusa lista vazia e lista com mais de 8", () => {
    expect(() => padMunicipios([])).toThrow(RangeError);
    expect(() => padMunicipios(Array(9).fill(CANOAS))).toThrow(RangeError);
  });

  it("recusa código que não é de município do IBGE (7 dígitos)", () => {
    for (const bad of [0, 999_999, 10_000_000, 4304606.5, -4304606, Number.NaN]) {
      expect(() => padMunicipios([bad]), String(bad)).toThrow(RangeError);
    }
  });
});

describe("criteriaHash = P2(árvore de 8 folhas sobre os municípios, rendaMax)", () => {
  it("é a árvore de 8 folhas (nó = P2(esq, dir)) e, por cima, P2(raiz, rendaMax)", async () => {
    const m = [CANOAS, ELDORADO_DO_SUL, SAO_LEOPOLDO, PORTO_ALEGRE, PETROLINA, 2918407, 2504009, 2408003].map(BigInt);
    const l1 = [await poseidon2(m[0], m[1]), await poseidon2(m[2], m[3]), await poseidon2(m[4], m[5]), await poseidon2(m[6], m[7])];
    const l2 = [await poseidon2(l1[0], l1[1]), await poseidon2(l1[2], l1[3])];
    const hm = await poseidon2(l2[0], l2[1]);
    expect(await municipiosRoot(m.map(Number))).toBe(hm);
    expect(await criteriaHashOf({ municipios: m.map(Number), rendaMax: 80_000 })).toBe(await poseidon2(hm, 80_000n));
  });

  it("lista curta tem o mesmo hash da lista completada repetindo o último", async () => {
    const short = { municipios: [CANOAS, ELDORADO_DO_SUL, SAO_LEOPOLDO], rendaMax: 80_000 };
    const padded = { municipios: padMunicipios(short.municipios), rendaMax: 80_000 };
    expect(await criteriaHashOf(short)).toBe(await criteriaHashOf(padded));
    // Completar com outro município (o primeiro, no lugar do último) dá outro hash.
    const other = { municipios: [CANOAS, ELDORADO_DO_SUL, SAO_LEOPOLDO, CANOAS, CANOAS, CANOAS, CANOAS, CANOAS], rendaMax: 80_000 };
    expect(await criteriaHashOf(short)).not.toBe(await criteriaHashOf(other));
  });

  it("depende da ordem dos municípios e da renda máxima", async () => {
    const a = await criteriaHashOf({ municipios: [CANOAS, PORTO_ALEGRE], rendaMax: 80_000 });
    expect(await criteriaHashOf({ municipios: [PORTO_ALEGRE, CANOAS], rendaMax: 80_000 })).not.toBe(a);
    expect(await criteriaHashOf({ municipios: [CANOAS, PORTO_ALEGRE], rendaMax: 80_001 })).not.toBe(a);
  });

  it("aceita rendaMax de 0 a 2^32 - 1 e recusa fora disso", async () => {
    await expect(criteriaHashOf({ municipios: [CANOAS], rendaMax: 0 })).resolves.toBeTypeOf("bigint");
    await expect(criteriaHashOf({ municipios: [CANOAS], rendaMax: U32 - 1 })).resolves.toBeTypeOf("bigint");
    for (const bad of [U32, -1, 1.5]) {
      await expect(criteriaHashOf({ municipios: [CANOAS], rendaMax: bad }), String(bad)).rejects.toThrow(RangeError);
    }
  });
});

describe("família do cadastro (folha = P2(P2(nullifierKey, secret), P2(municipio, renda)))", () => {
  it("newRegistryFamily guarda município e renda e calcula compromisso, atributos e folha", async () => {
    const f = await newRegistryFamily({ municipio: CANOAS, renda: 45_000 });
    expect(f.municipio).toBe(CANOAS);
    expect(f.renda).toBe(45_000);
    expect(f.commitment).toBe(await poseidon2(f.nullifierKey, f.secret));
    expect(f.attrs).toBe(await poseidon2(BigInt(CANOAS), 45_000n));
    expect(f.leaf).toBe(await poseidon2(f.commitment, f.attrs));
    expect(await attrsOf({ municipio: CANOAS, renda: 45_000 })).toBe(f.attrs);
    expect(await leafOf(f.commitment, { municipio: CANOAS, renda: 45_000 })).toBe(f.leaf);
  });

  it("o órgão calcula a mesma folha só com o compromisso que a família entrega", async () => {
    const fam = await newFamily();
    const leaf = await leafOf(fam.commitment, { municipio: PETROLINA, renda: 0 });
    expect(leaf).toBe(await poseidon2(await poseidon2(fam.nullifierKey, fam.secret), await poseidon2(BigInt(PETROLINA), 0n)));
  });

  it("recusa renda fora de [0, 2^32) e município que não é código IBGE", async () => {
    await expect(newRegistryFamily({ municipio: CANOAS, renda: U32 - 1 })).resolves.toBeDefined();
    for (const renda of [U32, -1, 0.5]) {
      await expect(newRegistryFamily({ municipio: CANOAS, renda }), String(renda)).rejects.toThrow(RangeError);
      await expect(attrsOf({ municipio: CANOAS, renda }), String(renda)).rejects.toThrow(RangeError);
    }
    await expect(newRegistryFamily({ municipio: 123, renda: 0 })).rejects.toThrow(RangeError);
  });

  it("fitsCriteria: município na lista e renda até o limite, inclusive", () => {
    const c = { municipios: [CANOAS, PORTO_ALEGRE], rendaMax: 80_000 };
    expect(fitsCriteria({ municipio: PORTO_ALEGRE, renda: 80_000 }, c)).toBe(true);
    expect(fitsCriteria({ municipio: PORTO_ALEGRE, renda: 80_001 }, c)).toBe(false);
    expect(fitsCriteria({ municipio: PETROLINA, renda: 0 }, c)).toBe(false);
  });
});

describe("entradas da prova v3", () => {
  it("têm os nomes dos sinais do circuito, em decimal, com a lista completada até 8", async () => {
    const f = await newRegistryFamily({ municipio: SAO_LEOPOLDO, renda: 70_000 });
    const tree = await buildTree([1n, f.leaf, 3n]);
    const criteria = { municipios: [CANOAS, SAO_LEOPOLDO], rendaMax: 80_000 };
    const criteriaHash = await criteriaHashOf(criteria);
    const input = claimInputV3({ family: f, path: tree.path(1), root: tree.root, scope: 5n, recipientHash: 6n, criteria, criteriaHash });
    expect(Object.keys(input).sort()).toEqual(
      [
        "nullifierKey",
        "secret",
        "municipio",
        "renda",
        "pathSiblings",
        "leafIndex",
        "municipios",
        "rendaMax",
        "root",
        "scope",
        "recipientHash",
        "criteriaHash",
      ].sort(),
    );
    expect(input.nullifierKey).toBe(f.nullifierKey.toString());
    expect(input.secret).toBe(f.secret.toString());
    expect(input.municipio).toBe(String(SAO_LEOPOLDO));
    expect(input.renda).toBe("70000");
    expect(input.leafIndex).toBe("1");
    expect(input.pathSiblings).toEqual(tree.path(1).siblings.map(String));
    expect(input.municipios).toEqual(padMunicipios(criteria.municipios).map(String));
    expect(input.rendaMax).toBe("80000");
    expect([input.root, input.scope, input.recipientHash, input.criteriaHash]).toEqual([
      tree.root.toString(),
      "5",
      "6",
      criteriaHash.toString(),
    ]);
  });

  it("a ordem dos sinais públicos é nullifierHash, root, scope, recipientHash, criteriaHash", () => {
    expect(PUBLIC_SIGNAL_ORDER_V3).toEqual(["nullifierHash", "root", "scope", "recipientHash", "criteriaHash"]);
  });
});

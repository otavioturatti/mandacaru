// Provas reais do circuito claim v3 pelo caminho dos scripts (proveRegistryClaim, que usa
// o proveCircuit do Caatinga e as chaves de .artifacts/zk/claim/). Todas as provas ficam
// neste arquivo porque o proveCircuit grava proof.json e public.json na pasta dos
// artefatos: dois arquivos de teste provando ao mesmo tempo disputariam esses arquivos.
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as snarkjs from "snarkjs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import vectors from "../vectors/encoding.json" with { type: "json" };
import { recipientHashOf, scopeOf } from "../../scripts/lib/field.ts";
import { CLAIM } from "../../scripts/lib/proof.ts";
import {
  criteriaHashOf,
  newRegistryFamily,
  proveRegistryClaim,
  type Criteria,
  type RegistryFamily,
  type RegistryProof,
} from "../../scripts/lib/registry.ts";
import { buildTree, type MerkleTree } from "../../scripts/lib/tree.ts";

/** Todos os arquivos de `dir`, com as subpastas. */
function filesUnder(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: "utf8" })
    .map((f) => join(dir, f))
    .filter((f) => statSync(f).isFile());
}

/**
 * Formas em que um segredo apareceria num arquivo: decimal (input e JSON), hexadecimal,
 * e os 32 bytes em little-endian (o formato binário do witness, `.wtns`) e em big-endian.
 */
function encodings(x: bigint): Buffer[] {
  const be = Buffer.from(x.toString(16).padStart(64, "0"), "hex");
  return [Buffer.from(x.toString()), Buffer.from(x.toString(16)), be, Buffer.from(be).reverse()];
}

const ENCHENTE: Criteria = { municipios: [4304606, 4306767, 4318705, 4314902], rendaMax: 80_000 };
const scope = scopeOf(vectors.aidContractId, vectors.campaignId);
const recipientHash = recipientHashOf(vectors.recipient);
const vk = JSON.parse(readFileSync(`${CLAIM.artifactsDir}/verification_key.json`, "utf8"));
let fams: RegistryFamily[];
let tree: MerkleTree;
let proved: RegistryProof;
let seconds: number;
let leftovers: string[];
let leftoverBytes: Buffer[];

afterAll(async () => {
  // O snarkjs deixa as threads da curva abertas; sem isto o vitest não encerra.
  await (globalThis as { curve_bls12381?: { terminate(): Promise<void> } }).curve_bls12381?.terminate();
});

beforeAll(async () => {
  fams = [
    await newRegistryFamily({ municipio: 2611101, renda: 20_000 }),
    await newRegistryFamily({ municipio: 4318705, renda: 61_234 }),
    await newRegistryFamily({ municipio: 4304606, renda: 99_000 }),
  ];
  tree = await buildTree(fams.map((f) => f.leaf));
  // Um diretório temporário só desta prova: a pasta dos segredos (withSecretDir) e o
  // snarkjs, que roda num processo filho e herda o TMPDIR, gravariam aqui.
  const tmp = mkdtempSync(join(tmpdir(), "mandacaru-prove-tmp-"));
  const oldTmp = process.env.TMPDIR;
  process.env.TMPDIR = tmp;
  try {
    const started = Date.now();
    proved = await proveRegistryClaim({ family: fams[1], tree, criteria: ENCHENTE, scope, recipientHash });
    seconds = (Date.now() - started) / 1000;
    leftovers = [...filesUnder(CLAIM.artifactsDir), ...filesUnder(tmp)];
    leftoverBytes = leftovers.map((f) => readFileSync(f));
  } finally {
    if (oldTmp === undefined) delete process.env.TMPDIR;
    else process.env.TMPDIR = oldTmp;
    rmSync(tmp, { recursive: true, force: true });
  }
}, 120_000);

describe("prova v3 (proveRegistryClaim)", () => {
  it("é aceita pelo verificador do snarkjs com os 5 sinais públicos esperados", async () => {
    console.log(`prova v3 em ${seconds.toFixed(1)} s`);
    expect(proved.publicSignals.map(BigInt)).toEqual([
      proved.nullifierHash,
      tree.root,
      scope,
      recipientHash,
      await criteriaHashOf(ENCHENTE),
    ]);
    expect(await snarkjs.groth16.verify(vk, proved.publicSignals, proved.proof)).toBe(true);
    expect([proved.bytes.a.length, proved.bytes.b.length, proved.bytes.c.length]).toEqual([96, 192, 96]);
  });

  it.each([0, 1, 2, 3, 4])("com o sinal público %i trocado, a mesma prova é recusada", async (i) => {
    const other = [...proved.publicSignals];
    other[i] = (BigInt(other[i]) + 1n).toString();
    expect(await snarkjs.groth16.verify(vk, other, proved.proof)).toBe(false);
  });

  it("com o criteriaHash de outra campanha (outra renda máxima), a mesma prova é recusada", async () => {
    const other = [...proved.publicSignals];
    other[4] = (await criteriaHashOf({ ...ENCHENTE, rendaMax: 100_000 })).toString();
    expect(await snarkjs.groth16.verify(vk, other, proved.proof)).toBe(false);
  });

  it("recusa antes de provar família fora do cadastro, de outro município ou acima do limite", async () => {
    const fora = await newRegistryFamily({ municipio: 4304606, renda: 1 });
    await expect(proveRegistryClaim({ family: fora, tree, criteria: ENCHENTE, scope, recipientHash })).rejects.toThrow(
      "não está no cadastro",
    );
    await expect(proveRegistryClaim({ family: fams[0], tree, criteria: ENCHENTE, scope, recipientHash })).rejects.toThrow(
      "município fora da lista",
    );
    await expect(proveRegistryClaim({ family: fams[2], tree, criteria: ENCHENTE, scope, recipientHash })).rejects.toThrow(
      "renda acima do limite",
    );
  });

  // O que o teste confere é o que sobra no disco depois da prova. Um arquivo gravado e
  // apagado no meio dela não aparece aqui; que o witness fica na memória é o que o
  // `snarkjs groth16 fullprove` faz.
  it("não sobra .wtns nem arquivo com os segredos da família em .artifacts/zk/claim/ (com subpastas) nem no diretório temporário da prova", () => {
    expect(leftovers.filter((f) => f.endsWith(".wtns"))).toEqual([]);
    const secrets = [fams[1].secret, fams[1].nullifierKey].flatMap(encodings);
    leftovers.forEach((f, i) => {
      for (const s of secrets) expect(leftoverBytes[i].includes(s), `${f} contém um segredo da família`).toBe(false);
    });
  });
});

// O script da família (v3) não pergunta à rede se o próprio nullifier já foi gasto:
// quem opera o RPC veria o nullifier e o IP, e depois o mesmo nullifier no saque.
// Ela só lê o que é igual para todas as famílias (as folhas do cadastro e a situação da
// campanha). O teste roda o makeClaim até gravar o pacote, com a rede (stellar.ts) e a
// prova simulados, para pegar uma leitura a mais em qualquer ponto, inclusive depois da
// prova. Roda com o destinatário dado e sem ele (o script cria a carteira nova), e confere
// que a árvore é a do cadastro na abertura (as `enrolled` primeiras folhas), que os
// critérios vêm do stats na ordem gravada e que uma família cadastrada depois da abertura
// é recusada antes de qualquer prova.
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Keypair } from "@stellar/stellar-sdk";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RegistryFamily } from "../../scripts/lib/registry.ts";

const state = vi.hoisted(() => ({
  calls: [] as string[],
  leaves: [] as bigint[],
  enrolled: 0,
  municipios: [] as number[],
  rendaMax: 0,
  proved: [] as { municipios: number[]; leaves: readonly bigint[] }[],
}));

vi.mock("../../scripts/lib/stellar.ts", () => ({
  contractId: () => "CCJXDVSJ3IV2H5JAFEIB3QEPV3NWIDWBP2R5R7FEWXMTOUHKAR7LI4PL",
  clientFor: async () => ({}),
  read: async (_client: unknown, method: string, args: { page?: number }) => {
    state.calls.push(method);
    if (method === "leaves") return args.page === 0 ? state.leaves : [];
    if (method === "stats") {
      const { buildTree } = await import("../../scripts/lib/tree.ts");
      const { criteriaHashOf } = await import("../../scripts/lib/registry.ts");
      return {
        root: (await buildTree(state.leaves.slice(0, state.enrolled))).root,
        enrolled: state.enrolled,
        claimed: 0,
        max_claims: state.enrolled,
        municipios: state.municipios,
        renda_max: state.rendaMax,
        criteria_hash: await criteriaHashOf({ municipios: state.municipios, rendaMax: state.rendaMax }),
      };
    }
    throw new Error(`leitura inesperada: ${method}`);
  },
}));
// A prova de verdade leva segundos e precisa das chaves do circuito; os testes do circuito
// (tests/circuit, tests/lib/registry.test.ts) já a cobrem. Aqui ela registra o que recebeu.
vi.mock("../../scripts/lib/registry.ts", async (importOriginal) => {
  const real = await importOriginal<typeof import("../../scripts/lib/registry.ts")>();
  return {
    ...real,
    proveRegistryClaim: async (p: Parameters<typeof real.proveRegistryClaim>[0]) => {
      state.proved.push({ municipios: [...p.criteria.municipios], leaves: p.tree.leaves });
      return { proof: {}, publicSignals: [], bytes: { a: Buffer.alloc(96), b: Buffer.alloc(192), c: Buffer.alloc(96) }, nullifierHash: 7n, criteriaHash: 0n };
    },
  };
});

const CANOAS = 4304606;
const PORTO_ALEGRE = 4314902;
const PATOS = 2510808;

afterEach(() => {
  if (process.env.MANDACARU_SECRETS_DIR) rmSync(process.env.MANDACARU_SECRETS_DIR, { recursive: true, force: true });
  delete process.env.MANDACARU_SECRETS_DIR;
  state.calls.length = 0;
  state.proved.length = 0;
});

/** Três famílias no cadastro, as duas primeiras antes da abertura; e o makeClaim carregado. */
async function prepare(): Promise<{ makeClaim: typeof import("../../scripts/lib/make-claim.ts").makeClaim; families: RegistryFamily[] }> {
  process.env.MANDACARU_SECRETS_DIR = mkdtempSync(join(tmpdir(), "mandacaru-"));
  const { newRegistryFamily } = await import("../../scripts/lib/registry.ts");
  const families = [
    await newRegistryFamily({ municipio: CANOAS, renda: 50_000 }),
    await newRegistryFamily({ municipio: PATOS, renda: 30_000 }),
    await newRegistryFamily({ municipio: CANOAS, renda: 20_000 }),
  ];
  state.leaves = families.map((f) => f.leaf);
  state.enrolled = 2;
  // Ordem gravada pelo contrato, diferente da ordem "natural" dos códigos.
  state.municipios = [PORTO_ALEGRE, CANOAS];
  state.rendaMax = 80_000;
  return { makeClaim: (await import("../../scripts/lib/make-claim.ts")).makeClaim, families };
}

describe("makeClaim v3 (o lado da família)", () => {
  it("com destinatário dado: lê só as folhas e o stats, nunca o is_spent do próprio nullifier", async () => {
    const { makeClaim, families } = await prepare();
    const recipient = Keypair.random().publicKey();
    const { pkg } = await makeClaim({ campaignId: 1, family: 1, recipient, familyData: families[0] });
    expect(pkg).toMatchObject({ campaign_id: 1, recipient });
    expect(state.calls).toEqual(["leaves", "stats"]);
  });

  it("sem destinatário (cria a carteira nova, o padrão do familia:prove): as mesmas leituras, e nenhuma outra", async () => {
    const { makeClaim, families } = await prepare();
    const { pkg } = await makeClaim({ campaignId: 1, family: 1, familyData: families[0] });
    expect(pkg.recipient).toMatch(/^G[A-Z2-7]{55}$/);
    expect(existsSync(join(process.env.MANDACARU_SECRETS_DIR!, "wallets", `${pkg.recipient}.json`))).toBe(true);
    expect(state.calls).toEqual(["leaves", "stats"]);
  });

  it("prova com a árvore da abertura (só as enrolled primeiras folhas) e os municípios na ordem do stats", async () => {
    const { makeClaim, families } = await prepare();
    await makeClaim({ campaignId: 1, family: 1, recipient: Keypair.random().publicKey(), familyData: families[0] });
    expect(state.proved).toHaveLength(1);
    expect(state.proved[0].municipios).toEqual([PORTO_ALEGRE, CANOAS]);
    expect(state.proved[0].leaves).toEqual(state.leaves.slice(0, 2));
  });

  it("família cadastrada depois da abertura: recusa antes de provar, dizendo por quê", async () => {
    const { makeClaim, families } = await prepare();
    await expect(
      makeClaim({ campaignId: 1, family: 3, recipient: Keypair.random().publicKey(), familyData: families[2] }),
    ).rejects.toThrow(/cadastrada depois da abertura/);
    expect(state.proved).toHaveLength(0);
  });

  it("hash dos critérios gravado diferente do calculado: recusa antes de provar", async () => {
    const { makeClaim, families } = await prepare();
    const stellar = await import("../../scripts/lib/stellar.ts");
    const spy = vi.spyOn(stellar, "read").mockImplementation(async (_c, method, args) => {
      if (method === "leaves") return (args as { page: number }).page === 0 ? state.leaves : [];
      const { buildTree } = await import("../../scripts/lib/tree.ts");
      return { root: (await buildTree(state.leaves.slice(0, 2))).root, enrolled: 2, claimed: 0, max_claims: 2, municipios: state.municipios, renda_max: state.rendaMax, criteria_hash: 1n };
    });
    await expect(
      makeClaim({ campaignId: 1, family: 1, recipient: Keypair.random().publicKey(), familyData: families[0] }),
    ).rejects.toThrow(/hash dos critérios/);
    expect(state.proved).toHaveLength(0);
    spy.mockRestore();
  });
});

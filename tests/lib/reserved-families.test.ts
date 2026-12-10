// As famílias reservadas para as fraudes da demonstração (ATTACK_FAMILIES: 3 e 15) nunca
// sacam: o nullifier delas já foi a transações FAILED, e um saque ligaria a carteira nova
// a elas. Aqui se roda o próprio familia:prove (com o makeClaim simulado) e a escolha de
// famílias livres dos ataques e da demo (unclaimedFamily, com a rede simulada).
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const AID = "CCJXDVSJ3IV2H5JAFEIB3QEPV3NWIDWBP2R5R7FEWXMTOUHKAR7LI4PL";
const CANOAS = 4304606;
const CAMPAIGN = 1;

const state = vi.hoisted(() => ({
  proved: [] as Array<{ campaignId: number; family: number }>,
  leaves: [] as bigint[],
  spent: new Set<bigint>(),
}));

vi.mock("../../scripts/lib/make-claim.ts", () => ({
  makeClaim: async (opts: { campaignId: number; family: number }) => {
    state.proved.push({ campaignId: opts.campaignId, family: opts.family });
    return { file: "pacote.json", pkg: { recipient: "G".padEnd(56, "A"), nullifier_hash: "7" }, seconds: 1 };
  },
}));

vi.mock("../../scripts/lib/stellar.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../scripts/lib/stellar.ts")>()),
  contractId: () => AID,
  clientFor: async () => ({}),
  read: async (_client: unknown, method: string, args: { page?: number; nullifier_hash?: bigint }) => {
    if (method === "leaves") return args.page === 0 ? state.leaves : [];
    if (method === "stats") return { enrolled: state.leaves.length, municipios: [CANOAS], renda_max: 50_000 };
    if (method === "is_spent") return state.spent.has(BigInt(args.nullifier_hash!));
    throw new Error(`leitura inesperada: ${method}`);
  },
}));

/** Roda scripts/familia/prove.ts com `--family n`, como o npm run familia:prove. */
async function runProve(n: number): Promise<unknown> {
  const argv = process.argv;
  process.argv = [argv[0], "scripts/familia/prove.ts", "--family", String(n), "--campaign", String(CAMPAIGN)];
  vi.resetModules();
  try {
    await import("../../scripts/familia/prove.ts");
    return undefined;
  } catch (e) {
    return e;
  } finally {
    process.argv = argv;
  }
}

describe("familia:prove recusa as famílias reservadas para as fraudes", () => {
  it.each([3, 15])("a família %i é recusada antes de qualquer prova", async (n) => {
    state.proved.length = 0;
    const error = await runProve(n);
    expect(String(error)).toMatch(new RegExp(`a família ${n} é reservada para as fraudes`));
    expect(state.proved).toEqual([]);
  });

  it("uma família que não é reservada segue para a prova", async () => {
    state.proved.length = 0;
    expect(await runProve(4)).toBeUndefined();
    expect(state.proved).toEqual([{ campaignId: CAMPAIGN, family: 4 }]);
  });
});

describe("a escolha de famílias livres (unclaimedFamily) pula as reservadas", () => {
  beforeAll(async () => {
    process.env.MANDACARU_SECRETS_DIR = mkdtempSync(join(tmpdir(), "mandacaru-"));
    const { newRegistryFamily } = await import("../../scripts/lib/registry.ts");
    const { saveRegistry } = await import("../../scripts/lib/registry-store.ts");
    // 16 famílias, todas de Canoas e dentro do limite: todas se encaixam na campanha.
    const families = [];
    for (let i = 0; i < 16; i++) families.push({ ...(await newRegistryFamily({ municipio: CANOAS, renda: 10_000 + i })), lote: "lote1" as const });
    saveRegistry(families);
    state.leaves = families.map((f) => f.leaf);
  });

  afterAll(() => {
    rmSync(process.env.MANDACARU_SECRETS_DIR!, { recursive: true, force: true });
    delete process.env.MANDACARU_SECRETS_DIR;
  });

  it("percorrendo todas as livres, nunca devolve a 3 nem a 15", async () => {
    const { unclaimedFamily } = await import("../../scripts/attack/common.ts");
    state.spent.clear();
    const found: number[] = [];
    for (let skip = 0; skip < 16; skip++) {
      const n = await unclaimedFamily(CAMPAIGN, skip).catch(() => undefined);
      if (n === undefined) break;
      found.push(n);
    }
    expect(found).toEqual([1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16]);
  });

  it("com as famílias 1 e 2 já sacadas, a primeira livre é a 4, não a reservada 3", async () => {
    const { unclaimedFamily } = await import("../../scripts/attack/common.ts");
    const { loadRegistry } = await import("../../scripts/lib/registry-store.ts");
    const { poseidon2 } = await import("../../scripts/lib/poseidon.ts");
    const { scopeOf } = await import("../../scripts/lib/field.ts");
    const registry = loadRegistry();
    state.spent.clear();
    for (const n of [1, 2]) state.spent.add(await poseidon2(registry[n - 1].nullifierKey, scopeOf(AID, CAMPAIGN)));
    expect(await unclaimedFamily(CAMPAIGN, 0)).toBe(4);
  });
});

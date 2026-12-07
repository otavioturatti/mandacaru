// O script da família não pergunta à rede se o próprio nullifier já foi gasto:
// quem opera o RPC veria o nullifier e o IP, e depois o mesmo nullifier no saque.
// Ela só lê o que é igual para todas as famílias (a lista e os totais). O teste roda o
// makeClaim até gravar o pacote, com a rede (stellar.ts), o arquivo das famílias e a
// prova simulados, para pegar uma leitura a mais em qualquer ponto, inclusive depois da
// prova. Roda nos dois caminhos: com o destinatário dado e sem ele, quando o script cria
// a carteira nova (o padrão do `npm run familia:prove`, sem --recipient).
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Keypair } from "@stellar/stellar-sdk";
import { afterEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ calls: [] as string[], family: undefined as unknown, commitment: 0n }));

vi.mock("../../scripts/lib/stellar.ts", () => ({
  contractId: () => "CCJXDVSJ3IV2H5JAFEIB3QEPV3NWIDWBP2R5R7FEWXMTOUHKAR7LI4PL",
  clientFor: async () => ({}),
  read: async (_client: unknown, method: string) => {
    state.calls.push(method);
    if (method === "commitments") return [state.commitment];
    if (method === "stats") {
      const { buildTree } = await import("../../scripts/lib/tree.ts");
      return { root: (await buildTree([state.commitment])).root, enrolled: 1, claimed: 0 };
    }
    throw new Error(`leitura inesperada: ${method}`);
  },
}));
vi.mock("../../scripts/lib/family.ts", () => ({ loadFamilies: () => [state.family] }));
// A prova de verdade leva segundos e precisa das chaves do circuito. Aqui ela devolve os
// sinais públicos que o circuito daria para o input que o script gravou.
vi.mock("../../scripts/lib/proof.ts", () => ({
  proveClaim: async (inputPath: string) => {
    const { readFileSync } = await import("node:fs");
    const { poseidon2 } = await import("../../scripts/lib/poseidon.ts");
    const input = JSON.parse(readFileSync(inputPath, "utf8"));
    const nullifierHash = await poseidon2(BigInt(input.nullifierKey), BigInt(input.scope));
    return { proof: {}, publicSignals: [nullifierHash.toString(), input.root, input.scope, input.recipientHash] };
  },
  proofBytes: () => ({ a: Buffer.alloc(96), b: Buffer.alloc(192), c: Buffer.alloc(96) }),
}));

afterEach(() => {
  if (process.env.MANDACARU_SECRETS_DIR) rmSync(process.env.MANDACARU_SECRETS_DIR, { recursive: true, force: true });
  delete process.env.MANDACARU_SECRETS_DIR;
  state.calls.length = 0;
});

/** Uma família nova, num MANDACARU_SECRETS_DIR temporário, e o makeClaim já carregado. */
async function prepare() {
  process.env.MANDACARU_SECRETS_DIR = mkdtempSync(join(tmpdir(), "mandacaru-"));
  const { newFamily } = await vi.importActual<typeof import("../../scripts/lib/family.ts")>("../../scripts/lib/family.ts");
  const family = await newFamily();
  state.family = family;
  state.commitment = family.commitment;
  return (await import("../../scripts/lib/make-claim.ts")).makeClaim;
}

describe("makeClaim (o lado da família)", () => {
  it("com destinatário dado: do começo ao pacote gravado, lê só a lista e os totais, nunca o is_spent do próprio nullifier", async () => {
    const makeClaim = await prepare();
    const recipient = Keypair.random().publicKey();
    const { pkg } = await makeClaim({ campaignId: 1, family: 1, recipient });
    expect(pkg).toMatchObject({ campaign_id: 1, recipient });
    expect(state.calls).toEqual(["commitments", "stats"]);
  });

  it("sem destinatário (cria a carteira nova, o padrão do familia:prove): as mesmas leituras, e nenhuma outra", async () => {
    const makeClaim = await prepare();
    const { pkg } = await makeClaim({ campaignId: 1, family: 1 });
    expect(pkg.recipient).toMatch(/^G[A-Z2-7]{55}$/);
    expect(existsSync(join(process.env.MANDACARU_SECRETS_DIR!, "wallets", `${pkg.recipient}.json`))).toBe(true);
    expect(state.calls).toEqual(["commitments", "stats"]);
  });
});

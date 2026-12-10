// Modo de reserva do site (web/src/lib/reserve.ts e as decisões de web/src/lib/decisions.ts):
// quando ele liga, qual credencial ele escolhe, por onde passam as fraudes, os sinais que o
// aid montaria (e os que cada fraude troca), a prova real que o verifier aceita e recusa, e
// as chamadas à rede, que são só simulações. A rede é simulada aqui; o teste contra a
// testnet é o scripts/site/e2e-reserva.ts, que também só simula.
import { readFileSync } from "node:fs";
import { Keypair } from "@stellar/stellar-sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import encodingVectors from "../vectors/encoding.json" with { type: "json" };

type Call = { kind: string; contract?: string; signer?: string; method?: string; args?: Record<string, unknown> };
const calls = vi.hoisted(() => [] as Call[]);
/** O que o verifier simulado aceita: os sinais esperados, com a prova sem adulteração (C diferente de A). */
const accepts = vi.hoisted(() => ({ signals: [] as bigint[] }));

vi.mock("../../scripts/lib/shared/stellar.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../scripts/lib/shared/stellar.ts")>();
  return {
    ...actual,
    clientAt: async (contract: string, signer?: Keypair) => {
      calls.push({ kind: "client", contract, signer: signer?.publicKey() });
      return { contract, signer: signer?.publicKey() };
    },
    invoke: async (client: { contract: string }, method: string, args: Record<string, unknown>) => {
      calls.push({ kind: "invoke", contract: client.contract, method, args });
      throw new Error("o modo de reserva não envia nada");
    },
    read: async (client: { contract: string; signer?: string }, method: string, args: Record<string, unknown>) => {
      calls.push({ kind: "read", contract: client.contract, signer: client.signer, method, args });
      if (method === "verify_proof_embedded") {
        const proof = args.proof as { a: Buffer; c: Buffer };
        const signals = args.pub_signals as bigint[];
        return !proof.c.equals(proof.a) && signals.length === 5 && signals.every((s, i) => s === accepts.signals[i]);
      }
      if (method === "claim") throw new actual.ContractCallError("claim", 7, "AlreadyClaimed");
      if (method === "stats") return { root: 1001n, criteria_hash: 2002n };
      throw new Error(`leitura inesperada: ${method}`);
    },
  };
});

// O proveFor de verdade (carteira, árvore, circuito e prova) é testado em site.test.ts; aqui, o pacote é fixo.
const proved = vi.hoisted(() => ({ value: undefined as unknown }));
vi.mock("../../web/src/lib/claim.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../web/src/lib/claim.ts")>();
  return {
    ...actual,
    proveFor: async (opts: { onStep?: (e: { id: string; status: string }) => void }) => {
      for (const id of ["wallet", "tree", "circuit", "prove"]) {
        opts.onStep?.({ id, status: "running" });
        opts.onStep?.({ id, status: "done" });
      }
      return proved.value;
    },
  };
});

const { CONTRACTS, DEMO_CAMPAIGN, OTHER_CAMPAIGN } = await import("../../web/src/config.ts");
const { claimArgs, claimPackage } = await import("../../scripts/lib/shared/claim.ts");
const { recipientHashOf, scopeOf } = await import("../../scripts/lib/shared/encoding.ts");
const { attackRoute, pickReserveCredential, reserveFromUrl, reserveReason } = await import("../../web/src/lib/decisions.ts");
const { aidSignals, changedSignals, crossAtVerifier, forgedAtVerifier, runReserve, swapAtVerifier } = await import("../../web/src/lib/reserve.ts");
const { hasKey, keysOf, setLang, t } = await import("../../web/src/i18n.ts");
type ProvedPackage = import("../../web/src/lib/claim.ts").ProvedPackage;

beforeEach(() => {
  calls.length = 0;
});

describe("quando o modo de reserva liga", () => {
  it("sem credencial livre, liga sozinho, mesmo que o visitante tenha desligado", () => {
    expect(reserveReason({ exhausted: true, chosen: false, fromUrl: false })).toBe("exhausted");
    expect(reserveReason({ exhausted: true, chosen: true, fromUrl: true })).toBe("exhausted");
  });

  it("com credencial livre, só se o visitante pedir: pela caixa ou pelo endereço", () => {
    expect(reserveReason({ exhausted: false, chosen: false, fromUrl: false })).toBeUndefined();
    expect(reserveReason({ exhausted: false, chosen: true, fromUrl: false })).toBe("chosen");
    expect(reserveReason({ exhausted: false, chosen: true, fromUrl: true })).toBe("url");
    // Desligado pela caixa depois de abrir com ?reserva=1: desligado.
    expect(reserveReason({ exhausted: false, chosen: false, fromUrl: true })).toBeUndefined();
  });

  it("?reserva=1 (e variações) no endereço pede o modo; ausente, 0 ou outro valor, não", () => {
    for (const on of ["?reserva=1", "?reserva", "?reserva=", "?reserva=sim", "?reserva=TRUE", "?lang=en&reserva=1", "?reserva=yes"]) {
      expect(reserveFromUrl(on), on).toBe(true);
    }
    for (const off of ["", "?lang=en", "?reserva=0", "?reserva=nao", "?reserva=false", "?reservas=1"]) {
      expect(reserveFromUrl(off), off).toBe(false);
    }
  });
});

describe("a credencial do modo de reserva", () => {
  const keep = (ns: number[]) => ns;
  const freeSet = (free: number[]) => async (n: number) => free.includes(n);

  it("prefere uma que já sacou, diferente da selecionada, e para de perguntar quando acha", async () => {
    const asked: number[] = [];
    const isFree = async (n: number) => {
      asked.push(n);
      return n !== 3;
    };
    expect(await pickReserveCredential({ candidates: [1, 2, 3, 4], selected: 1, isFree, shuffle: keep })).toEqual({ kind: "spent", number: 3 });
    expect(asked).toEqual([2, 3]);
  });

  it("se só a selecionada sacou, fica com ela", async () => {
    expect(await pickReserveCredential({ candidates: [1, 2, 3], selected: 2, isFree: freeSet([1, 3]), shuffle: keep })).toEqual({
      kind: "spent",
      number: 2,
    });
  });

  it("se nenhuma sacou ainda, uma livre (o aid aceitaria, mas nada é enviado)", async () => {
    expect(await pickReserveCredential({ candidates: [1, 2, 3], selected: 2, isFree: freeSet([1, 2, 3]), shuffle: keep })).toEqual({
      kind: "free",
      number: 1,
    });
    expect(await pickReserveCredential({ candidates: [2], selected: 2, isFree: freeSet([2]), shuffle: keep })).toEqual({ kind: "free", number: 2 });
  });

  it("todas sacadas: qualquer uma serve, inclusive com a selecionada de fora das regras", async () => {
    expect(await pickReserveCredential({ candidates: [5, 6], selected: 99, isFree: freeSet([]), shuffle: keep })).toEqual({ kind: "spent", number: 5 });
  });

  it("sem candidatas, nenhuma; a selecionada de fora das regras não é conferida", async () => {
    const asked: number[] = [];
    const isFree = async (n: number) => {
      asked.push(n);
      return false;
    };
    expect(await pickReserveCredential({ candidates: [], selected: 9, isFree, shuffle: keep })).toEqual({ kind: "none" });
    expect(asked).toEqual([]);
  });
});

describe("por onde passam as fraudes que partem de uma prova válida", () => {
  it("no modo de reserva, direto pelo verifier", () => {
    expect(attackRoute(true)).toBe("verifier");
    expect(attackRoute(true, { kind: "other", number: 3 })).toBe("verifier");
  });
  it("fora dele, pelo aid com a prova de outra credencial livre; sem outra livre, pelo verifier", () => {
    expect(attackRoute(false)).toBe("aid");
    expect(attackRoute(false, { kind: "other", number: 3 })).toBe("aid");
    expect(attackRoute(false, { kind: "onlySelected", number: 3 })).toBe("verifier");
    expect(attackRoute(false, { kind: "exhausted" })).toBe("verifier");
  });
});

describe("os sinais que o aid montaria, e os que cada fraude troca", () => {
  const recipient = Keypair.random().publicKey();
  const pkg = { campaign_id: DEMO_CAMPAIGN, recipient, nullifier_hash: "123456789" };
  const campaign = { root: 11n, criteria_hash: 22n };

  it("na ordem do circuito: nullifierHash, root, scope, recipientHash, criteriaHash", () => {
    expect(aidSignals(pkg, CONTRACTS.aid, campaign)).toEqual([123456789n, 11n, scopeOf(CONTRACTS.aid, DEMO_CAMPAIGN), recipientHashOf(recipient), 22n]);
  });

  it("escopo e destinatário são os dos vetores compartilhados com o contrato", () => {
    const s = aidSignals(
      { campaign_id: encodingVectors.campaignId, recipient: encodingVectors.recipient, nullifier_hash: "1" },
      encodingVectors.aidContractId,
      campaign,
    );
    expect(s[2]).toBe(BigInt(encodingVectors.scope));
    expect(s[3]).toBe(BigInt(encodingVectors.recipientHash));
  });

  it("trocar a carteira troca só o recipientHash, pelo da carteira do ladrão", () => {
    const thief = Keypair.random().publicKey();
    const control = aidSignals(pkg, CONTRACTS.aid, campaign);
    const attack = aidSignals({ ...pkg, recipient: thief }, CONTRACTS.aid, campaign);
    expect(changedSignals(control, attack)).toEqual(["recipientHash"]);
    expect(attack[3]).toBe(recipientHashOf(thief));
  });

  it("outra campanha troca o escopo, a raiz e o hash dos critérios pelos dela; o nullifier e o destinatário ficam", () => {
    const control = aidSignals(pkg, CONTRACTS.aid, campaign);
    const attack = aidSignals({ ...pkg, campaign_id: OTHER_CAMPAIGN }, CONTRACTS.aid, { root: 33n, criteria_hash: 44n });
    expect(changedSignals(control, attack)).toEqual(["root", "scope", "criteriaHash"]);
    expect(attack).toEqual([123456789n, 33n, scopeOf(CONTRACTS.aid, OTHER_CAMPAIGN), recipientHashOf(recipient), 44n]);
  });

  it("sem troca, nenhum sinal muda (a prova adulterada mexe só na prova)", () => {
    expect(changedSignals(aidSignals(pkg, CONTRACTS.aid, campaign), aidSignals(pkg, CONTRACTS.aid, campaign))).toEqual([]);
  });
});

describe("com uma prova real: a conta do Groth16 aceita os sinais certos e recusa cada fraude", () => {
  it(
    "o controle verifica; destinatário trocado, outra campanha e C no lugar de A, não",
    async () => {
      // Os mesmos passos de site.test.ts: cadastro pequeno, uma família que se encaixa, prova no "navegador".
      const { poseidonFromWasm, proveClaim } = await import("../../web/src/lib/zk.ts");
      const { planClaim } = await import("../../web/src/lib/claim.ts");
      const { criteriaHashOf, newRegistryFamily } = await import("../../scripts/lib/registry.ts");
      const { randomField } = await import("../../scripts/lib/field.ts");
      const { buildTree } = await import("../../scripts/lib/tree.ts");
      const site = poseidonFromWasm(readFileSync("build/hash2_js/hash2.wasm"));
      const criteria = { municipios: [4304606, 4314902], rendaMax: 50_000 };
      const family = await newRegistryFamily({ municipio: 4304606, renda: 30_000 });
      const leaves = [randomField(), family.leaf, randomField()];
      const stats = {
        enrolled: leaves.length,
        root: (await buildTree(leaves)).root,
        municipios: criteria.municipios,
        renda_max: criteria.rendaMax,
        criteria_hash: await criteriaHashOf(criteria),
      };
      const recipient = Keypair.random().publicKey();
      const plan = await planClaim({ poseidon: site, aidId: CONTRACTS.aid, campaignId: DEMO_CAMPAIGN, credential: family, leaves, stats, recipient });
      const CLAIM = ".artifacts/zk/claim";
      const p = await proveClaim(plan.input, plan, readFileSync(`${CLAIM}/main_js/main.wasm`), readFileSync(`${CLAIM}/circuit_final.zkey`));
      const pkg = claimPackage({ campaignId: DEMO_CAMPAIGN, recipient, nullifierHash: plan.nullifierHash, proof: p.bytes });
      const snarkjs = await import("snarkjs");
      const vk = JSON.parse(readFileSync(`${CLAIM}/verification_key.json`, "utf8"));
      const verify = (signals: bigint[], proof = p.proof) => snarkjs.groth16.verify(vk, signals.map(String), proof);

      // O controle: os sinais que o aid montaria são os públicos da prova, e verificam.
      const control = aidSignals(pkg, CONTRACTS.aid, stats);
      expect(control.map(String)).toEqual(p.publicSignals);
      expect(await verify(control)).toBe(true);
      // Destinatário trocado.
      expect(await verify(aidSignals({ ...pkg, recipient: Keypair.random().publicKey() }, CONTRACTS.aid, stats))).toBe(false);
      // Outra campanha, com outro cadastro na abertura e outras regras.
      const otherCriteria = { municipios: [4304606], rendaMax: 80_000 };
      const otherStats = { root: (await buildTree([randomField(), family.leaf])).root, criteria_hash: await criteriaHashOf(otherCriteria) };
      expect(await verify(aidSignals({ ...pkg, campaign_id: OTHER_CAMPAIGN }, CONTRACTS.aid, otherStats))).toBe(false);
      // Mesmo só com o escopo da outra campanha (raiz e regras iguais), não verifica.
      expect(await verify(aidSignals({ ...pkg, campaign_id: OTHER_CAMPAIGN }, CONTRACTS.aid, stats))).toBe(false);
      // C no lugar de A (o forged dos scripts, que o site usa nos bytes), com os sinais do controle.
      expect(await verify(control, { ...p.proof, pi_c: p.proof.pi_a })).toBe(false);
    },
    120_000,
  );
});

/** Um pacote provado fixo: o plano só precisa da raiz e do hash dos critérios conferidos com o contrato. */
function fakeProved(): ProvedPackage {
  const wallet = Keypair.random();
  const pkg = claimPackage({
    campaignId: DEMO_CAMPAIGN,
    recipient: wallet.publicKey(),
    nullifierHash: 987654321n,
    proof: { a: Buffer.alloc(96, 1), b: Buffer.alloc(192, 2), c: Buffer.alloc(96, 3) },
  });
  return { pkg, wallet, plan: { root: 11n, criteriaHash: 22n }, proved: { ms: 1 } } as unknown as ProvedPackage;
}

describe("as chamadas do modo de reserva: só simulações, sem relayer, sem friendbot e sem envio", () => {
  it("o saque: a prova no verifier com os sinais que o aid montaria (true) e o claim no aid (AlreadyClaimed, #7)", async () => {
    const valid = fakeProved();
    proved.value = valid;
    accepts.signals = aidSignals(valid.pkg, CONTRACTS.aid, { root: 11n, criteria_hash: 22n });
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const steps: string[] = [];
    const r = await runReserve({
      credential: {} as never,
      aidId: CONTRACTS.aid,
      campaignId: DEMO_CAMPAIGN,
      poseidon: {} as never,
      loadCircuit: async () => ({ wasm: new Uint8Array(), zkey: new Uint8Array() }),
      onStep: (e) => steps.push(`${e.id}:${e.status}${e.detail ? `:${JSON.stringify(e.detail)}` : ""}`),
    });
    expect(r.verified).toBe(true);
    expect(r.aid).toEqual({ accepted: false, code: 7, name: "AlreadyClaimed" });
    const reads = calls.filter((c) => c.kind === "read");
    expect(reads.map((c) => [c.contract, c.method])).toEqual([
      [CONTRACTS.verifier, "verify_proof_embedded"],
      [CONTRACTS.aid, "claim"],
    ]);
    expect(reads[0].args).toEqual({ proof: claimArgs(valid.pkg).proof, pub_signals: accepts.signals });
    expect(reads[1].args).toEqual(claimArgs(valid.pkg));
    // Sem conta e sem assinatura: nenhum cliente com signer, nenhum envio, nenhum friendbot.
    expect(calls.every((c) => c.signer === undefined)).toBe(true);
    expect(calls.some((c) => c.kind === "invoke")).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
    expect(steps.slice(-4)).toEqual([
      "verify:running",
      'verify:done:{"verified":"true"}',
      "aidSim:running",
      'aidSim:done:{"code":7,"name":"AlreadyClaimed"}',
    ]);
  });

  it("as três fraudes vão ao verifier: controle com os sinais certos (true), a fraude com o que ela troca (false)", async () => {
    const valid = fakeProved();
    const control = aidSignals(valid.pkg, CONTRACTS.aid, { root: 11n, criteria_hash: 22n });
    accepts.signals = control;
    const proof = claimArgs(valid.pkg).proof;
    const verifies = () => calls.filter((c) => c.kind === "read" && c.method === "verify_proof_embedded").map((c) => c.args);

    const thief = Keypair.random().publicKey();
    const swap = await swapAtVerifier(valid, CONTRACTS.aid, thief);
    expect(swap).toMatchObject({ control: true, attack: false, target: thief });
    expect(verifies()).toEqual([
      { proof, pub_signals: control },
      { proof, pub_signals: aidSignals({ ...valid.pkg, recipient: thief }, CONTRACTS.aid, { root: 11n, criteria_hash: 22n }) },
    ]);

    calls.length = 0;
    const forged = await forgedAtVerifier(valid, CONTRACTS.aid);
    expect(forged).toMatchObject({ control: true, attack: false });
    const [, attacked] = verifies() as { proof: { a: Buffer; b: Buffer; c: Buffer }; pub_signals: bigint[] }[];
    expect(attacked.pub_signals).toEqual(control);
    expect(attacked.proof.c.equals(proof.a) && attacked.proof.a.equals(proof.a) && attacked.proof.b.equals(proof.b)).toBe(true);
    // O pacote de partida não muda.
    expect(claimArgs(valid.pkg).proof.c.equals(Buffer.alloc(96, 3))).toBe(true);

    calls.length = 0;
    const cross = await crossAtVerifier(valid, CONTRACTS.aid, OTHER_CAMPAIGN);
    expect(cross).toMatchObject({ control: true, attack: false });
    // A raiz e o hash dos critérios da outra campanha vêm do stats dela (simulado: 1001 e 2002).
    const stats = calls.find((c) => c.kind === "read" && c.method === "stats")!;
    expect(stats).toMatchObject({ contract: CONTRACTS.aid, args: { campaign_id: OTHER_CAMPAIGN } });
    expect(verifies()[1]).toEqual({
      proof,
      pub_signals: aidSignals({ ...valid.pkg, campaign_id: OTHER_CAMPAIGN }, CONTRACTS.aid, { root: 1001n, criteria_hash: 2002n }),
    });
    expect(calls.some((c) => c.kind === "invoke")).toBe(false);
  });
});

describe("textos do modo de reserva", () => {
  const RESERVE_KEYS = keysOf("pt").filter((k) => k.startsWith("reserve.") || k.includes("Verifier") || k.startsWith("attacks.verifier."));

  it("existem nas duas línguas, sem marcador sobrando", () => {
    expect(RESERVE_KEYS.length).toBeGreaterThan(20);
    const params = { campaign: 4, other: 1, family: 7, fit: 70, names: "recipientHash", reason: "x", name: "AlreadyClaimed", code: 7, seconds: "3,0", message: "x" };
    for (const l of ["pt", "en"] as const) {
      setLang(l);
      for (const k of RESERVE_KEYS) {
        expect(hasKey(k), k).toBe(true);
        if (hasKey(k)) expect(t(k, params), `${l}: ${k}`).not.toMatch(/\{\w+\}/);
      }
    }
    setLang("pt");
  });

  it("dizem que é simulação, que nada é enviado, o que o modo prova e o que não prova", () => {
    const phrases = {
      pt: { hint: /nada é enviado/, proves: /^O que isto prova: .*verifier.*true.*AlreadyClaimed, erro 7/, not: /^O que não prova: que um saque novo seria pago/ },
      en: { hint: /nothing is sent/, proves: /^What this proves: .*verifier.*true.*AlreadyClaimed, error 7/, not: /^What it does not prove: that a new claim would be paid/ },
    };
    for (const l of ["pt", "en"] as const) {
      setLang(l);
      expect(t("reserve.toggle.hint")).toMatch(phrases[l].hint);
      expect(t("reserve.proves", { campaign: 4 })).toMatch(phrases[l].proves);
      expect(t("reserve.notProves")).toMatch(phrases[l].not);
      expect(t("reserve.done.refused7")).toMatch(l === "pt" ? /trava de saque repetido/ : /repeated-claim lock/);
      expect(t("attacks.reserve.note")).toMatch(l === "pt" ? /Não passa pelo aid/ : /It does not go through the aid/);
    }
    setLang("pt");
  });
});

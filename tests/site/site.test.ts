// O site (web/src/lib/) faz o mesmo que os scripts: mesmo Poseidon, mesma árvore, mesmo
// nullifier, mesmas entradas da prova, mesmos bytes da prova, mesmo pacote e os mesmos
// argumentos do claim. Os testes comparam o caminho do site com o dos scripts e com os
// vetores versionados. Nada aqui usa a rede.
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Keypair } from "@stellar/stellar-sdk";
import { afterEach, describe, expect, it } from "vitest";
import poseidonVectors from "../vectors/poseidon.json" with { type: "json" };
import encodingVectors from "../vectors/encoding.json" with { type: "json" };
import { claimInput } from "../../scripts/lib/claim-input.ts";
import { claimArgs, readClaimPackage, writeClaimPackage } from "../../scripts/lib/claim-package.ts";
import { newFamily } from "../../scripts/lib/family.ts";
import { randomField, recipientHashOf, scopeOf } from "../../scripts/lib/field.ts";
import { campaignState } from "../../scripts/lib/funding.ts";
import { poseidon2 } from "../../scripts/lib/poseidon.ts";
import { proofBytes } from "../../scripts/lib/proof.ts";
import { forged as scriptsForged } from "../../scripts/attack/common.ts";
import { claimPackage } from "../../scripts/lib/shared/claim.ts";
import { brl } from "../../scripts/lib/shared/stellar.ts";
import { buildTree } from "../../scripts/lib/tree.ts";
import { CONTRACTS, DEMO_CAMPAIGN, DEMO_CREDENTIALS_FILE, SPENT_PACKAGE_FILE } from "../../web/src/config.ts";
import { money } from "../../web/src/format.ts";
import { keysOf, setLang, t } from "../../web/src/i18n.ts";
import { climb, nullifierOf, planClaim } from "../../web/src/lib/claim.ts";
import { cellCenter, flowerTraits, JITTER, PETAL_COUNTS } from "../../web/src/lib/flowers.ts";
import { parseDemoCredentials } from "../../web/src/lib/credentials.ts";
import { campaignStateKey } from "../../web/src/lib/panel.ts";
import { poseidonFromWasm, proveClaim } from "../../web/src/lib/zk.ts";
import { buildTreeWith } from "../../scripts/lib/shared/tree.ts";

const site = poseidonFromWasm(readFileSync("build/hash2_js/hash2.wasm"));

describe("Poseidon do site (hash2.wasm pelo circom_runtime, como no navegador)", () => {
  it("bate com os vetores oficiais do soroban-poseidon", async () => {
    for (const v of poseidonVectors.h1) expect(await site.poseidon1(BigInt(v.in[0]))).toBe(BigInt(v.out));
    for (const v of poseidonVectors.h2) {
      expect(await site.poseidon2(BigInt(v.in[0]), BigInt(v.in[1]))).toBe(BigInt(v.out));
    }
  });

  it("bate com o Poseidon dos scripts em entradas aleatórias", async () => {
    for (let i = 0; i < 8; i++) {
      const a = randomField();
      const b = randomField();
      expect(await site.poseidon2(a, b)).toBe(await poseidon2(a, b));
    }
  });
});

describe("árvore do site", () => {
  it("mesma raiz e mesmos caminhos que a árvore dos scripts", async () => {
    for (const n of [1, 2, 3, 100]) {
      const leaves = Array.from({ length: n }, () => randomField());
      const ours = await buildTreeWith(site.poseidon2, leaves);
      const theirs = await buildTree(leaves);
      expect(ours.root).toBe(theirs.root);
      for (const i of [0, n - 1, Math.floor(n / 2)]) expect(ours.path(i)).toEqual(theirs.path(i));
    }
  });
});

describe("o caminho que o site desenha", () => {
  it("sobe da folha até a raiz da árvore dos scripts, nível a nível", async () => {
    for (const n of [1, 5, 100]) {
      const leaves = Array.from({ length: n }, () => randomField());
      const tree = await buildTree(leaves);
      for (const i of [0, n - 1, Math.floor(n / 2)]) {
        const path = tree.path(i);
        const nodes = await climb(site.poseidon2, leaves[i], path.siblings, path.index);
        expect(nodes).toHaveLength(17);
        expect(nodes[0]).toBe(leaves[i]);
        expect(nodes[16]).toBe(tree.root);
        // o nó do nível 1 é o hash da folha com a irmã, na ordem do bit 0 do índice
        const [l, r] = i % 2 === 0 ? [leaves[i], path.siblings[0]] : [path.siblings[0], leaves[i]];
        expect(nodes[1]).toBe(await poseidon2(l, r));
      }
    }
  });
});

describe("as flores do campo", () => {
  it("vêm só do compromisso, ficam dentro dos limites e variam sem que nenhuma se destaque", () => {
    const commitments = Array.from({ length: 100 }, () => randomField());
    const traits = commitments.map(flowerTraits);
    expect(commitments.map(flowerTraits)).toEqual(traits);
    for (const f of traits) {
      expect(PETAL_COUNTS).toContain(f.petals);
      expect(f.rotation).toBeGreaterThanOrEqual(0);
      expect(f.rotation).toBeLessThan(360 / f.petals);
      expect(f.scale).toBeGreaterThanOrEqual(0.84);
      expect(f.scale).toBeLessThanOrEqual(1);
      expect(Math.abs(f.jx)).toBeLessThanOrEqual(JITTER);
      expect(Math.abs(f.jy)).toBeLessThanOrEqual(JITTER);
    }
    expect(new Set(traits.map((f) => f.petals)).size).toBeGreaterThan(1);
    expect(cellCenter(0)).toEqual({ x: 20, y: 20 });
    expect(cellCenter(99)).toEqual({ x: 380, y: 380 });
  });
});

describe("saque no site x saque dos scripts (mesmo segredo)", () => {
  it("mesmo nullifier, mesma raiz e as mesmas entradas da prova que o makeClaim montaria", async () => {
    const family = await newFamily();
    const commitments = [randomField(), randomField(), family.commitment, randomField(), randomField()];
    const tree = await buildTree(commitments);
    const recipient = Keypair.random().publicKey();
    const plan = await planClaim({
      poseidon: site,
      aidId: CONTRACTS.aid,
      campaignId: DEMO_CAMPAIGN,
      credential: family,
      commitments,
      onChainRoot: tree.root,
      recipient,
    });
    const scope = scopeOf(CONTRACTS.aid, DEMO_CAMPAIGN);
    const nullifier = await poseidon2(family.nullifierKey, scope);
    expect(plan.root).toBe(tree.root);
    expect(plan.leafIndex).toBe(2);
    expect(plan.nullifierHash).toBe(nullifier);
    expect(await nullifierOf(site, CONTRACTS.aid, DEMO_CAMPAIGN, family.nullifierKey)).toBe(nullifier);
    expect(plan.recipientHash).toBe(recipientHashOf(recipient));
    expect(plan.input).toEqual(claimInput(family, tree.path(2), tree.root, scope, recipientHashOf(recipient)));
  });

  it("escopo e destinatário do site batem com os vetores compartilhados com o contrato", () => {
    expect(scopeOf(encodingVectors.aidContractId, encodingVectors.campaignId)).toBe(BigInt(encodingVectors.scope));
    expect(recipientHashOf(encodingVectors.recipient)).toBe(BigInt(encodingVectors.recipientHash));
  });

  it("recusa credencial fora da lista e raiz que não é a da lista publicada", async () => {
    const family = await newFamily();
    const others = [randomField(), randomField()];
    const base = { poseidon: site, aidId: CONTRACTS.aid, campaignId: 4, credential: family, recipient: Keypair.random().publicKey() };
    await expect(planClaim({ ...base, commitments: others, onChainRoot: (await buildTree(others)).root })).rejects.toThrow(
      "não está cadastrada",
    );
    const list = [...others, family.commitment];
    await expect(planClaim({ ...base, commitments: list, onChainRoot: (await buildTree(list)).root + 1n })).rejects.toThrow(
      "raiz on-chain",
    );
  });

  it(
    "a prova do site verifica com a VK versionada, com os mesmos sinais públicos, e os bytes são os do proofBytes dos scripts",
    async () => {
      const family = await newFamily();
      const commitments = [randomField(), family.commitment, randomField()];
      const tree = await buildTree(commitments);
      const recipient = Keypair.random().publicKey();
      const plan = await planClaim({
        poseidon: site,
        aidId: CONTRACTS.aid,
        campaignId: DEMO_CAMPAIGN,
        credential: family,
        commitments,
        onChainRoot: tree.root,
        recipient,
      });
      // O site publicado ainda é o da v2: as chaves dele ficaram congeladas em
      // .artifacts/zk/claim-v2/ quando o circuito claim passou à v3.
      const proved = await proveClaim(
        plan.input,
        plan,
        readFileSync(".artifacts/zk/claim-v2/main_js/main.wasm"),
        readFileSync(".artifacts/zk/claim-v2/circuit_final.zkey"),
      );
      expect(proved.publicSignals.map(BigInt)).toEqual([plan.nullifierHash, tree.root, plan.scope, plan.recipientHash]);
      const snarkjs = await import("snarkjs");
      const vk = JSON.parse(readFileSync(".artifacts/zk/claim-v2/verification_key.json", "utf8"));
      expect(await snarkjs.groth16.verify(vk, proved.publicSignals, proved.proof)).toBe(true);
      const theirs = proofBytes(proved.proof);
      expect(proved.bytes.a.equals(theirs.a) && proved.bytes.b.equals(theirs.b) && proved.bytes.c.equals(theirs.c)).toBe(true);
      // Prova de outra carteira não verifica com o hash deste destinatário.
      const other = [...proved.publicSignals];
      other[3] = recipientHashOf(Keypair.random().publicKey()).toString();
      expect(await snarkjs.groth16.verify(vk, other, proved.proof)).toBe(false);
    },
    120_000,
  );
});

describe("pacote e argumentos do claim", () => {
  afterEach(() => {
    if (process.env.MANDACARU_SECRETS_DIR) rmSync(process.env.MANDACARU_SECRETS_DIR, { recursive: true, force: true });
    delete process.env.MANDACARU_SECRETS_DIR;
  });

  it("o pacote do site vira os mesmos argumentos que o relayer:submit lê do arquivo", () => {
    process.env.MANDACARU_SECRETS_DIR = mkdtempSync(join(tmpdir(), "mandacaru-"));
    const p = {
      campaignId: DEMO_CAMPAIGN,
      recipient: Keypair.random().publicKey(),
      nullifierHash: randomField(),
      proof: { a: Buffer.alloc(96, 7), b: Buffer.alloc(192, 8), c: Buffer.alloc(96, 9) },
    };
    const sitePkg = claimPackage(p);
    const file = writeClaimPackage(p);
    expect(readClaimPackage(file)).toEqual(sitePkg);
    expect(claimArgs(sitePkg)).toEqual(claimArgs(readClaimPackage(file)));
    expect(readdirSync(join(process.env.MANDACARU_SECRETS_DIR, "claims"))).toHaveLength(1);
  });

  it("a prova adulterada do site é a mesma dos scripts: C vira A, o resto não muda", () => {
    const args = claimArgs(
      claimPackage({
        campaignId: 4,
        recipient: Keypair.random().publicKey(),
        nullifierHash: 1n,
        proof: { a: Buffer.alloc(96, 1), b: Buffer.alloc(192, 2), c: Buffer.alloc(96, 3) },
      }),
    );
    const f = scriptsForged(args);
    expect(f.proof.c.equals(args.proof.a)).toBe(true);
    expect(f.proof.a.equals(args.proof.a) && f.proof.b.equals(args.proof.b)).toBe(true);
    expect(args.proof.c.equals(Buffer.alloc(96, 3))).toBe(true);
  });
});

describe("credenciais de demonstração publicadas", () => {
  const raw = JSON.parse(readFileSync(join("web", "public", "demo", DEMO_CREDENTIALS_FILE), "utf8"));

  it("são da campanha de demonstração deste aid, marcadas como demonstração, com 100 famílias", () => {
    expect(raw.aviso).toMatch(/^CREDENCIAIS DE DEMONSTRAÇÃO/);
    expect(raw.notice).toMatch(/^DEMO CREDENTIALS/);
    expect(raw.campaign_id).toBe(DEMO_CAMPAIGN);
    expect(DEMO_CAMPAIGN).toBeGreaterThan(3);
    expect(parseDemoCredentials(raw, { aid: CONTRACTS.aid, campaignId: DEMO_CAMPAIGN })).toHaveLength(100);
    expect(() => parseDemoCredentials(raw, { aid: CONTRACTS.aid, campaignId: 1 })).toThrow();
  });

  it("cada compromisso é Poseidon(nullifierKey, secret), sem repetidos", async () => {
    const creds = parseDemoCredentials(raw, { aid: CONTRACTS.aid, campaignId: DEMO_CAMPAIGN });
    for (const c of creds) expect(await poseidon2(c.nullifierKey, c.secret)).toBe(c.commitment);
    expect(new Set(creds.map((c) => c.commitment)).size).toBe(creds.length);
  });

  it("o pacote do saque já feito não tem segredo e aponta para a campanha de demonstração", () => {
    const spent = JSON.parse(readFileSync(join("web", "public", "demo", SPENT_PACKAGE_FILE), "utf8"));
    expect(Object.keys(spent.package).sort()).toEqual(["campaign_id", "nullifier_hash", "proof", "recipient"]);
    expect(spent.package.campaign_id).toBe(DEMO_CAMPAIGN);
    expect(spent.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(() => claimArgs(spent.package)).not.toThrow();
  });
});

describe("textos do site", () => {
  it("português e inglês têm as mesmas chaves", () => {
    expect(keysOf("en").sort()).toEqual(keysOf("pt").sort());
  });

  it("a situação da campanha segue a regra do campaignState dos scripts", () => {
    setLang("pt");
    const now = 1_000n;
    for (const open of [true, false]) {
      for (const claim_until of [999n, 1_000n, 1_001n]) {
        const c = { open, claim_until };
        expect(t(`state.${campaignStateKey(c, now)}`)).toBe(campaignState(c as never, now));
      }
    }
  });

  it("em português, os valores saem como o brl dos scripts", () => {
    for (const v of [0n, 100_000_000n, 9_900_000_000n, 123_456_789_012n]) expect(money(v, "pt")).toBe(brl(v));
    expect(money(9_900_000_000n, "en")).toBe("990.00 BRLt");
  });

  it("nenhum texto do site usa travessão ou meia-risca", () => {
    const dir = join("web", "src");
    const files = readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((f) => /\.(ts|css)$/.test(f));
    expect(files.length).toBeGreaterThan(10);
    for (const f of files) expect(readFileSync(join(dir, f), "utf8")).not.toMatch(/[\u2013\u2014]/);
    expect(readFileSync(join("web", "index.html"), "utf8")).not.toMatch(/[\u2013\u2014]/);
  });
});

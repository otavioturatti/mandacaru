// O site (web/src/lib/) faz o mesmo que os scripts da v3: mesmo Poseidon, mesma árvore,
// mesma folha do cadastro, mesmos critérios, mesmo nullifier, mesmas entradas da prova,
// mesmos bytes da prova, mesmo pacote e os mesmos argumentos do claim. Os testes comparam o caminho do site com o dos scripts e com os
// vetores versionados. Nada aqui usa a rede.
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Keypair } from "@stellar/stellar-sdk";
import { afterEach, describe, expect, it } from "vitest";
import poseidonVectors from "../vectors/poseidon.json" with { type: "json" };
import encodingVectors from "../vectors/encoding.json" with { type: "json" };
import { claimArgs, readClaimPackage, writeClaimPackage } from "../../scripts/lib/claim-package.ts";
import { randomField, recipientHashOf, scopeOf } from "../../scripts/lib/field.ts";
import { campaignState } from "../../scripts/lib/funding.ts";
import { poseidon2 } from "../../scripts/lib/poseidon.ts";
import { proofBytes } from "../../scripts/lib/proof.ts";
import { claimInputV3, criteriaHashOf, fitsCriteria, leafOf, newRegistryFamily, type Criteria } from "../../scripts/lib/registry.ts";
import { forged as scriptsForged } from "../../scripts/attack/common.ts";
import { claimPackage } from "../../scripts/lib/shared/claim.ts";
import { brl } from "../../scripts/lib/shared/stellar.ts";
import { buildTree } from "../../scripts/lib/tree.ts";
import { CONTRACTS, DEMO_CAMPAIGN, DEMO_CREDENTIALS_FILE, DEMO_FAMILIES, DEMO_FIT, SPENT_PACKAGE_FILE } from "../../web/src/config.ts";
import { money } from "../../web/src/format.ts";
import { keysOf, setLang, t } from "../../web/src/i18n.ts";
import { climb, mismatchOf, nullifierOf, planClaim } from "../../web/src/lib/claim.ts";
import { cellCenter, columnsFor, fieldHeight, flowerTraits, JITTER, PETAL_COUNTS } from "../../web/src/lib/flowers.ts";
import { parseDemoCredentials } from "../../web/src/lib/credentials.ts";
import { campaignStateKey } from "../../web/src/lib/panel.ts";
import { poseidonFromWasm, proveClaim, witnessRefusal } from "../../web/src/lib/zk.ts";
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
  it("vêm só da folha, ficam dentro dos limites e variam sem que nenhuma se destaque", () => {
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

  it("o campo do cadastro fica perto de um quadrado: 142 folhas em linhas de 12", () => {
    expect(columnsFor(100)).toBe(10);
    expect(columnsFor(142)).toBe(12);
    expect(columnsFor(5)).toBe(10);
    expect(cellCenter(141, 12)).toEqual({ x: 380, y: 460 });
    expect(fieldHeight(142, 12)).toBe(480);
  });
});

// Campanha de teste: dois municípios (a ordem importa para o hash) e renda até R$ 500.
const CRITERIA: Criteria = { municipios: [4304606, 4314902], rendaMax: 50_000 };
const CANOAS_300 = { municipio: 4304606, renda: 30_000 };

/** O stats que o contrato devolveria para uma campanha aberta com as `enrolled` primeiras folhas. */
async function statsFor(leaves: bigint[], criteria: Criteria = CRITERIA, enrolled = leaves.length) {
  return {
    enrolled,
    root: (await buildTree(leaves.slice(0, enrolled))).root,
    municipios: [...criteria.municipios],
    renda_max: criteria.rendaMax,
    criteria_hash: await criteriaHashOf(criteria),
  };
}

describe("saque no site x saque dos scripts (mesmo segredo, v3)", () => {
  it("mesma folha, raiz, critérios, nullifier e as mesmas entradas da prova que o makeClaim montaria", async () => {
    const family = await newRegistryFamily(CANOAS_300);
    const leaves = [randomField(), randomField(), family.leaf, randomField(), randomField()];
    const tree = await buildTree(leaves);
    const recipient = Keypair.random().publicKey();
    const plan = await planClaim({
      poseidon: site,
      aidId: CONTRACTS.aid,
      campaignId: DEMO_CAMPAIGN,
      credential: family,
      leaves,
      stats: await statsFor(leaves),
      recipient,
    });
    const scope = scopeOf(CONTRACTS.aid, DEMO_CAMPAIGN);
    const nullifier = await poseidon2(family.nullifierKey, scope);
    const criteriaHash = await criteriaHashOf(CRITERIA);
    expect(plan.leaf).toBe(await leafOf(family.commitment, CANOAS_300));
    expect(plan.leaf).toBe(family.leaf);
    expect(plan.root).toBe(tree.root);
    expect(plan.leafIndex).toBe(2);
    expect(plan.criteriaHash).toBe(criteriaHash);
    expect(plan.fits).toBe(true);
    expect(plan.nullifierHash).toBe(nullifier);
    expect(await nullifierOf(site, CONTRACTS.aid, DEMO_CAMPAIGN, family.nullifierKey)).toBe(nullifier);
    expect(plan.recipientHash).toBe(recipientHashOf(recipient));
    expect(plan.input).toEqual(
      claimInputV3({
        family,
        path: tree.path(2),
        root: tree.root,
        scope,
        recipientHash: recipientHashOf(recipient),
        criteria: CRITERIA,
        criteriaHash,
      }),
    );
  });

  it("monta a árvore só com as folhas da abertura, mesmo com o cadastro maior hoje", async () => {
    const family = await newRegistryFamily(CANOAS_300);
    const leaves = [randomField(), family.leaf, randomField(), randomField()];
    const plan = await planClaim({
      poseidon: site,
      aidId: CONTRACTS.aid,
      campaignId: DEMO_CAMPAIGN,
      credential: family,
      leaves,
      stats: await statsFor(leaves, CRITERIA, 2),
      recipient: Keypair.random().publicKey(),
    });
    expect(plan.enrolled).toBe(2);
    expect(plan.registry).toBe(4);
    expect(plan.root).toBe((await buildTree(leaves.slice(0, 2))).root);
  });

  it("escopo e destinatário do site batem com os vetores compartilhados com o contrato", () => {
    expect(scopeOf(encodingVectors.aidContractId, encodingVectors.campaignId)).toBe(BigInt(encodingVectors.scope));
    expect(recipientHashOf(encodingVectors.recipient)).toBe(BigInt(encodingVectors.recipientHash));
  });

  it("recusa folha fora do cadastro ou de depois da abertura, raiz errada e critérios que não batem", async () => {
    const family = await newRegistryFamily(CANOAS_300);
    const base = { poseidon: site, aidId: CONTRACTS.aid, campaignId: 4, credential: family, recipient: Keypair.random().publicKey() };
    const others = [randomField(), randomField()];
    await expect(planClaim({ ...base, leaves: others, stats: await statsFor(others) })).rejects.toThrow("não está no cadastro");
    const later = [...others, family.leaf];
    await expect(planClaim({ ...base, leaves: later, stats: await statsFor(later, CRITERIA, 2) })).rejects.toThrow(
      "depois da abertura",
    );
    const good = await statsFor(later);
    await expect(planClaim({ ...base, leaves: later, stats: { ...good, root: good.root + 1n } })).rejects.toThrow("raiz da campanha");
    await expect(planClaim({ ...base, leaves: later, stats: { ...good, criteria_hash: good.criteria_hash + 1n } })).rejects.toThrow(
      "hash dos critérios",
    );
    // Os municípios na ordem trocada dão outro hash: o site usa a ordem que o contrato devolve.
    await expect(
      planClaim({ ...base, leaves: later, stats: { ...good, municipios: [...CRITERIA.municipios].reverse() } }),
    ).rejects.toThrow("hash dos critérios");
  });

  it("a conferência do navegador diz por que a família não se encaixa, como o fitsCriteria", () => {
    const cases = [
      { a: CANOAS_300, want: undefined },
      { a: { municipio: 4304606, renda: 50_000 }, want: undefined },
      { a: { municipio: 4304606, renda: 50_001 }, want: "renda" },
      { a: { municipio: 2927408, renda: 10_000 }, want: "municipio" },
      { a: { municipio: 2927408, renda: 90_000 }, want: "municipio" },
    ] as const;
    for (const c of cases) {
      expect(mismatchOf(c.a, CRITERIA)).toBe(c.want);
      expect(fitsCriteria(c.a, CRITERIA)).toBe(c.want === undefined);
    }
  });

  const CLAIM = ".artifacts/zk/claim";
  const wasm = () => readFileSync(`${CLAIM}/main_js/main.wasm`);
  const zkey = () => readFileSync(`${CLAIM}/circuit_final.zkey`);

  it(
    "a prova do site verifica com a VK versionada da v3, com os 5 sinais públicos, e os bytes são os do proofBytes dos scripts",
    async () => {
      const family = await newRegistryFamily(CANOAS_300);
      const leaves = [randomField(), family.leaf, randomField()];
      const recipient = Keypair.random().publicKey();
      const plan = await planClaim({
        poseidon: site,
        aidId: CONTRACTS.aid,
        campaignId: DEMO_CAMPAIGN,
        credential: family,
        leaves,
        stats: await statsFor(leaves),
        recipient,
      });
      const proved = await proveClaim(plan.input, plan, wasm(), zkey());
      expect(proved.publicSignals.map(BigInt)).toEqual([plan.nullifierHash, plan.root, plan.scope, plan.recipientHash, plan.criteriaHash]);
      const snarkjs = await import("snarkjs");
      const vk = JSON.parse(readFileSync(`${CLAIM}/verification_key.json`, "utf8"));
      expect(await snarkjs.groth16.verify(vk, proved.publicSignals, proved.proof)).toBe(true);
      const theirs = proofBytes(proved.proof);
      expect(proved.bytes.a.equals(theirs.a) && proved.bytes.b.equals(theirs.b) && proved.bytes.c.equals(theirs.c)).toBe(true);
      // Prova de outra carteira não verifica com o hash deste destinatário.
      const other = [...proved.publicSignals];
      other[3] = recipientHashOf(Keypair.random().publicKey()).toString();
      expect(await snarkjs.groth16.verify(vk, other, proved.proof)).toBe(false);
      // Nem numa campanha com outras regras: o 5º sinal passa a ser o hash dos critérios dela.
      const elsewhere = [...proved.publicSignals];
      elsewhere[4] = (await criteriaHashOf({ municipios: [4304606], rendaMax: 80_000 })).toString();
      expect(await snarkjs.groth16.verify(vk, elsewhere, proved.proof)).toBe(false);
    },
    120_000,
  );

  it(
    "família de fora da regra: o witness falha no circuito e não sai prova (município ou renda)",
    async () => {
      const outside = [
        { a: { municipio: 2927408, renda: 10_000 }, template: "AssertInList", line: 20 },
        // A renda acima do limite estoura o Num2Bits (bits.circom) chamado pela AssertLessEqThan.
        { a: { municipio: 4314902, renda: 60_000 }, template: "AssertLessEqThan", line: 34 },
      ];
      for (const o of outside) {
        const family = await newRegistryFamily(o.a);
        const leaves = [randomField(), family.leaf];
        const plan = await planClaim({
          poseidon: site,
          aidId: CONTRACTS.aid,
          campaignId: DEMO_CAMPAIGN,
          credential: family,
          leaves,
          stats: await statsFor(leaves),
          recipient: Keypair.random().publicKey(),
        });
        expect(plan.fits).toBe(false);
        const error = await proveClaim(plan.input, plan, wasm(), zkey()).then(
          () => undefined,
          (e: unknown) => e,
        );
        expect(error).toBeDefined();
        expect(witnessRefusal(error)).toMatchObject({ template: o.template, line: o.line });
      }
      expect(witnessRefusal(new Error("HTTP 500"))).toBeUndefined();
    },
    60_000,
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

describe("credenciais de demonstração publicadas (v3)", () => {
  const raw = JSON.parse(readFileSync(join("web", "public", "demo", DEMO_CREDENTIALS_FILE), "utf8"));
  const criteria: Criteria = {
    municipios: raw.campaign.municipios.map((m: { code: number }) => m.code),
    rendaMax: raw.campaign.renda_max_centavos,
  };

  it("são da campanha de demonstração deste aid, marcadas como demonstração, com 100 famílias (70 que se encaixam)", () => {
    expect(raw.aviso).toMatch(/^CREDENCIAIS DE DEMONSTRAÇÃO/);
    expect(raw.notice).toMatch(/^DEMO CREDENTIALS/);
    expect(raw.version).toBe(3);
    expect(raw.contracts.aid).toBe(CONTRACTS.aid);
    expect(raw.campaign.campaign_id).toBe(DEMO_CAMPAIGN);
    expect(DEMO_CAMPAIGN).toBeGreaterThan(3);
    const creds = parseDemoCredentials(raw, { aid: CONTRACTS.aid, campaignId: DEMO_CAMPAIGN });
    expect(creds).toHaveLength(DEMO_FAMILIES);
    expect(creds.map((c) => c.number)).toEqual(Array.from({ length: DEMO_FAMILIES }, (_, i) => i + 1));
    expect(creds.filter((c) => fitsCriteria(c, criteria))).toHaveLength(DEMO_FIT);
    expect(raw.eligible_families).toBe(DEMO_FIT);
    expect(() => parseDemoCredentials(raw, { aid: CONTRACTS.aid, campaignId: 1 })).toThrow();
    expect(() => parseDemoCredentials({ ...raw, version: 2 }, { aid: CONTRACTS.aid, campaignId: DEMO_CAMPAIGN })).toThrow();
  });

  it("cada folha é P2(P2(nullifierKey, secret), P2(município, renda)), sem repetidas, e o 'eligible' é o do fitsCriteria", async () => {
    const creds = parseDemoCredentials(raw, { aid: CONTRACTS.aid, campaignId: DEMO_CAMPAIGN });
    for (const [i, c] of creds.entries()) {
      expect(await poseidon2(c.nullifierKey, c.secret)).toBe(c.commitment);
      expect(await leafOf(c.commitment, c)).toBe(c.leaf);
      expect(raw.credentials[i].eligible).toBe(fitsCriteria(c, criteria));
      expect(mismatchOf(c, criteria) === undefined).toBe(raw.credentials[i].eligible);
    }
    expect(new Set(creds.map((c) => c.leaf)).size).toBe(creds.length);
  });

  it("os critérios do arquivo dão o hash gravado na campanha", async () => {
    expect(await criteriaHashOf(criteria)).toBe(BigInt(raw.campaign.criteria_hash));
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

describe("avisos do site", () => {
  it("o campo explica, nas duas línguas, que só as credenciais públicas deixam ver quem sacou", () => {
    // As três frases que importam: os segredos são públicos (por isso o site vê quem sacou),
    // a rede sozinha não liga saque a flor, e numa campanha real só a família sabe.
    const phrases = {
      pt: [/segredos públicos, por isso este site consegue ver quais delas já sacaram/, /A rede, sozinha, não liga um saque a uma flor/, /Numa campanha real, só a própria família sabe/],
      en: [/public secrets, so this site can tell which of them have claimed/, /The network alone does not link a claim to a flower/, /In a real campaign, only the family itself knows/],
    };
    for (const l of ["pt", "en"] as const) {
      setLang(l);
      const caption = t("field.caption");
      const privacy = t("field.privacy", { demo: DEMO_FAMILIES });
      expect(caption).not.toMatch(/não há como saber|no way to tell/);
      expect(privacy).toContain(String(DEMO_FAMILIES));
      expect(privacy).not.toMatch(/\{\w+\}/);
      for (const re of phrases[l]) expect(privacy, `${l}: ${re}`).toMatch(re);
    }
    setLang("pt");
  });

  it("o painel da rede diz que o navegador consulta o RPC sobre os nullifiers públicos antes do saque", () => {
    // Como o makeClaim dos scripts e o modelo de ameaças: a família real não pergunta is_spent nem pelo próprio nullifier.
    const phrases = {
      pt: [/o que vai na transação do saque/, /consulta o RPC sobre os nullifiers das credenciais públicas/, /a família não consultaria nem o seu: quem opera o RPC veria o nullifier antes do saque/],
      en: [/What goes into the claim transaction/, /asks the RPC about the nullifiers of the public credentials/, /the family would not ask even about its own: whoever runs the RPC would see the nullifier before the claim/],
    };
    for (const l of ["pt", "en"] as const) {
      setLang(l);
      const text = t("network.text");
      expect(text).not.toMatch(/Tudo o que sai do seu navegador|Everything that leaves your browser/);
      expect(text).not.toMatch(/consultaria só o seu|would ask only about its own/);
      for (const re of phrases[l]) expect(text, `${l}: ${re}`).toMatch(re);
    }
    setLang("pt");
  });

  it("os arquivos do circuito dizem de onde vem cada um: claim do repositório, hash2 compilado no build", () => {
    for (const l of ["pt", "en"] as const) {
      setLang(l);
      const text = t("audit.files.text");
      expect(text).toContain(".artifacts/zk/claim/");
      expect(text).toContain("circuits/hash2");
      expect(text).toContain("npm run circuit:hash2");
      expect(text).not.toMatch(/^(Os mesmos do repositório|The same as in the repository)/);
    }
    setLang("pt");
  });

  it("a conferência do sha256 não promete mais do que faz: o hash vem no próprio site, a âncora é o build e o README", () => {
    const phrases = {
      pt: [/com o que o build gravou neste mesmo site/, /download corrompido/, /mas não um servidor comprometido/, /A âncora é o build reproduzível/, /README/],
      en: [/with the one the build recorded in this same site/, /corrupted download/, /but not a compromised server/, /The anchor is the reproducible build/, /README/],
    };
    for (const l of ["pt", "en"] as const) {
      setLang(l);
      const text = t("audit.files.text");
      for (const re of phrases[l]) expect(text, `${l}: ${re}`).toMatch(re);
      expect(text).not.toMatch(/conferidos pelo sha256|checked by sha256/);
      expect(t("step.detail.circuit", { mb: "6,1" })).toMatch(/build/);
      expect(t("audit.files.checked")).toMatch(/build/);
    }
    setLang("pt");
  });

  it("a chave da carteira de teste só aparece com o aviso: só testnet, e quem tiver a chave controla a carteira", () => {
    setLang("pt");
    expect(t("browser.wallet.show")).toBe("Mostrar a chave desta carteira de teste");
    expect(t("browser.wallet.warning")).toMatch(/^Só vale na testnet\. Quem tiver esta chave controla a carteira/);
    setLang("en");
    expect(t("browser.wallet.show")).toBe("Show this test wallet's key");
    expect(t("browser.wallet.warning")).toMatch(/^Testnet only\. Whoever has this key controls the wallet/);
    setLang("pt");
  });

  it("credenciais esgotadas e prova de controle sem credencial livre têm mensagem própria, com os números", () => {
    for (const l of ["pt", "en"] as const) {
      setLang(l);
      const none = t("claim.credential.none", { fit: DEMO_FIT, campaign: DEMO_CAMPAIGN });
      expect(none).toContain(String(DEMO_FIT));
      expect(none).toContain(String(DEMO_CAMPAIGN));
      expect(t("attacks.valid.none", { fit: DEMO_FIT })).toContain(String(DEMO_FIT));
      expect(t("claim.credential.onlyOne", { family: 17 })).toContain("17");
      expect(t("attacks.valid.onlySelected", { family: 17 })).toContain("17");
      expect(t("link.newTab")).toMatch(/^\(.+\)$/);
    }
    setLang("pt");
  });

  it("o aviso de licenças publicado com o site traz a GPL-3.0, a Apache-2.0 e as versões instaladas dos pacotes empacotados", () => {
    const text = readFileSync(join("web", "public", "licencas.txt"), "utf8");
    expect(text).toContain("GNU GENERAL PUBLIC LICENSE");
    expect(text).toContain("Apache License");
    expect(text).toContain("https://github.com/otavioturatti/mandacaru");
    // Os da lista do Vite e, à mão, os que vêm embutidos no build de navegador do snarkjs ou
    // importados pelo ffjavascript (a lista do Vite não os enxerga).
    const embedded = ["fastfile", "@iden3/binfileutils", "r1csfile", "@iden3/bigarray", "wasmcurves", "wasmbuilder", "blake2b-wasm", "js-sha3", "nanoassert", "b4a"];
    for (const name of ["snarkjs", "ffjavascript", "@stellar/stellar-sdk", "circom_runtime", "@caatinga/zk", "buffer", ...embedded]) {
      const { version } = JSON.parse(readFileSync(join("node_modules", name, "package.json"), "utf8")) as { version: string };
      expect(text, `${name} ${version}`).toContain(`## ${name} - ${version}`);
    }
    // O cabeçalho é nosso; os textos das licenças, copiados sem alteração, vêm depois do traço.
    expect(text.split("-----")[0]).not.toMatch(/[\u2013\u2014]/);
    // O bloco escrito \u00e0 m\u00e3o, dos pacotes que a lista do Vite n\u00e3o enxerga: sem travess\u00e3o, e os
    // da iden3 marcados como GPL-3.0.
    const ours = text.slice(text.indexOf("# Pacotes que a lista do Vite"), text.indexOf("## fastfile"));
    expect(ours.length).toBeGreaterThan(100);
    expect(ours).not.toMatch(/[\u2013\u2014]/);
    for (const name of embedded.slice(0, 6)) expect(text).toContain(`## ${name} - `);
    for (const name of embedded.slice(0, 6)) expect(text.split(`## ${name} - `)[1].split("\n")[0]).toMatch(/\(GPL-3\.0\)$/);
  });
});

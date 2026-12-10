import "@fontsource/gloock/latin-400.css";
import "@fontsource/atkinson-hyperlegible-next/latin-400.css";
import "@fontsource/atkinson-hyperlegible-next/latin-700.css";
import "@fontsource/atkinson-hyperlegible-mono/latin-400.css";
import "./styles.css";
import { hash } from "@stellar/stellar-sdk";
import type { CampaignStats } from "../../scripts/lib/aid-types.ts";
import type { ClaimPackage } from "../../scripts/lib/shared/claim.ts";
import { toHex } from "../../scripts/lib/shared/encoding.ts";
import type { Poseidon } from "../../scripts/lib/shared/poseidon.ts";
import { ContractCallError, ledgerTime, txLink } from "../../scripts/lib/shared/stellar.ts";
import {
  CAATINGA_PR_URL,
  CAMPAIGN_TXS,
  CONTRACTS,
  contractLink,
  DEMO_CAMPAIGN,
  DEMO_CREDENTIALS_FILE,
  FAILED_TXS,
  repoFile,
  REPO_URL,
  SPENT_PACKAGE_FILE,
  VIDEO_URL,
} from "./config.ts";
import { ext, h, mono, type Child } from "./dom.ts";
import { buildField, flowerSprite, type FieldView } from "./field.ts";
import { hex64, integer, megabytes, middle, money, seconds, utcDate, utcDay } from "./format.ts";
import { countWord, hasKey, lang, setLang, t, type Key, type Lang } from "./i18n.ts";
import { replay, swapRecipient, tamperedProof, type AttackOutcome } from "./lib/attacks.ts";
import { commitmentsOf, isSpent, listCampaigns } from "./lib/chain.ts";
import {
  climb,
  nullifierOf,
  proveFor,
  runClaim,
  type CircuitFiles,
  type ClaimPlan,
  type ClaimResult,
  type ProvedPackage,
  type StepId,
} from "./lib/claim.ts";
import { parseDemoCredentials, type Credential } from "./lib/credentials.ts";
import { campaignStateKey, checkRoot, type RootCheck } from "./lib/panel.ts";
import { poseidonFromWasm } from "./lib/zk.ts";

// ---------------------------------------------------------------- arquivos do circuito

const BASE = import.meta.env.BASE_URL;
type ZkName = keyof typeof __ZK_FILES__;
const fileStatus: Partial<Record<ZkName, "ok">> = {};

/** Baixa um arquivo do circuito e confere o sha256 com o do repositório, calculado no build. */
async function fetchChecked(name: ZkName): Promise<Uint8Array> {
  const res = await fetch(`${BASE}${name}`);
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  const digest = toHex(Uint8Array.from(hash(bytes as Parameters<typeof hash>[0])));
  if (digest !== __ZK_FILES__[name].sha256) throw new Error(`${name}: sha256 diferente do repositório`);
  fileStatus[name] = "ok";
  return bytes;
}

let poseidonPromise: Promise<Poseidon> | undefined;
function poseidon(): Promise<Poseidon> {
  poseidonPromise ??= fetchChecked("zk/hash2.wasm")
    .then(poseidonFromWasm)
    .catch((e) => {
      poseidonPromise = undefined;
      throw e;
    });
  return poseidonPromise;
}

let circuitPromise: Promise<CircuitFiles> | undefined;
function loadCircuit(): Promise<CircuitFiles> {
  circuitPromise ??= Promise.all([fetchChecked("zk/claim.wasm"), fetchChecked("zk/claim.zkey")])
    .then(([wasm, zkey]) => ({ wasm, zkey }))
    .catch((e) => {
      circuitPromise = undefined;
      throw e;
    });
  return circuitPromise;
}

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------------------------------------------------------------- estado

type RootState = { status: "pending" } | { status: "done"; check: RootCheck } | { status: "error"; message: string };
type CampaignRow = { id: number; stats: CampaignStats; root: RootState };
type StepState = { status: "waiting" | "running" | "done" | "error"; detail?: Record<string, string | number> };
type AttackId = "replay" | "swap" | "forged";
type AttackState = { running: boolean; outcome?: AttackOutcome; error?: string; /** Quando a resposta chegou (para o carimbo bater uma vez só). */ at?: number };

const STEPS: StepId[] = ["wallet", "tree", "circuit", "prove", "relayer", "submit", "balance"];
const LEVELS = 16;
const freshSteps = () => Object.fromEntries(STEPS.map((s) => [s, { status: "waiting" }])) as Record<StepId, StepState>;
const freshClaim = () => ({
  running: false,
  steps: freshSteps(),
  wallet: "",
  plan: undefined as ClaimPlan | undefined,
  /** Os 17 nós do caminho, da folha (0) até a raiz (16). */
  path: undefined as bigint[] | undefined,
  /** Quantos nós do caminho já acenderam, de baixo para cima. */
  lit: 0,
  pkg: undefined as ClaimPackage | undefined,
  relayer: "",
  result: undefined as ClaimResult | undefined,
  /** A flor da credencial já voltou para o meio das outras. */
  dissolved: false,
  error: "",
});

const state = {
  panel: { status: "loading" as "loading" | "ready" | "error", error: "", now: 0n, campaigns: [] as CampaignRow[] },
  field: { status: "loading" as "loading" | "ready" | "error", error: "", commitments: [] as bigint[], inspected: undefined as number | undefined },
  credentials: { status: "loading" as "loading" | "ready" | "error", error: "", list: [] as Credential[] },
  selected: { family: 0, spent: undefined as boolean | undefined, checking: false },
  claim: freshClaim(),
  attacks: {
    demoSpent: undefined as { pkg: ClaimPackage; hash: string } | undefined,
    /** O último saque feito pelo visitante nesta aba. */
    mySpent: undefined as { pkg: ClaimPackage; hash: string } | undefined,
    valid: undefined as (ProvedPackage & { family: number }) | undefined,
    validRunning: false,
    validError: "",
    results: { replay: { running: false }, swap: { running: false }, forged: { running: false } } as Record<AttackId, AttackState>,
  },
};

// ---------------------------------------------------------------- esqueleto e regiões

type Slot =
  | "header"
  | "heroText"
  | "fieldNote"
  | "claimHead"
  | "rail"
  | "browserHead"
  | "browser"
  | "network"
  | "attacks"
  | "audit"
  | "footer";

const slots = {} as Record<Slot, HTMLElement>;
const slot = (name: Slot, tag: keyof HTMLElementTagNameMap = "div", attrs: Record<string, string> = {}) => {
  const el = h(tag, attrs);
  slots[name] = el;
  return el;
};

const app = document.getElementById("app")!;
const announcer = document.getElementById("announcer")!;
const heroFieldHost = h("div", {
  id: "campo",
  class: "campo campo-heroi",
  tabindex: "0",
  role: "group",
  onkeydown: (e: Event) => fieldKeys(e as KeyboardEvent),
  onblur: () => inspect(undefined),
});
const miniFieldHost = h("div", { class: "campo campo-mini", "aria-hidden": "true" });
let heroField: FieldView | undefined;
let miniField: FieldView | undefined;

document.body.prepend(flowerSprite());
app.replaceChildren(
  slot("header", "header", { class: "topo" }),
  h(
    "main",
    { id: "main" },
    h(
      "section",
      { class: "heroi", "aria-labelledby": "hero-title" },
      h("div", { class: "largura heroi-grade" }, slot("heroText", "div", { class: "heroi-texto" }), h("figure", { class: "heroi-campo" }, heroFieldHost, slot("fieldNote", "figcaption"))),
    ),
    h(
      "section",
      { id: "sacar", class: "secao saque largura", "aria-labelledby": "sacar-title" },
      h(
        "div",
        {},
        slot("claimHead"),
        slot("rail"),
        h(
          "div",
          { class: "lados" },
          h("article", { class: "lado navegador", "aria-labelledby": "navegador-title" }, slot("browserHead", "div", { class: "navegador-topo" }), miniFieldHost, slot("browser", "div", { class: "navegador-corpo" })),
          slot("network", "article", { class: "lado rede", "aria-labelledby": "rede-title" }),
        ),
      ),
    ),
    slot("attacks", "section", { id: "fraudes", class: "secao fraudes largura", "aria-labelledby": "fraudes-title" }),
    slot("audit", "section", { id: "conferir", class: "secao conferir largura", "aria-labelledby": "conferir-title" }),
  ),
  slot("footer", "footer", { class: "rodape" }),
);

const painters: Record<Slot, () => Child> = {
  header,
  heroText,
  fieldNote,
  claimHead,
  rail,
  browserHead,
  browser,
  network,
  attacks: attacksSection,
  audit: auditSection,
  footer,
};

/** Redesenha as regiões pedidas, devolvendo o foco (e o que se estava digitando) pelo id. */
function paint(...names: Slot[]): void {
  const active = document.activeElement;
  const focused = active?.id;
  const typing = active instanceof HTMLInputElement ? active.value : undefined;
  for (const name of names) slots[name].replaceChildren(...nodes(painters[name]()));
  if (!focused || !names.some((n) => slots[n].contains(document.getElementById(focused)))) return;
  const again = document.getElementById(focused);
  if (again instanceof HTMLInputElement && typing !== undefined) again.value = typing;
  again?.focus();
}
const ALL: Slot[] = Object.keys(painters) as Slot[];

function nodes(c: Child): (Node | string)[] {
  if (c === null || c === undefined || c === false) return [];
  if (Array.isArray(c)) return c.flatMap(nodes);
  return [typeof c === "number" ? String(c) : c];
}

function announce(text: string): void {
  announcer.textContent = text;
}

function errorText(e: unknown): string {
  if (e instanceof ContractCallError) {
    const key = `error.${e.code}`;
    const plain = hasKey(key) ? t(key as Key) : "";
    return `${plain} (${e.errorName}, #${e.code})`.trim();
  }
  return (e as Error)?.message ?? String(e);
}

/** Um hash ou endereço longo: começo e fim na tela, o valor inteiro no título. */
const short = (text: string, head = 8, tail = 6) => mono(middle(text, head, tail), text);
const flowerIcon = (petals = 12, cls = "icone-flor") => {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("viewBox", "-20 -20 40 40");
  s.setAttribute("aria-hidden", "true");
  s.setAttribute("class", cls);
  const u = document.createElementNS("http://www.w3.org/2000/svg", "use");
  u.setAttribute("href", `#flor-${petals}`);
  s.appendChild(u);
  return s;
};

// ---------------------------------------------------------------- topo

function header(): Child {
  const langButton = (l: Lang, label: string) =>
    h(
      "button",
      {
        id: `lang-${l}`,
        type: "button",
        class: "idioma-botao",
        "aria-pressed": lang() === l ? "true" : "false",
        lang: l === "pt" ? "pt-BR" : "en",
        onclick: () => switchLang(l),
      },
      label,
    );
  return h(
    "div",
    { class: "largura topo-linha" },
    h("a", { class: "marca", href: "#main" }, flowerIcon(), h("span", {}, "Mandacaru")),
    h(
      "nav",
      { class: "topo-nav", "aria-label": t("nav.label") },
      h("a", { href: "#sacar" }, t("nav.claim")),
      h("a", { href: "#fraudes" }, t("nav.attacks")),
      h("a", { href: "#conferir" }, t("nav.audit")),
    ),
    h("div", { class: "idioma", role: "group", "aria-label": t("lang.label") }, langButton("pt", "PT"), langButton("en", "EN")),
  );
}

// ---------------------------------------------------------------- herói: a multidão

function demoStats(): CampaignStats | undefined {
  return state.panel.campaigns.find((c) => c.id === DEMO_CAMPAIGN)?.stats;
}

function heroText(): Child {
  const l = lang();
  const s = demoStats();
  const total = s ? s.enrolled : state.field.commitments.length || 100;
  let title: string;
  if (!s) title = t("hero.title.loading", { campaign: DEMO_CAMPAIGN });
  else if (s.claimed === 0) title = t("hero.title.none", { total });
  else if (s.claimed === 1) title = t("hero.title.one", { total });
  else if (s.claimed >= total) title = t("hero.title.all", { total });
  else title = t("hero.title.many", { count: countWord(s.claimed), total });
  return [
    h("h1", { id: "hero-title" }, title),
    h("p", { class: "heroi-corpo" }, t("hero.text")),
    h(
      "p",
      { class: "heroi-numeros" },
      s
        ? t("hero.stats", {
            campaign: DEMO_CAMPAIGN,
            amount: money(BigInt(s.amount), l),
            deadline: utcDay(BigInt(s.claim_until), l),
            balance: money(BigInt(s.balance), l),
          })
        : t("hero.stats.loading", { campaign: DEMO_CAMPAIGN }),
    ),
    h(
      "div",
      { class: "acoes" },
      h("a", { class: "botao principal", href: "#sacar" }, t("hero.cta")),
      h("a", { class: "link-forte", href: "#conferir" }, t("hero.audit")),
    ),
  ];
}

function fieldNote(): Child {
  const f = state.field;
  heroFieldHost.setAttribute("aria-label", t("field.label", { total: f.commitments.length || 100, campaign: DEMO_CAMPAIGN }));
  heroFieldHost.setAttribute("aria-describedby", "campo-legenda");
  if (f.status === "loading") return h("p", { class: "campo-estado", role: "status" }, t("field.loading"));
  if (f.status === "error")
    return h(
      "p",
      { class: "campo-estado", role: "alert" },
      t("field.error", { message: f.error }),
      " ",
      h("button", { id: "field-retry", type: "button", class: "botao discreto", onclick: () => void loadField() }, t("field.retry")),
    );
  const i = f.inspected;
  return [
    h(
      "p",
      { class: "campo-leitura", "aria-live": "polite" },
      i === undefined
        ? ""
        : [h("span", {}, t("field.readout", { n: i + 1 })), " ", short(hex64(f.commitments[i]), 16, 10)],
    ),
    h("p", { id: "campo-legenda", class: "campo-legenda" }, t("field.caption")),
  ];
}

function inspect(i: number | undefined): void {
  if (state.field.inspected === i) return;
  state.field.inspected = i;
  heroField?.inspect(i);
  paint("fieldNote");
}

function fieldKeys(e: KeyboardEvent): void {
  const n = state.field.commitments.length;
  if (!n) return;
  const i = state.field.inspected;
  const moves: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 10, ArrowUp: -10 };
  let next: number | undefined;
  if (e.key in moves) next = i === undefined ? 0 : Math.min(n - 1, Math.max(0, i + moves[e.key]));
  else if (e.key === "Home") next = 0;
  else if (e.key === "End") next = n - 1;
  else if (e.key === "Escape") next = undefined;
  else return;
  e.preventDefault();
  inspect(next);
}

async function loadField(): Promise<void> {
  state.field.status = "loading";
  paint("fieldNote");
  try {
    const commitments = await commitmentsOf(DEMO_CAMPAIGN);
    state.field = { status: "ready", error: "", commitments, inspected: undefined };
    heroField = buildField(commitments, inspect);
    miniField = buildField(commitments);
    heroFieldHost.replaceChildren(heroField.el);
    miniFieldHost.replaceChildren(miniField.el);
    markMine();
  } catch (e) {
    state.field.status = "error";
    state.field.error = errorText(e);
  }
  paint("fieldNote", "heroText", "browserHead");
}

/** Destaca, só no campo do saque, a flor da credencial escolhida. */
function markMine(): void {
  const cred = credentialOf(state.selected.family);
  const index = cred && !state.claim.dissolved ? state.field.commitments.indexOf(cred.commitment) : -1;
  miniField?.setMine(index >= 0 ? index : undefined);
}

// ---------------------------------------------------------------- saque

function credentialOf(family: number): Credential | undefined {
  return state.credentials.list[family - 1];
}

let typingTimer: ReturnType<typeof setTimeout> | undefined;

function selectFamily(family: number, spent?: boolean): void {
  state.selected = { family, spent, checking: spent === undefined };
  if (!state.claim.running) {
    state.claim = freshClaim();
    clearTimeout(lightTimer);
  }
  markMine();
}

async function checkSelected(): Promise<void> {
  const cred = credentialOf(state.selected.family);
  if (!cred) return;
  state.selected.checking = true;
  state.selected.spent = undefined;
  paint("claimHead");
  try {
    const nullifier = await nullifierOf(await poseidon(), CONTRACTS.aid, DEMO_CAMPAIGN, cred.nullifierKey);
    const spent = await isSpent(DEMO_CAMPAIGN, nullifier);
    if (state.selected.family === cred.family) state.selected.spent = spent;
  } catch (e) {
    state.claim.error = errorText(e);
  } finally {
    state.selected.checking = false;
    paint("claimHead", "network");
  }
}

/** Sorteia uma credencial que ainda não sacou (diferente de `except`). */
async function pickFree(except = 0): Promise<Credential | undefined> {
  const order = state.credentials.list.map((c) => c.family).filter((f) => f !== except);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const p = await poseidon();
  for (const family of order) {
    const cred = credentialOf(family)!;
    if (!(await isSpent(DEMO_CAMPAIGN, await nullifierOf(p, CONTRACTS.aid, DEMO_CAMPAIGN, cred.nullifierKey)))) return cred;
  }
  return undefined;
}

async function randomCredential(): Promise<void> {
  state.selected.checking = true;
  state.selected.spent = undefined;
  announce(t("claim.credential.picking"));
  paint("claimHead");
  try {
    const cred = await pickFree(state.selected.family);
    if (cred) {
      selectFamily(cred.family, false);
      announce(t("claim.credential.free", { family: cred.family }));
    } else {
      state.selected.checking = false;
      state.claim.error = t("claim.credential.none");
    }
  } catch (e) {
    state.selected.checking = false;
    state.claim.error = errorText(e);
  }
  paint("claimHead", "rail", "browserHead", "browser", "network");
}

function claimHead(): Child {
  const total = state.credentials.list.length || 100;
  const c = state.claim;
  const sel = state.selected;
  const cred = credentialOf(sel.family);
  const canStart = !!cred && sel.spent === false && !sel.checking && !c.running;
  const again = !!c.result && !c.running;

  let status: Child = "";
  if (state.credentials.status === "loading") status = t("claim.credential.loading");
  else if (state.credentials.status === "error") status = state.credentials.error;
  else if (sel.checking) status = cred ? t("claim.credential.checking", { family: cred.family }) : t("claim.credential.picking");
  else if (cred && sel.spent !== undefined)
    status = h("span", { class: sel.spent ? "aviso" : "certo" }, t(sel.spent ? "claim.credential.spent" : "claim.credential.free", { family: cred.family }));

  return [
    h("h2", { id: "sacar-title" }, t("claim.title")),
    h("p", { class: "abertura" }, t("claim.lead", { total, campaign: DEMO_CAMPAIGN })),
    h(
      "div",
      { class: "escolha" },
      h(
        "div",
        { class: "escolha-campo" },
        h("label", { for: "cred-input" }, t("claim.credential.label", { total })),
        h("input", {
          id: "cred-input",
          type: "number",
          inputmode: "numeric",
          min: 1,
          max: total,
          value: sel.family || "",
          disabled: c.running || state.credentials.status !== "ready",
          // Confere enquanto a pessoa digita (com uma pausa curta), para o botão de sacar já
          // estar certo quando ela clicar nele.
          oninput: (e: Event) => {
            const n = Number((e.target as HTMLInputElement).value);
            clearTimeout(typingTimer);
            if (Number.isInteger(n) && n >= 1 && n <= total && n !== state.selected.family) {
              typingTimer = setTimeout(() => {
                selectFamily(n);
                paint("rail", "browserHead", "browser", "network");
                void checkSelected();
              }, 300);
            }
          },
        }),
      ),
      h(
        "button",
        {
          id: "cred-random",
          type: "button",
          class: "botao secundario",
          disabled: c.running || sel.checking || state.credentials.status !== "ready",
          onclick: () => void randomCredential(),
        },
        t("claim.credential.random"),
      ),
      h(
        "button",
        {
          id: "claim-start",
          type: "button",
          class: "botao principal",
          disabled: !canStart && !again,
          onclick: () => void (again ? resetClaim() : startClaim()),
        },
        c.running ? t("claim.running") : again ? t("claim.again") : t("claim.start"),
      ),
    ),
    h("p", { class: "escolha-estado", role: "status" }, status),
    h("p", { class: "nota" }, t("claim.credential.note")),
  ];
}

function rail(): Child {
  const l = lang();
  return h(
    "ol",
    { class: "trilha", "aria-label": t("claim.steps") },
    ...STEPS.map((id) => {
      const s = state.claim.steps[id];
      const d = s.detail ?? {};
      let detail = "";
      if (s.status === "done") {
        if (id === "tree") detail = t("step.detail.tree", { position: d.position, enrolled: d.enrolled });
        else if (id === "circuit") detail = t("step.detail.circuit", { mb: megabytes(Number(d.bytes), l) });
        else if (id === "prove") detail = t("step.detail.prove", { seconds: seconds(Number(d.ms), l) });
        else if (id === "relayer") detail = t("step.detail.relayer");
        else if (id === "submit") detail = t("step.detail.submit");
        else if (id === "balance") detail = t("step.detail.balance", { amount: money(BigInt(d.balance), l) });
      }
      return h(
        "li",
        { class: `passo ${s.status}`, "aria-current": s.status === "running" ? "step" : null },
        h("span", { class: "passo-nome" }, t(`step.${id}` as Key)),
        h("span", { class: "sr-only" }, ` (${t(`step.status.${s.status}` as Key)})`),
        h("span", { class: "passo-detalhe" }, detail),
      );
    }),
  );
}

function browserHead(): Child {
  const cred = credentialOf(state.selected.family);
  let caption: string;
  if (state.claim.dissolved) caption = t("browser.flower.back");
  else if (cred && state.field.status === "ready") caption = t("browser.flower.mine", { family: cred.family });
  else caption = t("browser.flower.none");
  return [h("h3", { id: "navegador-title" }, t("browser.title")), h("p", { class: "flor-legenda", "aria-live": "polite" }, caption)];
}

function browser(): Child {
  const cred = credentialOf(state.selected.family);
  const c = state.claim;
  const secrets = h(
    "dl",
    { class: "pares" },
    h("dt", {}, t("browser.secrets")),
    h("dd", {}, cred ? [h("span", { class: "par-nome" }, "nullifierKey "), short(hex64(cred.nullifierKey), 10, 6)] : "…"),
    h("dd", {}, cred ? [h("span", { class: "par-nome" }, "secret "), short(hex64(cred.secret), 10, 6)] : ""),
    h("dt", {}, t("browser.wallet")),
    h("dd", {}, c.wallet ? short(c.wallet, 8, 6) : h("span", { class: "espera" }, t("browser.wallet.waiting"))),
    c.wallet ? h("dd", { class: "par-nota" }, t("browser.wallet.note")) : null,
  );

  // A subida: da raiz (em cima) até a folha (embaixo), acendendo de baixo para cima.
  const rows: HTMLElement[] = [];
  for (let level = LEVELS; level >= 0; level--) {
    const node = c.path?.[level];
    const lit = level < c.lit;
    const name = level === 0 ? t("browser.climb.leaf") : level === LEVELS ? t("browser.climb.root") : t("browser.climb.level", { n: level });
    rows.push(
      h(
        "li",
        { class: `nivel${lit ? " aceso" : ""}${lit && level === c.lit - 1 && !reducedMotion() ? " agora" : ""}${level === LEVELS ? " raiz" : ""}` },
        h("span", { class: "nivel-nome" }, name),
        h("span", { class: "nivel-ponto", "aria-hidden": "true" }),
        node === undefined ? h("span", { class: "sr-only" }, t("browser.climb.waiting")) : short(hex64(node), 10, 6),
      ),
    );
  }
  const rootOk = c.lit > LEVELS && c.plan && c.path?.[LEVELS] === c.plan.root;
  return [
    secrets,
    h("h4", {}, t("browser.climb.title")),
    h("p", { class: "nota" }, t("browser.climb.text")),
    h("ol", { class: "subida" }, ...rows),
    rootOk ? h("p", { class: "certo subida-ok" }, t("browser.climb.ok")) : null,
  ];
}

function network(): Child {
  const l = lang();
  const c = state.claim;
  const r = c.result;
  const row = (label: Key, value: Child, note?: string) => [
    h("dt", {}, t(label)),
    h("dd", { class: value ? "chegou" : "" }, value || h("span", { class: "espera" }, t("network.waiting")), note ? h("span", { class: "par-nota" }, note) : null),
  ];
  const pkg = c.pkg;
  const nullifier = pkg ? hex64(BigInt(pkg.nullifier_hash)) : "";
  const submitted = c.steps.submit.status === "done" ? String(c.steps.submit.detail?.hash ?? "") : "";
  const balance = c.steps.balance.status === "done" ? money(BigInt(c.steps.balance.detail?.balance ?? 0), l) : "";
  return [
    h("h3", { id: "rede-title" }, t("network.title")),
    h("p", { class: "nota" }, t("network.text")),
    h(
      "dl",
      { class: "visto" },
      row("network.campaign", credentialOf(state.selected.family) ? String(DEMO_CAMPAIGN) : ""),
      row("network.root", c.plan ? short(hex64(c.plan.root), 10, 6) : ""),
      row("network.nullifier", pkg ? short(nullifier, 10, 6) : ""),
      row("network.recipient", pkg ? short(pkg.recipient, 8, 6) : ""),
      row(
        "network.proof",
        pkg
          ? (["a", "b", "c"] as const).map((k) => h("span", { class: "prova-parte" }, h("span", { class: "par-nome" }, `${k} `), short(pkg.proof[k], 8, 6)))
          : "",
      ),
      row("network.relayer", c.relayer ? short(c.relayer, 8, 6) : "", c.relayer ? t("network.relayer.note") : undefined),
      row("network.tx", submitted ? ext(txLink(submitted), short(submitted, 8, 6)) : ""),
      row("network.balance", balance),
    ),
    r
      ? h(
          "div",
          { class: "feito", role: "status" },
          h("p", {}, t("claim.done", { amount: money(r.balanceAfter - r.balanceBefore, l) })),
          h("p", {}, ext(txLink(r.hash), t("claim.viewTx"))),
        )
      : null,
    c.error ? h("p", { class: "erro", role: "alert" }, t("claim.error", { message: c.error })) : null,
  ];
}

let lightTimer: ReturnType<typeof setTimeout> | undefined;

/** Acende o caminho nível a nível enquanto a prova é calculada. */
function startLighting(): void {
  if (reducedMotion()) return;
  const tick = () => {
    if (state.claim.lit > LEVELS) return;
    state.claim.lit += 1;
    paint("browser");
    lightTimer = setTimeout(tick, 70);
  };
  tick();
}

async function computePath(plan: ClaimPlan, cred: Credential): Promise<void> {
  const p = await poseidon();
  const nodes = await climb(p.poseidon2, cred.commitment, plan.input.pathSiblings.map(BigInt), plan.leafIndex);
  if (state.claim.plan === plan) {
    state.claim.path = nodes;
    paint("browser");
  }
}

/** A prova saiu: o caminho termina de acender e a flor volta para a multidão. */
async function proofOut(): Promise<void> {
  clearTimeout(lightTimer);
  state.claim.lit = LEVELS + 1;
  paint("browser", "network");
  await miniField?.dissolveMine(reducedMotion());
  state.claim.dissolved = true;
  announce(t("claim.dissolved"));
  paint("browserHead");
}

function resetClaim(): void {
  state.claim = freshClaim();
  void randomCredential();
}

async function startClaim(): Promise<void> {
  const cred = credentialOf(state.selected.family);
  // Só com a credencial conferida como livre, a mesma que a página mostra.
  if (!cred || state.claim.running || state.selected.checking || state.selected.spent !== false) return;
  // Um número digitado há menos de 300 ms ainda não foi conferido: espera a conferência.
  const typed = Number((document.getElementById("cred-input") as HTMLInputElement | null)?.value);
  if (typed && typed !== cred.family) return;
  state.claim = { ...freshClaim(), running: true };
  markMine();
  paint("claimHead", "rail", "browserHead", "browser", "network");
  let current: StepId | undefined;
  try {
    const result = await runClaim({
      credential: cred,
      aidId: CONTRACTS.aid,
      campaignId: DEMO_CAMPAIGN,
      poseidon: await poseidon(),
      loadCircuit,
      onStep: (e) => {
        current = e.id;
        const c = state.claim;
        c.steps[e.id] = { status: e.status, detail: e.detail };
        if (e.status === "running") announce(`${t(`step.${e.id}` as Key)}…`);
        if (e.id === "wallet" && e.status === "done") c.wallet = String(e.detail?.address ?? "");
        if (e.id === "tree" && e.status === "done" && e.plan) {
          c.plan = e.plan;
          void computePath(e.plan, cred);
        }
        if (e.id === "relayer" && e.status === "done") c.relayer = String(e.detail?.address ?? "");
        paint("rail", "browser", "network");
        if (e.id === "prove" && e.status === "running") startLighting();
        if (e.id === "prove" && e.status === "done") {
          c.pkg = e.pkg;
          void proofOut();
        }
      },
    });
    state.claim.result = result;
    state.claim.pkg = result.pkg;
    state.selected.spent = true;
    state.attacks.mySpent = { pkg: result.pkg, hash: result.hash };
    state.attacks.results.replay = { running: false };
    // A prova válida das fraudes 2 e 3 não pode ser da credencial que acabou de sacar.
    if (state.attacks.valid?.family === cred.family) state.attacks.valid = undefined;
    announce(t("claim.done", { amount: money(result.balanceAfter - result.balanceBefore, lang()) }));
    void loadPanel();
  } catch (e) {
    if (current) state.claim.steps[current] = { status: "error" };
    state.claim.error = errorText(e);
    clearTimeout(lightTimer);
    announce(t("claim.error", { message: state.claim.error }));
  } finally {
    state.claim.running = false;
    paint("claimHead", "rail", "browser", "network", "attacks");
  }
}

// ---------------------------------------------------------------- fraudes

/** O pacote já sacado para o replay: o do visitante, se ele sacou; senão, o publicado com o site. */
function spentForReplay(): { pkg: ClaimPackage; hash: string; mine: boolean } | undefined {
  const mine = state.attacks.mySpent;
  if (mine) return { ...mine, mine: true };
  const demo = state.attacks.demoSpent;
  return demo ? { ...demo, mine: false } : undefined;
}

let validPromise: Promise<void> | undefined;
/** Uma prova válida, ainda não usada, de outra credencial: o ponto de partida das fraudes 2 e 3. */
function ensureValidProof(): Promise<void> {
  if (state.attacks.valid) return Promise.resolve();
  validPromise ??= makeValidProof().finally(() => {
    validPromise = undefined;
  });
  return validPromise;
}

async function makeValidProof(): Promise<void> {
  const a = state.attacks;
  a.validRunning = true;
  a.validError = "";
  announce(t("attacks.valid.making"));
  paint("attacks");
  try {
    const cred = await pickFree(state.selected.family);
    if (!cred) throw new Error(t("claim.credential.none"));
    const proved = await proveFor({ credential: cred, aidId: CONTRACTS.aid, campaignId: DEMO_CAMPAIGN, poseidon: await poseidon(), loadCircuit });
    a.valid = { ...proved, family: cred.family };
  } catch (e) {
    a.validError = errorText(e);
  } finally {
    a.validRunning = false;
  }
}

async function runAttack(id: AttackId): Promise<void> {
  const r = state.attacks.results;
  r[id] = { running: true };
  paint("attacks");
  try {
    let outcome: AttackOutcome;
    if (id === "replay") {
      const spent = spentForReplay();
      if (!spent) throw new Error(SPENT_PACKAGE_FILE);
      announce(t("attacks.running"));
      outcome = await replay(spent.pkg);
    } else {
      await ensureValidProof();
      const valid = state.attacks.valid;
      if (!valid) throw new Error(state.attacks.validError);
      announce(t("attacks.running"));
      paint("attacks");
      outcome = id === "swap" ? await swapRecipient(valid.pkg) : await tamperedProof(valid.pkg);
    }
    r[id] = { running: false, outcome, at: performance.now() };
    announce(outcome.attack.accepted ? t("attacks.accepted") : stampText(outcome.attack.code, outcome.attack.name));
  } catch (e) {
    r[id] = { running: false, error: errorText(e) };
  }
  paint("attacks");
}

function stampText(code: number, name: string): string {
  if (code === 7) return t("stamp.7");
  if (code === 8) return t("stamp.8");
  return t("stamp.other", { name, code });
}

function attackRow(id: AttackId, extra: Child): HTMLElement {
  const l = lang();
  const s = state.attacks.results[id];
  const o = s.outcome;
  const yesNo = (b: boolean) => t(b ? "attacks.yes" : "attacks.no");
  const making = id !== "replay" && s.running && state.attacks.validRunning;
  let stamp: Child = null;
  if (o) {
    stamp = o.attack.accepted
      ? h("p", { class: "carimbo aceito" }, t("attacks.accepted"))
      : h("p", { class: `carimbo${!reducedMotion() && performance.now() - (s.at ?? 0) < 400 ? " batendo" : ""}` }, stampText(o.attack.code, o.attack.name));
  }
  return h(
    "li",
    { class: "tentativa", "aria-labelledby": `atk-${id}-title` },
    h(
      "div",
      { class: "tentativa-texto" },
      h("h3", { id: `atk-${id}-title` }, t(`attacks.${id}.title` as Key)),
      h("p", {}, t(`attacks.${id}.what` as Key)),
      extra,
      making ? h("p", { class: "nota", role: "status" }, t("attacks.valid.making")) : null,
      s.error ? h("p", { class: "erro", role: "alert" }, t("attacks.error", { message: s.error })) : null,
      o
        ? h(
            "div",
            { class: "tentativa-fatos" },
            o.control
              ? h("p", {}, o.control.accepted ? t("attacks.control.ok") : t("attacks.control.bad", { name: o.control.name, code: o.control.code }))
              : null,
            id === "swap" ? h("p", {}, t("attacks.thief"), " ", short(o.target, 8, 6)) : null,
            h("p", {}, t("attacks.unchanged", { before: yesNo(o.before.spent), after: yesNo(o.after.spent), balance: money(o.after.balance, l) })),
            o.attack.accepted ? null : h("p", { class: "porque" }, t(`attacks.${id}.why` as Key)),
          )
        : null,
    ),
    h(
      "div",
      { class: "tentativa-acao" },
      h(
        "button",
        { id: `atk-${id}`, type: "button", class: "botao secundario", disabled: s.running || (id === "replay" && !spentForReplay()), onclick: () => void runAttack(id) },
        s.running ? t("attacks.running") : t(`attacks.${id}.button` as Key),
      ),
      stamp,
    ),
  );
}

function attacksSection(): Child {
  const a = state.attacks;
  const spent = spentForReplay();
  const replaySource = spent
    ? h(
        "p",
        { class: "nota" },
        spent.mine ? t("attacks.replay.source.mine") : t("attacks.replay.source.demo", { campaign: DEMO_CAMPAIGN }),
        " ",
        ext(txLink(spent.hash), short(spent.hash, 8, 4)),
      )
    : null;
  const validNote = a.valid
    ? h("p", { class: "nota" }, t("attacks.valid.ready", { family: a.valid.family, seconds: seconds(a.valid.proved.ms, lang()) }))
    : h("p", { class: "nota" }, t("attacks.valid.needed"));
  return [
    h("h2", { id: "fraudes-title" }, t("attacks.title")),
    h("p", { class: "abertura" }, t("attacks.lead")),
    h("ul", { class: "tentativas" }, attackRow("replay", replaySource), attackRow("swap", validNote), attackRow("forged", validNote)),
    h(
      "div",
      { class: "falhas" },
      h("p", {}, t("attacks.failed")),
      h(
        "ul",
        {},
        ...FAILED_TXS.map((x) => h("li", {}, ext(txLink(x.hash), short(x.hash, 8, 4)), " ", h("span", { class: "nota" }, t(`attacks.failed.${x.origin}` as Key)))),
      ),
      h("p", {}, ext(repoFile("docs/DEMO_TXS.md"), t("attacks.failed.more"))),
    ),
  ];
}

// ---------------------------------------------------------------- auditoria

function auditSection(): Child {
  const l = lang();
  const p = state.panel;
  let body: Child;
  if (p.status === "loading" && p.campaigns.length === 0) body = h("p", { class: "nota", role: "status" }, t("audit.loading"));
  else if (p.status === "error") body = h("p", { class: "erro", role: "alert" }, t("audit.error", { message: p.error }));
  else if (p.campaigns.length === 0) body = h("p", {}, t("audit.none"));
  else {
    const col = (k: Key) => h("th", { scope: "col" }, t(k));
    const cell = (k: Key, ...content: Child[]) => h("td", { "data-rotulo": t(k) }, ...content);
    body = h(
      "div",
      { class: "tabela" },
      h(
        "table",
        {},
        h("caption", { class: "sr-only" }, t("audit.caption")),
        h(
          "thead",
          {},
          h(
            "tr",
            {},
            col("audit.col.campaign"),
            col("audit.col.enrolled"),
            col("audit.col.claimed"),
            col("audit.col.paid"),
            col("audit.col.balance"),
            col("audit.col.amount"),
            col("audit.col.deadline"),
            col("audit.col.state"),
            col("audit.col.root"),
          ),
        ),
        h(
          "tbody",
          {},
          ...p.campaigns.map((row) => {
            const s = row.stats;
            const stateKey = campaignStateKey(s, p.now);
            let root: Child;
            if (row.root.status === "pending") root = h("span", { class: "espera" }, t("audit.root.pending"));
            else if (row.root.status === "error") root = h("span", { class: "erro" }, t("audit.root.error", { message: row.root.message }));
            else
              root = row.root.check.ok
                ? [
                    h("span", { class: "certo" }, t("audit.root.ok")),
                    h("span", { class: "celula-nota" }, t("audit.root.okDetail", { count: integer(row.root.check.count, l), ms: integer(Math.round(row.root.check.ms), l) })),
                  ]
                : h("span", { class: "erro" }, t("audit.root.bad"));
            return h(
              "tr",
              { class: row.id === DEMO_CAMPAIGN ? "do-site" : "" },
              h("th", { scope: "row", "data-rotulo": t("audit.col.campaign") }, String(row.id), row.id === DEMO_CAMPAIGN ? h("span", { class: "celula-nota" }, t("audit.demo")) : null),
              cell("audit.col.enrolled", integer(s.enrolled, l)),
              cell("audit.col.claimed", integer(s.claimed, l)),
              cell("audit.col.paid", money(BigInt(s.paid), l)),
              cell("audit.col.balance", money(BigInt(s.balance), l)),
              cell("audit.col.amount", money(BigInt(s.amount), l)),
              cell("audit.col.deadline", utcDate(BigInt(s.claim_until), l)),
              cell("audit.col.state", t(`state.${stateKey}` as Key)),
              cell("audit.col.root", root),
            );
          }),
        ),
      ),
    );
  }

  const problems = p.campaigns.flatMap((row) =>
    row.root.status === "done" && row.root.check.problems.length > 0
      ? [h("div", { class: "erro" }, h("p", {}, t("audit.problems", { id: row.id })), h("ul", {}, ...row.root.check.problems.map((x) => h("li", {}, x))))]
      : [],
  );

  const roots = p.campaigns.filter((row) => row.root.status === "done");
  return [
    h("h2", { id: "conferir-title" }, t("audit.title")),
    h("p", { class: "abertura" }, t("audit.lead")),
    h(
      "p",
      {},
      h("button", { id: "panel-refresh", type: "button", class: "botao secundario", disabled: p.status === "loading", onclick: () => void loadPanel() }, t("audit.refresh")),
    ),
    body,
    ...problems,
    roots.length > 0
      ? h(
          "details",
          { class: "raizes" },
          h("summary", {}, t("audit.roots")),
          h(
            "dl",
            {},
            ...roots.flatMap((row) => {
              const c = (row.root as { check: RootCheck }).check;
              return [
                h("dt", {}, t("audit.col.campaign"), ` ${row.id}`),
                h("dd", {}, h("span", { class: "par-nome" }, `${t("audit.roots.onChain")} `), mono(hex64(c.onChain))),
                h("dd", {}, h("span", { class: "par-nome" }, `${t("audit.roots.computed")} `), mono(hex64(c.computed))),
              ];
            }),
          ),
        )
      : null,
    h(
      "div",
      { class: "conferir-colunas" },
      h(
        "div",
        {},
        h("h3", {}, t("audit.contracts")),
        h(
          "dl",
          { class: "contratos" },
          ...(["aid", "verifier", "token"] as const).flatMap((name) => [
            h("dt", {}, t(`audit.contract.${name}` as Key)),
            h("dd", {}, ext(contractLink(CONTRACTS[name]), short(CONTRACTS[name], 8, 6))),
          ]),
        ),
        h("h3", {}, t("audit.txs")),
        h(
          "ul",
          { class: "transacoes" },
          ...Object.entries(CAMPAIGN_TXS).map(([id, txs]) =>
            h(
              "li",
              {},
              h("span", { class: "par-nome" }, `${t("audit.col.campaign")} ${id}: `),
              ...txs.flatMap((x, i) => [i > 0 ? ", " : "", ext(txLink(x.hash), `${t(`tx.${x.label}` as Key)} `, mono(x.hash.slice(0, 8), x.hash))]),
            ),
          ),
        ),
      ),
      h(
        "div",
        {},
        h("h3", {}, t("audit.files")),
        h("p", { class: "nota" }, t("audit.files.text"), " ", ext(repoFile("docs/THREAT_MODEL.md"), t("footer.threat")), "."),
        h(
          "ul",
          { class: "arquivos" },
          ...(Object.keys(__ZK_FILES__) as ZkName[]).map((name) => {
            const f = __ZK_FILES__[name];
            return h(
              "li",
              {},
              mono(name),
              h("span", { class: "nota" }, ` ${megabytes(f.bytes, l)} MB, ${f.source}`),
              h("br", {}),
              h("span", { class: "par-nome" }, "sha256 "),
              short(f.sha256, 12, 8),
              fileStatus[name] ? h("span", { class: "certo" }, ` ${t("audit.files.checked")}`) : null,
            );
          }),
        ),
      ),
    ),
  ];
}

async function loadPanel(): Promise<void> {
  state.panel.status = "loading";
  paint("audit");
  try {
    const [campaigns, now] = await Promise.all([listCampaigns(), ledgerTime()]);
    campaigns.sort((a, b) => (a.id === DEMO_CAMPAIGN ? -1 : b.id === DEMO_CAMPAIGN ? 1 : a.id - b.id));
    state.panel = { status: "ready", error: "", now, campaigns: campaigns.map((c) => ({ ...c, root: { status: "pending" } })) };
    paint("heroText", "audit");
  } catch (e) {
    state.panel.status = "error";
    state.panel.error = errorText(e);
    paint("audit");
    return;
  }
  // A raiz de cada campanha, uma de cada vez, no navegador.
  for (const row of state.panel.campaigns) {
    try {
      row.root = { status: "done", check: await checkRoot(await poseidon(), row.id, row.stats) };
    } catch (e) {
      row.root = { status: "error", message: errorText(e) };
    }
    paint("audit");
  }
}

// ---------------------------------------------------------------- rodapé

function footer(): Child {
  return h(
    "div",
    { class: "largura rodape-grade" },
    h("p", { class: "marca" }, flowerIcon(), h("span", {}, "Mandacaru")),
    h(
      "div",
      {},
      h("p", {}, t("footer.made")),
      h("p", {}, t("footer.pr"), " ", ext(CAATINGA_PR_URL, t("footer.prLink")), "."),
      h("p", { class: "nota" }, t("footer.note")),
    ),
    h(
      "ul",
      { class: "rodape-links" },
      h("li", {}, ext(REPO_URL, t("footer.repo"))),
      h("li", {}, ext(VIDEO_URL, t("footer.video"))),
      h("li", {}, ext(repoFile("docs/THREAT_MODEL.md"), t("footer.threat"))),
      h("li", {}, ext(repoFile("docs/DEMO_TXS.md"), t("footer.txs"))),
    ),
  );
}

// ---------------------------------------------------------------- início

function switchLang(l: Lang): void {
  setLang(l);
  document.documentElement.lang = l === "pt" ? "pt-BR" : "en";
  document.title = t("meta.title");
  try {
    localStorage.setItem("mandacaru-lang", l);
  } catch {
    // sem localStorage (modo privado): o idioma vale só nesta visita
  }
  paint(...ALL);
}

async function loadCredentials(): Promise<void> {
  try {
    const [credsRes, spentRes] = await Promise.all([fetch(`${BASE}demo/${DEMO_CREDENTIALS_FILE}`), fetch(`${BASE}demo/${SPENT_PACKAGE_FILE}`)]);
    if (!credsRes.ok) throw new Error(`${DEMO_CREDENTIALS_FILE}: HTTP ${credsRes.status}`);
    state.credentials = {
      status: "ready",
      error: "",
      list: parseDemoCredentials(await credsRes.json(), { aid: CONTRACTS.aid, campaignId: DEMO_CAMPAIGN }),
    };
    if (spentRes.ok) {
      const spent = (await spentRes.json()) as { package: ClaimPackage; hash: string };
      state.attacks.demoSpent = { pkg: spent.package, hash: spent.hash };
    }
  } catch (e) {
    state.credentials = { status: "error", error: errorText(e), list: [] };
  }
  paint("claimHead", "attacks");
  if (state.credentials.status === "ready") await randomCredential();
}

function initialLang(): Lang {
  const fromUrl = new URLSearchParams(location.search).get("lang");
  if (fromUrl === "en" || fromUrl === "pt") return fromUrl;
  try {
    const saved = localStorage.getItem("mandacaru-lang");
    if (saved === "en" || saved === "pt") return saved;
  } catch {
    // sem localStorage
  }
  return "pt";
}

switchLang(initialLang());
void loadField();
void loadPanel();
void loadCredentials();

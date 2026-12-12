import "@fontsource/gloock/latin-400.css";
import "@fontsource/atkinson-hyperlegible-next/latin-400.css";
import "@fontsource/atkinson-hyperlegible-next/latin-700.css";
import "@fontsource/atkinson-hyperlegible-mono/latin-400.css";
import "./styles.css";
import { hash, type Keypair } from "@stellar/stellar-sdk";
import type { CampaignStatsV3 } from "../../scripts/lib/aid-types.ts";
import { CAMPAIGNS, municipioName } from "../../scripts/lib/demo-v3.ts";
import type { ClaimPackage } from "../../scripts/lib/shared/claim.ts";
import { CodedError } from "../../scripts/lib/shared/coded-error.ts";
import { toHex } from "../../scripts/lib/shared/encoding.ts";
import type { Poseidon } from "../../scripts/lib/shared/poseidon.ts";
import type { Criteria } from "../../scripts/lib/shared/registry.ts";
import { ContractCallError, ledgerTime, txLink } from "../../scripts/lib/shared/stellar.ts";
import {
  CAATINGA_PR_URL,
  CAMPAIGN_TXS,
  CONTRACTS,
  contractLink,
  CROSS_CAMPAIGN_FAILED_TX,
  DEMO_CAMPAIGN,
  DEMO_FAMILIES,
  DEMO_FIT,
  DEMO_CREDENTIALS_FILE,
  FAILED_TXS,
  OTHER_CAMPAIGN,
  REGISTRY_TXS,
  repoFile,
  REPO_URL,
  SECOND_RPC,
  SPENT_PACKAGE_FILE,
  VIDEO_URL,
} from "./config.ts";
import { ext, h, mono, type Child } from "./dom.ts";
import { buildField, flowerSprite, type FieldView } from "./field.ts";
import { hex64, integer, listOf, megabytes, middle, money, reais, seconds, utcDay, utcShortDay } from "./format.ts";
import { hasKey, lang, setLang, t, type Key, type Lang } from "./i18n.ts";
import { classifyError } from "./lib/errors.ts";
import { crossCampaign, replay, swapRecipient, tamperedProof, type AttackOutcome } from "./lib/attacks.ts";
import { campaignStats, isSpent, leavesOf, listCampaigns, registryStats, type Simulation } from "./lib/chain.ts";
import {
  climb,
  criteriaOf,
  mismatchOf,
  nullifierOf,
  proveFor,
  runClaim,
  tryIneligible,
  type CircuitFiles,
  type ClaimPlan,
  type ClaimResult,
  type IneligibleAttempt,
  type Mismatch,
  type ProvedPackage,
  type StepEvent,
  type StepId,
} from "./lib/claim.ts";
import { parseDemoCredentials, type Credential } from "./lib/credentials.ts";
import {
  attackRoute,
  controlIsStale,
  parseSpentPackage,
  pickFreeCredential,
  pickReserveCredential,
  reserveFromUrl,
  reserveReason,
  whyKind,
  type Pick,
  type ReservePick,
  type ReserveReason,
} from "./lib/decisions.ts";
import { columnsFor } from "./lib/flowers.ts";
import { campaignStateKey, checkCampaign, checkRegistry, rootCache, type RegistryCheck, type RootCheck } from "./lib/panel.ts";
import {
  changedSignals,
  crossAtVerifier,
  forgedAtVerifier,
  runReserve,
  swapAtVerifier,
  type ReserveResult,
  type VerifierOutcome,
} from "./lib/reserve.ts";
import { poseidonFromWasm } from "./lib/zk.ts";

// ---------------------------------------------------------------- arquivos do circuito

const BASE = import.meta.env.BASE_URL;
type ZkName = keyof typeof __ZK_FILES__;
const fileStatus: Partial<Record<ZkName, "ok">> = {};

/**
 * Baixa um arquivo do circuito e confere o sha256 com o que o build gravou neste mesmo
 * bundle (web/vite.config.ts). Isso pega download corrompido ou deploy com arquivos de
 * outra versão, mas não um servidor comprometido, que trocaria arquivos e hashes juntos:
 * a âncora é o build reproduzível, com os hashes também no README.
 */
async function fetchChecked(name: ZkName): Promise<Uint8Array> {
  const res = await fetch(`${BASE}${name}`);
  if (!res.ok) throw new CodedError("download", `${name}: HTTP ${res.status}`, { file: name, status: res.status });
  const bytes = new Uint8Array(await res.arrayBuffer());
  const digest = toHex(Uint8Array.from(hash(bytes as Parameters<typeof hash>[0])));
  if (digest !== __ZK_FILES__[name].sha256) {
    throw new CodedError("sha256", `${name}: sha256 diferente do gravado no build do site`, { file: name });
  }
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
type CampaignRow = { id: number; stats: CampaignStatsV3; root: RootState };
type RegistryState = { status: "pending" } | { status: "done"; check: RegistryCheck } | { status: "error"; message: string };
type StepState = { status: "waiting" | "running" | "done" | "error"; detail?: Record<string, string | number> };
type AttackId = "replay" | "swap" | "forged" | "cross";
type AttackState = {
  running: boolean;
  /** A fraude simulada no claim do aid (com a prova de uma credencial livre). */
  outcome?: AttackOutcome;
  /** A fraude simulada direto no verifier (modo de reserva, ou sem outra credencial livre). */
  verifier?: VerifierOutcome;
  /** Fora do modo de reserva, por que a fraude foi ao verifier: a única credencial livre é a escolhida para o saque. */
  fallback?: "onlySelected";
  error?: string;
  /** Quando a resposta chegou (para o carimbo bater uma vez só). */
  at?: number;
};
/** A família de fora da regra: a credencial escolhida e onde o circuito parou. */
type OutsideState = { running: boolean; cred?: Credential; attempt?: IneligibleAttempt; error?: string; at?: number };
/** A prova válida, não enviada, de que partem as fraudes; `spent`: a credencial dela já sacou (no aid, não serve mais). */
type ValidProof = ProvedPackage & { number: number; spent: boolean };
type ClaimMode = "send" | "reserve";

/** O saque de verdade: carteira nova, árvore, circuito, prova, relayer, envio e saldo. */
const SEND_STEPS: StepId[] = ["wallet", "tree", "circuit", "prove", "relayer", "submit", "balance"];
/** O modo de reserva: os mesmos quatro primeiros passos e as duas simulações (verifier e aid). */
const RESERVE_STEPS: StepId[] = ["wallet", "tree", "circuit", "prove", "verify", "aidSim"];
const stepsOf = (mode: ClaimMode) => (mode === "reserve" ? RESERVE_STEPS : SEND_STEPS);
const LEVELS = 16;
const freshSteps = () => Object.fromEntries([...SEND_STEPS, ...RESERVE_STEPS].map((s) => [s, { status: "waiting" }])) as Record<StepId, StepState>;
const freshClaim = (mode: ClaimMode = "send") => ({
  /** Fixado quando o saque começa (`started`); antes disso, vale o modo da página (claimMode). */
  mode,
  started: false,
  running: false,
  steps: freshSteps(),
  wallet: "",
  /** A carteira nova (com a chave secreta), só nesta aba; a página mostra a chave se o visitante pedir. */
  walletKey: undefined as Keypair | undefined,
  showKey: false,
  plan: undefined as ClaimPlan | undefined,
  /** Os 17 nós do caminho, da folha (0) até a raiz (16). */
  path: undefined as bigint[] | undefined,
  /** Quantos nós do caminho já acenderam, de baixo para cima. */
  lit: 0,
  pkg: undefined as ClaimPackage | undefined,
  relayer: "",
  result: undefined as ClaimResult | undefined,
  /** O fim do modo de reserva: o que o verifier e o aid responderam, em simulação. */
  reserveResult: undefined as ReserveResult | undefined,
  /** A flor da credencial já voltou para o meio das outras. */
  dissolved: false,
  error: "",
});

/** `?reserva=1` no endereço: a página abre no modo de reserva (para jurados e para teste). */
const RESERVE_FROM_URL = reserveFromUrl(location.search);

const state = {
  panel: {
    status: "loading" as "loading" | "ready" | "error",
    error: "",
    now: 0n,
    registry: { status: "pending" } as RegistryState,
    campaigns: [] as CampaignRow[],
  },
  /** A campanha do site, lida assim que a página abre: as regras dela decidem quem se encaixa. */
  demo: { stats: undefined as CampaignStatsV3 | undefined },
  field: { status: "loading" as "loading" | "ready" | "error", error: "", leaves: [] as bigint[], inspected: undefined as number | undefined },
  credentials: { status: "loading" as "loading" | "ready" | "error", error: "", list: [] as Credential[] },
  /** A credencial escolhida (número de 1 a 100) e se ela já sacou. */
  selected: { number: 0, spent: undefined as boolean | undefined, checking: false, onlyFree: false },
  /** Nenhuma credencial pública que se encaixa está livre: não há mais saque de demonstração (o modo de reserva liga sozinho). */
  exhausted: false,
  /** O visitante pediu o modo de reserva, pela caixa ou pelo endereço (`fromUrl`). */
  reserve: { chosen: RESERVE_FROM_URL, fromUrl: RESERVE_FROM_URL },
  claim: freshClaim(),
  attacks: {
    demoSpent: undefined as { pkg: ClaimPackage; hash?: string } | undefined,
    /** O último saque feito pelo visitante nesta aba. */
    mySpent: undefined as { pkg: ClaimPackage; hash: string } | undefined,
    valid: undefined as ValidProof | undefined,
    validRunning: false,
    /** Fora do modo de reserva, a última busca por outra credencial livre não achou nenhuma: as fraudes foram ao verifier. */
    noFree: false as false | "exhausted" | "onlySelected",
    results: {
      replay: { running: false },
      swap: { running: false },
      forged: { running: false },
      cross: { running: false },
    } as Record<AttackId, AttackState>,
    outside: { running: false } as OutsideState,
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

/**
 * O texto de um erro no idioma da página: o erro do contrato pelo número, o erro com
 * código (CodedError) pela chave `error.<code>` e uma falha de rede (friendbot ou RPC)
 * pelo que lib/errors.ts reconhece. Só o que não tem código aparece cru.
 */
function errorText(e: unknown): string {
  if (e instanceof ContractCallError) {
    const key = `error.${e.code}`;
    const plain = hasKey(key) ? t(key as Key) : "";
    return `${plain} (${e.errorName}, #${e.code})`.trim();
  }
  const coded = classifyError(e);
  if (coded) {
    const key = `error.${coded.code}`;
    if (hasKey(key)) return t(key, coded.params);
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

function demoStats(): CampaignStatsV3 | undefined {
  return state.demo.stats;
}

/** As regras da campanha do site, na ordem que o contrato gravou (ou `undefined` antes da leitura). */
function demoCriteria(): Criteria | undefined {
  const s = demoStats();
  return s ? criteriaOf(s) : undefined;
}

let demoPromise: Promise<CampaignStatsV3> | undefined;
/** Lê o stats da campanha do site (uma vez; de novo só se falhar). */
function loadDemoStats(): Promise<CampaignStatsV3> {
  demoPromise ??= campaignStats(DEMO_CAMPAIGN)
    .then((s) => {
      if (!s) throw new CodedError("campaignMissing", `campanha ${DEMO_CAMPAIGN}: CampaignNotFound`, { campaign: DEMO_CAMPAIGN });
      state.demo.stats = s;
      paint("heroText", "claimHead", "browser");
      return s;
    })
    .catch((e) => {
      demoPromise = undefined;
      throw e;
    });
  return demoPromise;
}

const campaignName = (id: number) => CAMPAIGNS.find((c) => c.id === id)?.nome ?? "";
const placesOf = (c: Criteria, l: Lang) => listOf(c.municipios.map(municipioName), l);
const rulesOf = (c: Criteria, l: Lang) => t("audit.rules", { municipios: c.municipios.map(municipioName).join(", "), max: reais(c.rendaMax, l) });

function heroText(): Child {
  const l = lang();
  const s = demoStats();
  const c = demoCriteria();
  const value = (text: string | undefined) => h("dd", {}, text ?? h("span", { class: "espera" }, "…"));
  return [
    // O título não muda quando os números chegam da rede.
    h("h1", { id: "hero-title" }, t("hero.title")),
    h(
      "section",
      { class: "regras", "aria-labelledby": "regras-title" },
      h("h2", { id: "regras-title", class: "regras-titulo" }, t("hero.rules.title", { campaign: DEMO_CAMPAIGN })),
      h(
        "dl",
        {},
        h("dt", {}, t("hero.rules.where")),
        value(c && placesOf(c, l)),
        h("dt", {}, t("hero.rules.income")),
        value(c && t("hero.rules.incomeValue", { max: reais(c.rendaMax, l) })),
        h("dt", {}, t("hero.rules.amount")),
        value(s && t("hero.rules.amountValue", { amount: money(BigInt(s.amount), l) })),
        h("dt", {}, t("hero.rules.deadline")),
        value(s && t("hero.rules.deadlineValue", { deadline: utcDay(BigInt(s.claim_until), l) })),
      ),
    ),
    h("p", { class: "heroi-corpo" }, t("hero.text")),
    h(
      "p",
      { class: "heroi-numeros" },
      s
        ? t("hero.stats", { claimed: integer(s.claimed, l), max: integer(s.max_claims, l), balance: money(BigInt(s.balance), l) })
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
  heroFieldHost.setAttribute("aria-label", t("field.label", { total: f.leaves.length ? integer(f.leaves.length, lang()) : "…" }));
  heroFieldHost.setAttribute("aria-describedby", "campo-legenda campo-privacidade");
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
      i === undefined ? "" : [h("span", {}, t("field.readout", { n: i + 1 })), " ", short(hex64(f.leaves[i]), 16, 10)],
    ),
    h("p", { id: "campo-legenda", class: "campo-legenda" }, t("field.caption")),
    h("p", { id: "campo-privacidade", class: "campo-legenda" }, t("field.privacy", { demo: DEMO_FAMILIES })),
  ];
}

function inspect(i: number | undefined): void {
  if (state.field.inspected === i) return;
  state.field.inspected = i;
  heroField?.inspect(i);
  paint("fieldNote");
}

function fieldKeys(e: KeyboardEvent): void {
  const n = state.field.leaves.length;
  if (!n) return;
  const i = state.field.inspected;
  const row = columnsFor(n);
  const moves: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: row, ArrowUp: -row };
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
    const leaves = await leavesOf();
    state.field = { status: "ready", error: "", leaves, inspected: undefined };
    heroField = buildField(leaves, inspect);
    miniField = buildField(leaves);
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
  const cred = credentialOf(state.selected.number);
  const index = cred && !state.claim.dissolved ? state.field.leaves.indexOf(cred.leaf) : -1;
  miniField?.setMine(index >= 0 ? index : undefined);
}

// ---------------------------------------------------------------- saque

function credentialOf(n: number): Credential | undefined {
  return state.credentials.list[n - 1];
}

/** Por que a credencial não se encaixa nas regras da campanha do site (`undefined`: se encaixa ou ainda não se sabe). */
function mismatch(cred: Credential | undefined): Mismatch | undefined {
  const c = demoCriteria();
  return cred && c ? mismatchOf(cred, c) : undefined;
}

let typingTimer: ReturnType<typeof setTimeout> | undefined;

/** Por que o modo de reserva está ligado (lib/decisions.ts), ou `undefined` se está desligado. */
function reserve(): ReserveReason | undefined {
  return reserveReason({ exhausted: state.exhausted, chosen: state.reserve.chosen, fromUrl: state.reserve.fromUrl });
}
const reserveOn = () => reserve() !== undefined;

/** O modo do saque: o fixado quando ele começou; antes disso, o da página. */
function claimMode(): ClaimMode {
  return state.claim.started ? state.claim.mode : reserveOn() ? "reserve" : "send";
}

function selectCredential(n: number, spent?: boolean): void {
  state.selected = { number: n, spent, checking: spent === undefined, onlyFree: false };
  if (!state.claim.running) {
    state.claim = freshClaim();
    clearTimeout(lightTimer);
  }
  markMine();
}

/** As credenciais que já sacaram: o nullifier gasto não volta a ficar livre, então não é preciso perguntar de novo. */
const knownSpent = new Set<number>();

/** Pergunta ao contrato (is_spent) se a credencial nº `n` ainda não sacou nesta campanha. */
async function isFreeNumber(n: number): Promise<boolean> {
  if (knownSpent.has(n)) return false;
  const nullifier = await nullifierOf(await poseidon(), CONTRACTS.aid, DEMO_CAMPAIGN, credentialOf(n)!.nullifierKey);
  const free = !(await isSpent(DEMO_CAMPAIGN, nullifier));
  if (!free) knownSpent.add(n);
  return free;
}

/** Confere a credencial escolhida: primeiro as regras (no navegador), depois, se ela se encaixa, se já sacou. */
async function checkSelected(): Promise<void> {
  const cred = credentialOf(state.selected.number);
  if (!cred) return;
  state.selected.checking = true;
  state.selected.spent = undefined;
  paint("claimHead");
  try {
    const criteria = criteriaOf(await loadDemoStats());
    if (mismatchOf(cred, criteria) === undefined) {
      const spent = !(await isFreeNumber(cred.number));
      if (state.selected.number === cred.number) state.selected.spent = spent;
    }
  } catch (e) {
    state.claim.error = errorText(e);
  } finally {
    state.selected.checking = false;
    paint("claimHead", "browser", "network");
  }
}

/** Os números das credenciais que se encaixam nas regras da campanha do site. */
async function fitting(): Promise<number[]> {
  const criteria = criteriaOf(await loadDemoStats());
  return state.credentials.list.filter((c) => mismatchOf(c, criteria) === undefined).map((c) => c.number);
}

/**
 * Sorteia uma credencial que se encaixa nas regras e ainda não sacou, diferente da
 * `selected`; se não houver outra, confere a própria `selected` antes de dar as
 * credenciais por esgotadas (lib/decisions.ts).
 */
async function pickFree(selected = 0): Promise<Pick> {
  return pickFreeCredential({ candidates: await fitting(), selected, isFree: isFreeNumber });
}

/** A credencial do modo de reserva: de preferência uma que se encaixa e já sacou (lib/decisions.ts). */
async function pickReserve(selected = 0): Promise<ReservePick> {
  return pickReserveCredential({ candidates: await fitting(), selected, isFree: isFreeNumber });
}

/** O aviso de que as credenciais públicas que se encaixam já sacaram todas. */
const exhaustedText = () => t("claim.credential.none", { fit: DEMO_FIT, campaign: DEMO_CAMPAIGN });

/**
 * O sorteio do botão (e de quando a página abre): fora do modo de reserva, uma credencial
 * livre; se não houver nenhuma, o modo de reserva liga sozinho. No modo de reserva, uma
 * que já sacou.
 */
async function randomCredential(): Promise<void> {
  state.selected.checking = true;
  state.selected.spent = undefined;
  announce(t(reserveOn() ? "claim.credential.pickingSpent" : "claim.credential.picking"));
  paint("claimHead");
  try {
    if (reserveOn()) await selectForReserve(false);
    else {
      const pick = await pickFree(state.selected.number);
      if (pick.kind === "other") {
        selectCredential(pick.number, false);
        announce(t("claim.credential.free", { family: pick.number }));
      } else if (pick.kind === "onlySelected") {
        // A selecionada é a única livre: continua escolhida e sacável.
        selectCredential(pick.number, false);
        state.selected.onlyFree = true;
        announce(t("claim.credential.onlyOne", { family: pick.number }));
      } else {
        // Sem credencial livre: o modo de reserva liga sozinho e escolhe uma que já sacou.
        state.exhausted = true;
        await selectForReserve(true);
      }
    }
  } catch (e) {
    state.selected.checking = false;
    state.claim.error = errorText(e);
  }
  paint("claimHead", "rail", "browserHead", "browser", "network", "attacks");
}

/** Escolhe a credencial do modo de reserva e avisa o leitor de tela (`auto`: o modo acabou de ligar sozinho). */
async function selectForReserve(auto: boolean): Promise<void> {
  const pick = await pickReserve(state.selected.number);
  if (pick.kind === "none") {
    state.selected.checking = false;
    announce(exhaustedText());
    return;
  }
  selectCredential(pick.number, pick.kind === "spent");
  const family = pick.number;
  if (auto) announce(`${exhaustedText()} ${t("claim.credential.autoReserve", { family })}`);
  else announce(t(pick.kind === "spent" ? "claim.credential.reserveSpent" : "claim.credential.reserveFree", { family }));
}

/** A caixa "demonstrar sem gastar credencial": liga ou desliga o modo de reserva e troca a credencial, se preciso. */
function toggleReserve(on: boolean): void {
  if (state.claim.running || state.exhausted) return;
  state.reserve = { chosen: on, fromUrl: false };
  state.claim = freshClaim();
  clearTimeout(lightTimer);
  markMine();
  announce(t(on ? "reserve.announce.on" : "reserve.announce.off"));
  paint("claimHead", "rail", "browserHead", "browser", "network", "attacks");
  // No modo de reserva, a credencial certa é uma que já sacou; fora dele, uma livre.
  const sel = state.selected;
  if (!sel.checking && (on ? sel.spent !== true : sel.spent !== false)) void randomCredential();
}

/** A caixa do modo de reserva e, com ele ligado, o que ele faz, o que prova e o que não prova. */
function reservePanel(): Child {
  const why = reserve();
  const locked = why === "exhausted";
  return h(
    "div",
    { class: "reserva" },
    h(
      "p",
      { class: "reserva-caixa" },
      h("input", {
        id: "reserve-toggle",
        type: "checkbox",
        checked: !!why,
        disabled: locked || state.claim.running,
        "aria-describedby": why ? "reserva-resumo reserva-porque" : "reserva-resumo",
        onchange: (e: Event) => toggleReserve((e.target as HTMLInputElement).checked),
      }),
      h("label", { for: "reserve-toggle" }, t("reserve.toggle")),
    ),
    h("p", { id: "reserva-resumo", class: "nota" }, t("reserve.toggle.hint")),
    why
      ? h(
          "div",
          { class: "reserva-aviso" },
          h(
            "p",
            { id: "reserva-porque" },
            h("strong", {}, `${t("reserve.title")}. `),
            locked ? h("span", { id: "cred-exhausted" }, `${exhaustedText()} ${t("reserve.reason.exhausted")}`) : t(`reserve.reason.${why}` as Key),
          ),
          h("p", {}, t("reserve.what")),
          h("p", {}, t("reserve.proves", { campaign: DEMO_CAMPAIGN })),
          h("p", {}, t("reserve.notProves")),
        )
      : null,
  );
}

function claimHead(): Child {
  const total = state.credentials.list.length || DEMO_FAMILIES;
  const c = state.claim;
  const sel = state.selected;
  const cred = credentialOf(sel.number);
  const miss = mismatch(cred);
  const mode = claimMode();
  // No modo de reserva, basta saber se a credencial já sacou (o aid responde em simulação); no saque, ela tem de estar livre.
  const checked = mode === "reserve" ? sel.spent !== undefined : sel.spent === false;
  const canStart = !!cred && !!demoCriteria() && !miss && checked && !sel.checking && !c.running;
  const again = !!(c.result || c.reserveResult) && !c.running;
  const reserving = reserveOn();

  let status: Child = "";
  if (state.credentials.status === "loading") status = t("claim.credential.loading");
  else if (state.credentials.status === "error") status = state.credentials.error;
  else if (sel.checking)
    status = cred
      ? t("claim.credential.checking", { family: cred.number })
      : t(reserving ? "claim.credential.pickingSpent" : "claim.credential.picking");
  else if (cred && miss)
    status = h(
      "span",
      { class: "aviso" },
      t("claim.credential.outside", { family: cred.number, reason: t(`reason.${miss}` as Key) }),
      " ",
      h("a", { href: "#atk-outside-title" }, t("claim.credential.outsideLink")),
    );
  else if (cred && sel.spent !== undefined && mode === "reserve")
    status = h(
      "span",
      { id: "cred-reserve", class: "certo" },
      t(sel.spent ? "claim.credential.reserveSpent" : "claim.credential.reserveFree", { family: cred.number }),
    );
  else if (cred && sel.spent === false && sel.onlyFree)
    status = h("span", { id: "cred-only-free", class: "certo" }, t("claim.credential.onlyOne", { family: cred.number }));
  else if (cred && sel.spent !== undefined)
    status = h("span", { class: sel.spent ? "aviso" : "certo" }, t(sel.spent ? "claim.credential.spent" : "claim.credential.free", { family: cred.number }));

  let button: string;
  if (mode === "reserve") button = c.running ? t("claim.reserve.running") : again ? t("claim.reserve.again") : t("claim.reserve.start");
  else button = c.running ? t("claim.running") : again ? t("claim.again") : t("claim.start");

  return [
    h("h2", { id: "sacar-title" }, t("claim.title")),
    h("p", { class: "abertura" }, t("claim.lead", { total, campaign: DEMO_CAMPAIGN, fit: DEMO_FIT, out: DEMO_FAMILIES - DEMO_FIT })),
    reservePanel(),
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
          value: sel.number || "",
          disabled: c.running || state.credentials.status !== "ready",
          // Confere enquanto a pessoa digita (com uma pausa curta), para o botão de sacar já
          // estar certo quando ela clicar nele.
          oninput: (e: Event) => {
            const n = Number((e.target as HTMLInputElement).value);
            clearTimeout(typingTimer);
            if (Number.isInteger(n) && n >= 1 && n <= total && n !== state.selected.number) {
              typingTimer = setTimeout(() => {
                selectCredential(n);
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
        t(reserving ? "claim.credential.randomSpent" : "claim.credential.random"),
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
        button,
      ),
    ),
    h("p", { class: "escolha-estado", role: "status" }, status),
    h("p", { class: "nota" }, t("claim.credential.note")),
  ];
}

function rail(): Child {
  const l = lang();
  const mode = claimMode();
  return h(
    "ol",
    { class: "trilha", "aria-label": t(mode === "reserve" ? "claim.steps.reserve" : "claim.steps") },
    ...stepsOf(mode).map((id) => {
      const s = state.claim.steps[id];
      const d = s.detail ?? {};
      let detail = "";
      if (s.status === "done") {
        if (id === "tree") {
          detail = t("step.detail.tree", { position: d.position, enrolled: d.enrolled });
          if (d.second === "ok") detail += `; ${t("step.detail.tree.second", { name: SECOND_RPC.name })}`;
          else if (d.second === "unreachable") detail += `; ${t("step.detail.tree.secondDown", { name: SECOND_RPC.name })}`;
        }
        else if (id === "circuit") detail = t("step.detail.circuit", { mb: megabytes(Number(d.bytes), l) });
        else if (id === "prove") detail = t("step.detail.prove", { seconds: seconds(Number(d.ms), l) });
        else if (id === "relayer") detail = t("step.detail.relayer");
        else if (id === "submit") detail = t("step.detail.submit");
        else if (id === "balance") detail = t("step.detail.balance", { amount: money(BigInt(d.balance), l) });
        else if (id === "verify") detail = t(d.verified === "true" ? "step.detail.verify.true" : "step.detail.verify.false");
        else if (id === "aidSim")
          detail = d.accepted ? t("step.detail.aidSim.accepted") : t("step.detail.aidSim.refused", { name: d.name, code: d.code });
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
  const cred = credentialOf(state.selected.number);
  let caption: string;
  if (state.claim.dissolved) caption = t("browser.flower.back");
  else if (cred && state.field.status === "ready") caption = t("browser.flower.mine", { family: cred.number });
  else caption = t("browser.flower.none");
  return [h("h3", { id: "navegador-title" }, t("browser.title")), h("p", { class: "flor-legenda", "aria-live": "polite" }, caption)];
}

function browser(): Child {
  const l = lang();
  const cred = credentialOf(state.selected.number);
  const c = state.claim;
  const secrets = h(
    "dl",
    { class: "pares" },
    h("dt", {}, t("browser.secrets")),
    h("dd", {}, cred ? [h("span", { class: "par-nome" }, "nullifierKey "), short(hex64(cred.nullifierKey), 10, 6)] : "…"),
    h("dd", {}, cred ? [h("span", { class: "par-nome" }, "secret "), short(hex64(cred.secret), 10, 6)] : ""),
    h("dt", {}, t("browser.data")),
    h("dd", {}, cred ? [h("span", { class: "par-nome" }, `${t("browser.municipio")} `), municipioName(cred.municipio)] : "…"),
    h("dd", {}, cred ? [h("span", { class: "par-nome" }, `${t("browser.renda")} `), reais(cred.renda, l)] : ""),
    h("dt", {}, t("browser.wallet")),
    h("dd", {}, c.wallet ? short(c.wallet, 8, 6) : h("span", { class: "espera" }, t("browser.wallet.waiting"))),
    c.wallet ? h("dd", { class: "par-nota" }, t(claimMode() === "reserve" ? "browser.wallet.reserveNote" : "browser.wallet.note")) : null,
    // A chave da carteira de teste, só se o visitante pedir: no modo de reserva nada é enviado a ela, então não há o que mostrar.
    c.walletKey && claimMode() === "send" ? h("dd", { class: "chave" }, walletKey(c.walletKey, c.showKey)) : null,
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
    cred ? rulesCheck(cred, l) : null,
    h("h4", {}, t("browser.climb.title")),
    h("p", { class: "nota" }, t("browser.climb.text")),
    h("ol", { class: "subida" }, ...rows),
    rootOk ? h("p", { class: "certo subida-ok" }, t("browser.climb.ok")) : null,
  ];
}

/**
 * O botão que mostra (e esconde) a chave secreta da carteira nova. Sem ele, a carteira de
 * teste fica sem saída: a chave vive só na memória desta aba. Mostrar é uma escolha do
 * visitante, com o aviso de que é só testnet e de que quem tiver a chave controla a carteira.
 */
function walletKey(wallet: Keypair, shown: boolean): Child {
  return [
    h(
      "button",
      {
        id: "wallet-key-toggle",
        type: "button",
        class: "botao discreto",
        "aria-expanded": shown ? "true" : "false",
        "aria-controls": "wallet-key",
        onclick: () => {
          state.claim.showKey = !state.claim.showKey;
          paint("browser");
        },
      },
      t(shown ? "browser.wallet.hide" : "browser.wallet.show"),
    ),
    h(
      "div",
      { id: "wallet-key", class: "chave-corpo", hidden: !shown },
      shown
        ? [
            h("p", { class: "aviso" }, t("browser.wallet.warning")),
            h("p", {}, h("span", { class: "par-nome" }, `${t("browser.wallet.secret")} `), h("code", { class: "mono chave-valor" }, wallet.secret())),
          ]
        : null,
    ),
  ];
}

/** A conferência que o navegador faz com as regras lidas do contrato: município na lista, renda no limite. */
function rulesCheck(cred: Credential, l: Lang): Child {
  const c = demoCriteria();
  const item = (ok: boolean, text: string) =>
    h("li", { class: ok ? "certo" : "erro" }, h("span", { class: "sinal", "aria-hidden": "true" }, ok ? "✓" : "✗"), h("span", {}, text));
  let body: Child;
  if (!c) body = h("p", { class: "nota" }, t("browser.check.waiting"));
  else {
    const inList = c.municipios.includes(cred.municipio);
    const max = reais(c.rendaMax, l);
    const income =
      cred.renda < c.rendaMax
        ? t("browser.check.renda.ok", { max })
        : cred.renda === c.rendaMax
          ? t("browser.check.renda.equal", { max })
          : t("browser.check.renda.bad", { max });
    body = h(
      "ul",
      { class: "conferencia-lista" },
      item(inList, t(inList ? "browser.check.municipio.ok" : "browser.check.municipio.bad")),
      item(cred.renda <= c.rendaMax, income),
    );
  }
  return h("div", { class: "conferencia" }, h("h4", {}, t("browser.check.title")), body, h("p", { class: "nota" }, t("browser.check.note")));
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
  const reserving = claimMode() === "reserve";
  // No modo de reserva, no lugar do relayer, da transação e do saldo: as duas respostas simuladas.
  const verify = c.steps.verify.status === "done" ? mono(String(c.steps.verify.detail?.verified)) : "";
  const aidSim = c.steps.aidSim.detail;
  const aid =
    c.steps.aidSim.status === "done" && aidSim
      ? aidSim.accepted
        ? t("network.aid.accepted")
        : t("network.aid.refused", { name: aidSim.name, code: aidSim.code })
      : "";
  const rr = c.reserveResult;
  return [
    h("h3", { id: "rede-title" }, t("network.title")),
    h("p", { class: "nota" }, t("network.text")),
    reserving ? h("p", { class: "nota reserva-nota" }, t("network.reserve")) : null,
    h(
      "dl",
      { class: "visto" },
      row("network.campaign", credentialOf(state.selected.number) ? String(DEMO_CAMPAIGN) : ""),
      row("network.root", c.plan ? short(hex64(c.plan.root), 10, 6) : ""),
      row("network.criteria", c.plan ? short(hex64(c.plan.criteriaHash), 10, 6) : ""),
      h("dd", { class: "visto-nota" }, t("network.criteria.note")),
      row("network.nullifier", pkg ? short(nullifier, 10, 6) : ""),
      row("network.recipient", pkg ? short(pkg.recipient, 8, 6) : ""),
      row(
        "network.proof",
        pkg
          ? (["a", "b", "c"] as const).map((k) => h("span", { class: "prova-parte" }, h("span", { class: "par-nome" }, `${k} `), short(pkg.proof[k], 8, 6)))
          : "",
      ),
      reserving
        ? [row("network.verifier", verify), row("network.aid", aid)]
        : [
            row("network.relayer", c.relayer ? short(c.relayer, 8, 6) : "", c.relayer ? t("network.relayer.note") : undefined),
            row("network.tx", submitted ? ext(txLink(submitted), short(submitted, 8, 6)) : ""),
            row("network.balance", balance),
          ],
    ),
    r
      ? h(
          "div",
          { class: "feito", role: "status" },
          h("p", {}, t("claim.done", { amount: money(r.balanceAfter - r.balanceBefore, l) })),
          h("p", {}, ext(txLink(r.hash), t("claim.viewTx"))),
        )
      : null,
    rr
      ? h(
          "div",
          { id: "reserva-resultado", class: rr.verified ? "feito" : "erro", role: "status" },
          h("p", {}, reserveDoneText(rr)),
          h("p", {}, t("reserve.done.nothing")),
        )
      : null,
    c.error ? h("p", { class: "erro", role: "alert" }, t(reserving ? "claim.reserve.error" : "claim.error", { message: c.error })) : null,
  ];
}

/** O que as duas simulações do modo de reserva mostraram, em uma frase. */
function reserveDoneText(rr: { verified: boolean; aid: Simulation }): string {
  if (!rr.verified) return t("reserve.done.invalid");
  if (rr.aid.accepted) return t("reserve.done.accepted");
  if (rr.aid.code === 7) return t("reserve.done.refused7");
  const plain = hasKey(`error.${rr.aid.code}`) ? t(`error.${rr.aid.code}` as Key) : "";
  return t("reserve.done.other", { reason: `${plain} (${rr.aid.name}, #${rr.aid.code})`.trim() });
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

async function computePath(plan: ClaimPlan): Promise<void> {
  const p = await poseidon();
  const nodes = await climb(p.poseidon2, plan.leaf, plan.input.pathSiblings.map(BigInt), plan.leafIndex);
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
  // No modo de reserva, as simulações podem terminar antes da animação: o anúncio do resultado não é apagado.
  if (state.claim.running) announce(t("claim.dissolved"));
  paint("browserHead");
}

function resetClaim(): void {
  state.claim = freshClaim();
  void randomCredential();
}

/** Cada passo do saque (ou da simulação) na tela: a trilha, o lado do navegador e o que a rede vê. */
function onClaimStep(e: StepEvent): void {
  const c = state.claim;
  c.steps[e.id] = { status: e.status, detail: e.detail };
  if (e.status === "running") announce(`${t(`step.${e.id}` as Key)}…`);
  if (e.id === "wallet" && e.status === "done") {
    c.wallet = String(e.detail?.address ?? "");
    c.walletKey = e.wallet;
  }
  if (e.id === "tree" && e.status === "done" && e.plan) {
    c.plan = e.plan;
    void computePath(e.plan);
  }
  if (e.id === "relayer" && e.status === "done") c.relayer = String(e.detail?.address ?? "");
  paint("rail", "browser", "network");
  if (e.id === "prove" && e.status === "running") startLighting();
  if (e.id === "prove" && e.status === "done") {
    c.pkg = e.pkg;
    void proofOut();
  }
}

/** A credencial escolhida, se ela pode começar no modo `mode`: conferida, a mesma que a página mostra. */
function readyCredential(mode: ClaimMode): Credential | undefined {
  const cred = credentialOf(state.selected.number);
  const sel = state.selected;
  // No saque, só com a credencial livre; no modo de reserva, basta saber se ela já sacou.
  const checked = mode === "reserve" ? sel.spent !== undefined : sel.spent === false;
  if (!cred || mismatch(cred) || state.claim.running || sel.checking || !checked) return undefined;
  // Um número digitado há menos de 300 ms ainda não foi conferido: espera a conferência.
  const typed = Number((document.getElementById("cred-input") as HTMLInputElement | null)?.value);
  if (typed && typed !== cred.number) return undefined;
  return cred;
}

async function startClaim(): Promise<void> {
  if (claimMode() === "reserve") return startReserve();
  const cred = readyCredential("send");
  if (!cred) return;
  state.claim = { ...freshClaim("send"), started: true, running: true };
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
        onClaimStep(e);
      },
    });
    state.claim.result = result;
    state.claim.pkg = result.pkg;
    state.selected.spent = true;
    knownSpent.add(cred.number);
    state.attacks.mySpent = { pkg: result.pkg, hash: result.hash };
    state.attacks.results.replay = { running: false };
    // A prova válida das outras fraudes, se for desta credencial, não serve mais no aid (só no verifier).
    if (state.attacks.valid?.number === cred.number) state.attacks.valid.spent = true;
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

/**
 * O modo de reserva (lib/reserve.ts): a mesma prova, gerada aqui, e duas simulações, no
 * verifier e no aid. Sem relayer, sem friendbot e sem envio: nada muda na rede.
 */
async function startReserve(): Promise<void> {
  const cred = readyCredential("reserve");
  if (!cred) return;
  state.claim = { ...freshClaim("reserve"), started: true, running: true };
  markMine();
  paint("claimHead", "rail", "browserHead", "browser", "network");
  let current: StepId | undefined;
  try {
    const result = await runReserve({
      credential: cred,
      aidId: CONTRACTS.aid,
      campaignId: DEMO_CAMPAIGN,
      poseidon: await poseidon(),
      loadCircuit,
      onStep: (e) => {
        current = e.id;
        onClaimStep(e);
      },
    });
    state.claim.reserveResult = result;
    state.claim.pkg = result.pkg;
    const spent = !result.aid.accepted && result.aid.code === 7;
    if (spent) knownSpent.add(cred.number);
    // A prova não foi enviada: serve de ponto de partida para as fraudes no verifier.
    state.attacks.valid ??= { ...result, number: cred.number, spent };
    announce(reserveDoneText(result));
  } catch (e) {
    if (current) state.claim.steps[current] = { status: "error" };
    state.claim.error = errorText(e);
    clearTimeout(lightTimer);
    announce(t("claim.reserve.error", { message: state.claim.error }));
  } finally {
    state.claim.running = false;
    paint("claimHead", "rail", "browser", "network", "attacks");
  }
}

// ---------------------------------------------------------------- fraudes

/** O pacote já sacado para o replay: o do visitante, se ele sacou; senão, o publicado com o site. */
function spentForReplay(): { pkg: ClaimPackage; hash?: string; mine: boolean } | undefined {
  const mine = state.attacks.mySpent;
  if (mine) return { ...mine, mine: true };
  const demo = state.attacks.demoSpent;
  return demo ? { ...demo, mine: false } : undefined;
}

/** Nenhuma credencial livre: o modo de reserva liga sozinho, no saque também, e a página avisa. */
function markExhausted(): void {
  if (state.exhausted) return;
  state.exhausted = true;
  announce(`${exhaustedText()} ${t("reserve.reason.exhausted")}`);
  paint("claimHead", "rail", "browser", "network");
}

/** De onde parte a fraude e por onde ela passa (lib/decisions.ts, attackRoute). */
type AttackBase = { route: "aid" | "verifier"; valid: ValidProof; fallback?: "onlySelected" };

let basePromise: Promise<AttackBase> | undefined;
/**
 * A prova válida, não enviada, de que partem as fraudes que mexem no pacote. Fora do modo
 * de reserva, ela é de outra credencial livre, e a fraude passa pelo claim do aid. No modo
 * de reserva, ou sem outra credencial livre, ela é de uma que já sacou, e a fraude vai
 * direto ao verifier, que não guarda estado.
 */
function attackBase(): Promise<AttackBase> {
  basePromise ??= makeAttackBase().finally(() => {
    basePromise = undefined;
  });
  return basePromise;
}

async function makeAttackBase(): Promise<AttackBase> {
  const a = state.attacks;
  // Fora do modo de reserva, sem prova livre à mão: procura outra credencial livre.
  const free = reserveOn() || (a.valid && !a.valid.spent) ? undefined : await pickFree(state.selected.number);
  if (free?.kind === "exhausted") markExhausted();
  if (free) a.noFree = free.kind === "other" ? false : free.kind;
  const route = attackRoute(reserveOn(), free);
  if (route === "aid") {
    if (free?.kind === "other") await proveValid(free.number, false);
    return { route, valid: a.valid! };
  }
  // No verifier, qualquer prova válida serve: a que já existe, ou a de uma credencial que já sacou.
  if (!a.valid) {
    const pick = await pickReserve();
    if (pick.kind === "none") throw new Error(DEMO_CREDENTIALS_FILE);
    await proveValid(pick.number, pick.kind === "spent");
  }
  // Sem o modo de reserva ligado, a página diz por que a fraude foi ao verifier (esgotadas, o aviso do modo já diz).
  return { route, valid: a.valid!, fallback: free?.kind === "onlySelected" ? "onlySelected" : undefined };
}

/** Gera, sem enviar, a prova válida da credencial nº `n`, o ponto de partida das fraudes. */
async function proveValid(n: number, spent: boolean): Promise<void> {
  const a = state.attacks;
  a.validRunning = true;
  announce(t("attacks.valid.making"));
  paint("attacks");
  try {
    const proved = await proveFor({ credential: credentialOf(n)!, aidId: CONTRACTS.aid, campaignId: DEMO_CAMPAIGN, poseidon: await poseidon(), loadCircuit });
    a.valid = { ...proved, number: n, spent };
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
      const base = await attackBase();
      announce(t("attacks.running"));
      paint("attacks");
      if (base.route === "verifier") {
        const v =
          id === "swap"
            ? await swapAtVerifier(base.valid, CONTRACTS.aid)
            : id === "forged"
              ? await forgedAtVerifier(base.valid, CONTRACTS.aid)
              : await crossAtVerifier(base.valid, CONTRACTS.aid, OTHER_CAMPAIGN);
        r[id] = { running: false, verifier: v, fallback: base.fallback, at: performance.now() };
        announce(v.attack ? t("attacks.verifier.accepted") : t("stamp.false"));
        paint("attacks");
        return;
      }
      outcome =
        id === "swap"
          ? await swapRecipient(base.valid.pkg)
          : id === "forged"
            ? await tamperedProof(base.valid.pkg)
            : await crossCampaign(base.valid.pkg, OTHER_CAMPAIGN);
    }
    r[id] = { running: false, outcome, at: performance.now() };
    // A credencial da prova de controle sacou enquanto isso: a próxima fraude gera outra prova.
    if (controlIsStale(id, { control: outcome.control, attack: outcome.attack })) state.attacks.valid = undefined;
    announce(outcome.attack.accepted ? t("attacks.accepted") : stampText(outcome.attack.code, outcome.attack.name));
  } catch (e) {
    r[id] = { running: false, error: errorText(e) };
  }
  paint("attacks");
}

/** A família de fora da regra pede a prova: a escolhida no saque, se for de fora; senão, uma das de fora, sorteada. */
async function runOutside(): Promise<void> {
  state.attacks.outside = { running: true };
  paint("attacks");
  try {
    const criteria = criteriaOf(await loadDemoStats());
    const selected = credentialOf(state.selected.number);
    const pool = state.credentials.list.filter((c) => mismatchOf(c, criteria) !== undefined);
    const cred = selected && mismatchOf(selected, criteria) ? selected : pool[Math.floor(Math.random() * pool.length)];
    if (!cred) throw new Error(DEMO_CREDENTIALS_FILE);
    state.attacks.outside.cred = cred;
    announce(t("attacks.outside.running"));
    paint("attacks");
    const attempt = await tryIneligible({ credential: cred, aidId: CONTRACTS.aid, campaignId: DEMO_CAMPAIGN, poseidon: await poseidon(), loadCircuit });
    state.attacks.outside = { running: false, cred, attempt, at: performance.now() };
    announce(t(`stamp.noProof.${refusalReason(attempt, cred)}` as Key));
  } catch (e) {
    state.attacks.outside = { running: false, cred: state.attacks.outside.cred, error: errorText(e) };
  }
  paint("attacks");
}

/** O motivo pela restrição em que o circuito parou (e, se for outra, pela conferência do navegador). */
function refusalReason(a: IneligibleAttempt, cred: Credential): Mismatch {
  if (a.refusal.template === "AssertInList") return "municipio";
  if (a.refusal.template === "AssertLessEqThan") return "renda";
  return mismatchOf(cred, a.plan.criteria) ?? "renda";
}

const CRITERIA_TEMPLATES = ["AssertInList", "AssertLessEqThan", "ListRoot", "CriteriaHash"];

function outsideRow(): HTMLElement {
  const l = lang();
  const o = state.attacks.outside;
  const a = o.attempt;
  const stamp =
    a && o.cred
      ? h(
          "p",
          { class: `carimbo${!reducedMotion() && performance.now() - (o.at ?? 0) < 400 ? " batendo" : ""}` },
          t(`stamp.noProof.${refusalReason(a, o.cred)}` as Key),
        )
      : null;
  return h(
    "li",
    { class: "tentativa", "aria-labelledby": "atk-outside-title" },
    h(
      "div",
      { class: "tentativa-texto" },
      h("h3", { id: "atk-outside-title" }, t("attacks.outside.title")),
      h("p", {}, t("attacks.outside.what", { out: DEMO_FAMILIES - DEMO_FIT })),
      o.cred
        ? h(
            "p",
            { class: "nota" },
            t("attacks.outside.who", { family: o.cred.number, municipio: municipioName(o.cred.municipio), renda: reais(o.cred.renda, l) }),
          )
        : null,
      o.running ? h("p", { class: "nota", role: "status" }, t("attacks.outside.running")) : null,
      o.error ? h("p", { class: "erro", role: "alert" }, t("attacks.error", { message: o.error })) : null,
      a
        ? h(
            "div",
            { class: "tentativa-fatos" },
            h(
              "p",
              {},
              t("attacks.outside.facts", {
                template: a.refusal.template,
                file: CRITERIA_TEMPLATES.includes(a.refusal.template) ? "criteria.circom" : "main.circom",
                line: a.refusal.line,
                seconds: seconds(a.ms, l),
              }),
            ),
            h("p", { class: "porque" }, t("attacks.outside.why")),
          )
        : null,
    ),
    h(
      "div",
      { class: "tentativa-acao" },
      h(
        "button",
        { id: "atk-outside", type: "button", class: "botao secundario", disabled: o.running || state.credentials.status !== "ready", onclick: () => void runOutside() },
        o.running ? t("attacks.outside.running") : t("attacks.outside.button"),
      ),
      stamp,
    ),
  );
}

/** Por que a fraude foi ao verifier sem o modo de reserva ligado: a única credencial livre é a escolhida para o saque. */
const onlySelectedText = () => t("attacks.valid.onlySelected", { family: state.selected.number });

/** O que a fraude no verifier mostrou: o controle, o que ela trocou, que nada mudou e por que a conta não fecha. */
function verifierFacts(id: AttackId, v: VerifierOutcome, params: Record<string, string | number>): HTMLElement {
  const changed = changedSignals(v.signals.control, v.signals.attack);
  return h(
    "div",
    { class: "tentativa-fatos" },
    h("p", {}, t(v.control ? "attacks.verifier.control.ok" : "attacks.verifier.control.bad")),
    id === "swap" ? h("p", {}, t("attacks.thief"), " ", short(v.target, 8, 6)) : null,
    h("p", {}, changed.length > 0 ? t("attacks.verifier.changed", { names: changed.join(", ") }) : t("attacks.verifier.sameSignals")),
    h("p", {}, t("attacks.verifier.unchanged")),
    v.control && !v.attack ? h("p", { class: "porque" }, t(`attacks.${id}.whyVerifier` as Key, params)) : null,
  );
}

/** A explicação da recusa: a fixa da fraude, se o erro foi o esperado; senão, a do erro que veio. */
function whyText(id: AttackId, code: number, name: string, params: Record<string, string | number>): Child {
  const kind = whyKind(id, code);
  const target = id === "cross" ? OTHER_CAMPAIGN : DEMO_CAMPAIGN;
  const text = kind === "expected" ? t(`attacks.${id}.why` as Key, params) : t(`attacks.why.${kind}` as Key, { ...params, target, name, code });
  return h("p", { class: "porque", "data-motivo": kind }, text);
}

function stampText(code: number, name: string): string {
  if (code === 7) return t("stamp.7");
  if (code === 8) return t("stamp.8");
  return t("stamp.other", { name, code });
}

function attackRow(id: AttackId, extra: Child): HTMLElement {
  const l = lang();
  const params = { campaign: DEMO_CAMPAIGN, other: OTHER_CAMPAIGN, name: campaignName(OTHER_CAMPAIGN) };
  const s = state.attacks.results[id];
  const o = s.outcome;
  const v = s.verifier;
  const yesNo = (b: boolean) => t(b ? "attacks.yes" : "attacks.no");
  const making = id !== "replay" && s.running && state.attacks.validRunning;
  const hitting = !reducedMotion() && performance.now() - (s.at ?? 0) < 400 ? " batendo" : "";
  let stamp: Child = null;
  if (o) {
    stamp = o.attack.accepted
      ? h("p", { class: "carimbo aceito" }, t("attacks.accepted"))
      : h("p", { class: `carimbo${hitting}` }, stampText(o.attack.code, o.attack.name));
  } else if (v) {
    stamp = v.attack ? h("p", { class: "carimbo aceito" }, t("attacks.verifier.accepted")) : h("p", { class: `carimbo${hitting}` }, t("stamp.false"));
  }
  return h(
    "li",
    { class: "tentativa", "aria-labelledby": `atk-${id}-title` },
    h(
      "div",
      { class: "tentativa-texto" },
      h("h3", { id: `atk-${id}-title` }, t(`attacks.${id}.title` as Key)),
      h("p", {}, t(`attacks.${id}.what` as Key, params)),
      extra,
      making ? h("p", { class: "nota", role: "status" }, t("attacks.valid.making")) : null,
      s.error ? h("p", { class: "erro", role: "alert" }, t("attacks.error", { message: s.error })) : null,
      s.fallback ? h("p", { id: `atk-${id}-reserva`, class: "aviso", role: "status" }, onlySelectedText()) : null,
      o
        ? h(
            "div",
            { class: "tentativa-fatos" },
            o.control
              ? h("p", {}, o.control.accepted ? t("attacks.control.ok") : t("attacks.control.bad", { name: o.control.name, code: o.control.code }))
              : null,
            id === "swap" ? h("p", {}, t("attacks.thief"), " ", short(o.target, 8, 6)) : null,
            h("p", {}, t("attacks.unchanged", { before: yesNo(o.before.spent), after: yesNo(o.after.spent), balance: money(o.after.balance, l) })),
            o.attack.accepted ? null : whyText(id, o.attack.code, o.attack.name, params),
          )
        : null,
      v ? verifierFacts(id, v, params) : null,
    ),
    h(
      "div",
      { class: "tentativa-acao" },
      h(
        "button",
        { id: `atk-${id}`, type: "button", class: "botao secundario", disabled: s.running || (id === "replay" && !spentForReplay()), onclick: () => void runAttack(id) },
        s.running ? t("attacks.running") : t(`attacks.${id}.button` as Key, params),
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
        // Pacote gravado sem o hash da transação: o replay roda, só fica sem o link.
        spent.hash ? [" ", ext(txLink(spent.hash), short(spent.hash, 8, 4))] : null,
      )
    : null;
  // A prova de partida que a próxima fraude vai usar: no aid, só a de uma credencial livre; no verifier, qualquer uma.
  const reserving = reserveOn();
  const toVerifier = reserving || a.noFree === "onlySelected";
  const validNote = () => {
    const v = a.valid;
    if (v && (toVerifier || !v.spent)) {
      const params = { family: v.number, seconds: seconds(v.proved.ms, lang()) };
      return h("p", { class: "nota" }, t(v.spent ? "attacks.valid.readySpent" : "attacks.valid.ready", params));
    }
    return h("p", { class: "nota" }, t(toVerifier ? "attacks.valid.neededReserve" : "attacks.valid.needed"));
  };
  const other = state.panel.campaigns.find((c) => c.id === OTHER_CAMPAIGN);
  const crossNotes = [
    other ? h("p", { class: "nota" }, t("attacks.cross.rules", { other: OTHER_CAMPAIGN, rules: rulesOf(criteriaOf(other.stats), lang()) })) : null,
    validNote(),
    h("p", { class: "nota" }, t("attacks.cross.failed"), " ", ext(txLink(CROSS_CAMPAIGN_FAILED_TX), short(CROSS_CAMPAIGN_FAILED_TX, 8, 4))),
  ];
  return [
    h("h2", { id: "fraudes-title" }, t("attacks.title")),
    h("p", { class: "abertura" }, t("attacks.lead")),
    reserving
      ? h(
          "p",
          { id: "atk-reserva", class: "reserva-nota" },
          h("strong", {}, `${t("reserve.title")}. `),
          reserve() === "exhausted" ? `${t("attacks.valid.none", { fit: DEMO_FIT })} ` : null,
          t("attacks.reserve.note"),
        )
      : null,
    h(
      "ul",
      { class: "tentativas" },
      attackRow("replay", replaySource),
      attackRow("swap", validNote()),
      attackRow("forged", validNote()),
      outsideRow(),
      attackRow("cross", crossNotes),
    ),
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

function registryBlock(): Child {
  const l = lang();
  const r = state.panel.registry;
  let line: Child;
  if (r.status === "pending") line = h("p", { class: "espera", role: "status" }, t("audit.registry.pending"));
  else if (r.status === "error") line = h("p", { class: "erro" }, t("audit.root.error", { message: r.message }));
  else
    line = [
      h("p", {}, t("audit.registry.count", { count: integer(r.check.count, l), enrolled: integer(r.check.enrolled, l) })),
      h(
        "p",
        { class: r.check.ok ? "certo" : "erro" },
        r.check.ok ? t("audit.registry.ok", { ms: integer(Math.round(r.check.ms), l) }) : t("audit.registry.bad"),
      ),
    ];
  return h("div", { class: "cadastro" }, h("h3", {}, t("audit.registry.title")), line);
}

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
    body = [
      registryBlock(),
      h(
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
              col("audit.col.rules"),
              col("audit.col.enrolled"),
              col("audit.col.claimed"),
              col("audit.col.balance"),
              col("audit.col.deadline"),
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
              const name = campaignName(row.id);
              return h(
                "tr",
                { class: row.id === DEMO_CAMPAIGN ? "do-site" : "" },
                h(
                  "th",
                  { scope: "row", "data-rotulo": t("audit.col.campaign") },
                  String(row.id),
                  name ? h("span", { class: "celula-nota" }, name) : null,
                  row.id === DEMO_CAMPAIGN && !name ? h("span", { class: "celula-nota" }, t("audit.demo")) : null,
                ),
                h("td", { class: "celula-regras", "data-rotulo": t("audit.col.rules") }, rulesOf(criteriaOf(s), l)),
                cell("audit.col.enrolled", integer(s.enrolled, l)),
                cell(
                  "audit.col.claimed",
                  t("audit.claimed", { claimed: integer(s.claimed, l), max: integer(s.max_claims, l) }),
                  h("span", { class: "celula-nota" }, t("audit.each", { amount: money(BigInt(s.amount), l) })),
                ),
                cell("audit.col.balance", money(BigInt(s.balance), l)),
                h(
                  "td",
                  { "data-rotulo": t("audit.col.deadline"), title: utcDay(BigInt(s.claim_until), l) },
                  utcShortDay(BigInt(s.claim_until), l),
                  h("span", { class: "celula-nota" }, t(`state.${stateKey}` as Key)),
                ),
                cell("audit.col.root", root),
              );
            }),
          ),
        ),
      ),
    ];
  }

  const problems = p.campaigns.flatMap((row) =>
    row.root.status === "done" && row.root.check.problems.length > 0
      ? [h("div", { class: "erro" }, h("p", {}, t("audit.problems", { id: row.id })), h("ul", {}, ...row.root.check.problems.map((x) => h("li", {}, x))))]
      : [],
  );

  const roots = p.campaigns.filter((row) => row.root.status === "done");
  const pair = (label: Key, value: bigint) => h("dd", {}, h("span", { class: "par-nome" }, `${t(label)} `), mono(hex64(value)));
  const registry = p.registry.status === "done" ? p.registry.check : undefined;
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
    roots.length > 0 || registry
      ? h(
          "details",
          { class: "raizes" },
          h("summary", {}, t("audit.roots")),
          h(
            "dl",
            {},
            ...(registry
              ? [h("dt", {}, t("audit.registry.title")), pair("audit.roots.onChain", registry.onChain), pair("audit.roots.computed", registry.computed)]
              : []),
            ...roots.flatMap((row) => {
              const c = (row.root as { check: RootCheck }).check;
              return [
                h("dt", {}, t("audit.col.campaign"), ` ${row.id}`),
                pair("audit.roots.onChain", c.onChain),
                pair("audit.roots.computed", c.computed),
                h("dd", {}, h("span", { class: "par-nome" }, `${t("audit.roots.criteria")} `), mono(hex64(c.criteriaComputed))),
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
          h(
            "li",
            {},
            h("span", { class: "par-nome" }, `${t("audit.txs.registry")}: `),
            ...REGISTRY_TXS.flatMap((x, i) => [
              i > 0 ? ", " : "",
              ext(txLink(x.hash), `${t("audit.txs.batch", { added: x.size - (i > 0 ? REGISTRY_TXS[i - 1].size : 0), size: x.size })} `, mono(x.hash.slice(0, 8), x.hash)),
            ]),
          ),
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
  let leaves: bigint[];
  let registry: Awaited<ReturnType<typeof registryStats>>;
  try {
    const [campaigns, now, l, r] = await Promise.all([listCampaigns(), ledgerTime(), leavesOf(), registryStats()]);
    leaves = l;
    registry = r;
    campaigns.sort((a, b) => (a.id === DEMO_CAMPAIGN ? -1 : b.id === DEMO_CAMPAIGN ? 1 : a.id - b.id));
    state.panel = {
      status: "ready",
      error: "",
      now,
      registry: { status: "pending" },
      campaigns: campaigns.map((c) => ({ ...c, root: { status: "pending" } })),
    };
    const demo = campaigns.find((c) => c.id === DEMO_CAMPAIGN);
    if (demo) state.demo.stats = demo.stats;
    paint("heroText", "audit", "attacks");
  } catch (e) {
    state.panel.status = "error";
    state.panel.error = errorText(e);
    paint("audit");
    return;
  }
  // O cadastro e depois cada campanha, uma de cada vez, no navegador.
  let rootOf: ((count: number) => Promise<bigint>) | undefined;
  try {
    const p = await poseidon();
    rootOf = rootCache(p, leaves);
    state.panel.registry = { status: "done", check: await checkRegistry(leaves, registry, rootOf) };
  } catch (e) {
    state.panel.registry = { status: "error", message: errorText(e) };
  }
  paint("audit");
  for (const row of state.panel.campaigns) {
    try {
      if (!rootOf) throw new Error(t("audit.registry.bad"));
      row.root = { status: "done", check: await checkCampaign(await poseidon(), row.stats, leaves, rootOf) };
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
      h("li", {}, h("a", { id: "rodape-licencas", href: `${BASE}licencas.txt`, type: "text/plain" }, t("footer.licenses"))),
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
    if (!credsRes.ok) {
      throw new CodedError("download", `${DEMO_CREDENTIALS_FILE}: HTTP ${credsRes.status}`, {
        file: DEMO_CREDENTIALS_FILE,
        status: credsRes.status,
      });
    }
    state.credentials = {
      status: "ready",
      error: "",
      list: parseDemoCredentials(await credsRes.json(), { aid: CONTRACTS.aid, campaignId: DEMO_CAMPAIGN }),
    };
    if (spentRes.ok) {
      // Arquivo malformado ou sem pacote: o site segue sem o replay do saque publicado.
      const spent = parseSpentPackage(await spentRes.json().catch(() => undefined));
      if (spent) state.attacks.demoSpent = spent;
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
loadDemoStats().catch((e) => {
  state.claim.error = errorText(e);
  paint("claimHead");
});
void loadField();
void loadPanel();
void loadCredentials();

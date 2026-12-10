import "./styles.css";
import { hash } from "@stellar/stellar-sdk";
import type { CampaignStats } from "../../scripts/lib/aid-types.ts";
import type { ClaimPackage } from "../../scripts/lib/shared/claim.ts";
import { toHex } from "../../scripts/lib/shared/encoding.ts";
import type { Poseidon } from "../../scripts/lib/shared/poseidon.ts";
import { ContractCallError, ledgerTime, txLink } from "../../scripts/lib/shared/stellar.ts";
import {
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
  CAATINGA_PR_URL,
} from "./config.ts";
import { ext, h, mono, type Child } from "./dom.ts";
import { hex64, integer, megabytes, middle, money, seconds, utcDate } from "./format.ts";
import { hasKey, lang, setLang, t, type Key, type Lang } from "./i18n.ts";
import { replay, swapRecipient, tamperedProof, type AttackOutcome } from "./lib/attacks.ts";
import { isSpent, listCampaigns } from "./lib/chain.ts";
import { nullifierOf, proveFor, runClaim, type ClaimResult, type CircuitFiles, type ProvedPackage, type StepId } from "./lib/claim.ts";
import { parseDemoCredentials, type Credential } from "./lib/credentials.ts";
import { campaignStateKey, checkRoot, type RootCheck } from "./lib/panel.ts";
import { poseidonFromWasm } from "./lib/zk.ts";

// ---------------------------------------------------------------- arquivos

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

// ---------------------------------------------------------------- estado

type RootState = { status: "pending" } | { status: "done"; check: RootCheck } | { status: "error"; message: string };
type CampaignRow = { id: number; stats: CampaignStats; root: RootState };
type StepState = { status: "waiting" | "running" | "done" | "error"; detail?: Record<string, string | number> };
type AttackId = "replay" | "swap" | "forged";
type AttackState = { running: boolean; outcome?: AttackOutcome; error?: string };

const STEPS: StepId[] = ["wallet", "tree", "circuit", "prove", "relayer", "submit", "balance"];
const freshSteps = () => Object.fromEntries(STEPS.map((s) => [s, { status: "waiting" }])) as Record<StepId, StepState>;

const state = {
  panel: { status: "loading" as "loading" | "ready" | "error", error: "", now: 0n, campaigns: [] as CampaignRow[] },
  credentials: { status: "loading" as "loading" | "ready" | "error", error: "", list: [] as Credential[] },
  selected: { family: 0, spent: undefined as boolean | undefined, checking: false },
  claim: {
    running: false,
    steps: freshSteps(),
    proved: undefined as ProvedPackage | undefined,
    result: undefined as ClaimResult | undefined,
    error: "",
  },
  attacks: {
    demoSpent: undefined as { pkg: ClaimPackage; hash: string } | undefined,
    valid: undefined as (ProvedPackage & { family: number }) | undefined,
    validRunning: false,
    validError: "",
    results: { replay: { running: false }, swap: { running: false }, forged: { running: false } } as Record<AttackId, AttackState>,
  },
};

// ---------------------------------------------------------------- render

const app = document.getElementById("app")!;
const announcer = document.getElementById("announcer")!;

function announce(text: string): void {
  announcer.textContent = text;
}

/** Redesenha a página, devolvendo o foco ao elemento que o tinha (pelo id). */
function render(): void {
  const active = document.activeElement;
  const focused = active?.id;
  // Um campo em edição guarda o que a pessoa está digitando, mesmo que ainda não confirmado.
  const typing = active instanceof HTMLInputElement ? active.value : undefined;
  app.replaceChildren(header(), h("main", { id: "main" }, hero(), panelSection(), claimSection(), attacksSection(), filesSection()), footer());
  if (!focused) return;
  const again = document.getElementById(focused);
  if (again instanceof HTMLInputElement && typing !== undefined) again.value = typing;
  again?.focus();
}

function errorText(e: unknown): string {
  if (e instanceof ContractCallError) {
    const key = `error.${e.code}`;
    const plain = hasKey(key) ? t(key as Key) : "";
    return `${plain} (${e.errorName}, #${e.code})`.trim();
  }
  return (e as Error)?.message ?? String(e);
}

function header(): HTMLElement {
  const langButton = (l: Lang, label: string) =>
    h(
      "button",
      {
        id: `lang-${l}`,
        type: "button",
        class: "lang-btn",
        "aria-pressed": lang() === l ? "true" : "false",
        lang: l === "pt" ? "pt-BR" : "en",
        onclick: () => switchLang(l),
      },
      label,
    );
  return h(
    "header",
    { class: "site-header" },
    h(
      "div",
      { class: "wrap header-row" },
      h("a", { class: "brand", href: "#main" }, logo(), h("span", {}, "Mandacaru")),
      h("div", { class: "lang", role: "group", "aria-label": t("lang.label") }, langButton("pt", "PT"), langButton("en", "EN")),
    ),
  );
}

function logo(): SVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 32 32");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "logo");
  svg.innerHTML =
    '<rect x="13" y="3" width="6" height="27" rx="3" fill="currentColor"/>' +
    '<rect x="5" y="9" width="5" height="13" rx="2.5" fill="currentColor"/>' +
    '<rect x="5" y="18" width="10" height="4" rx="2" fill="currentColor"/>' +
    '<rect x="22" y="6" width="5" height="12" rx="2.5" fill="currentColor"/>' +
    '<rect x="17" y="14" width="10" height="4" rx="2" fill="currentColor"/>';
  return svg;
}

function hero(): HTMLElement {
  return h(
    "section",
    { class: "hero wrap", "aria-labelledby": "hero-title" },
    h("p", { class: "pill" }, t("header.network")),
    h("h1", { id: "hero-title" }, t("header.tagline")),
    h("p", { class: "intro" }, t("header.intro1")),
    h("p", { class: "intro" }, t("header.intro2")),
    h("p", { class: "intro" }, t("hero.caatinga"), " ", ext(CAATINGA_PR_URL, t("hero.caatingaLink")), "."),
    h(
      "nav",
      { "aria-label": t("nav.label"), class: "toc" },
      h("a", { href: "#painel" }, t("nav.panel")),
      h("a", { href: "#sacar" }, t("nav.claim")),
      h("a", { href: "#fraudar" }, t("nav.attacks")),
    ),
  );
}

// ------------------------------------------------ 1. painel público

function panelSection(): HTMLElement {
  const p = state.panel;
  const contracts = h(
    "dl",
    { class: "contracts" },
    ...(["aid", "verifier", "token"] as const).map((name) => [
      h("dt", {}, t(`panel.contract.${name}` as Key)),
      h("dd", {}, ext(contractLink(CONTRACTS[name]), mono(middle(CONTRACTS[name], 8, 4), CONTRACTS[name]))),
    ]),
  );
  let body: Child;
  if (p.status === "loading") body = h("p", { class: "muted", role: "status" }, t("panel.loading"));
  else if (p.status === "error") body = h("p", { class: "bad", role: "alert" }, t("panel.error", { message: p.error }));
  else if (p.campaigns.length === 0) body = h("p", {}, t("panel.none"));
  else body = h("div", { class: "cards" }, ...p.campaigns.map(campaignCard));

  return h(
    "section",
    { id: "painel", class: "section wrap", "aria-labelledby": "painel-title" },
    h("h2", { id: "painel-title" }, t("panel.title")),
    h("p", { class: "lead" }, t("panel.lead")),
    h("h3", { class: "small-title" }, t("panel.contracts")),
    contracts,
    h(
      "div",
      { class: "row" },
      h(
        "button",
        { id: "panel-refresh", type: "button", class: "btn secondary", disabled: p.status === "loading", onclick: () => void loadPanel() },
        t("panel.refresh"),
      ),
    ),
    body,
  );
}

function campaignCard(row: CampaignRow): HTMLElement {
  const l = lang();
  const s = row.stats;
  const stat = (label: Key, value: Child) => [h("dt", {}, t(label)), h("dd", {}, value)];
  const stateKey = campaignStateKey(s, state.panel.now);
  let root: Child;
  if (row.root.status === "pending") root = h("p", { class: "muted" }, t("panel.root.pending"));
  else if (row.root.status === "error") root = h("p", { class: "bad" }, t("panel.root.error", { message: row.root.message }));
  else {
    const c = row.root.check;
    root = [
      h(
        "dl",
        { class: "roots" },
        h("dt", {}, t("panel.root.onChain")),
        h("dd", {}, mono(middle(hex64(c.onChain), 16, 8), hex64(c.onChain))),
        h("dt", {}, t("panel.root.computed")),
        h("dd", {}, mono(middle(hex64(c.computed), 16, 8), hex64(c.computed))),
      ),
      c.ok
        ? h("p", { class: "ok" }, mark(true), t("panel.root.ok", { count: integer(c.count, l), ms: integer(Math.round(c.ms), l) }))
        : h("p", { class: "bad" }, mark(false), t("panel.root.bad")),
      c.problems.length === 0
        ? h("p", { class: "ok" }, mark(true), t("panel.audit.ok"))
        : h("ul", { class: "bad" }, ...c.problems.map((x) => h("li", {}, x))),
    ];
  }
  const txs = CAMPAIGN_TXS[row.id] ?? [];
  return h(
    "article",
    { class: `card${row.id === DEMO_CAMPAIGN ? " demo" : ""}`, "aria-labelledby": `camp-${row.id}` },
    h(
      "h3",
      { id: `camp-${row.id}` },
      t("panel.campaign", { id: row.id }),
      row.id === DEMO_CAMPAIGN ? h("span", { class: "badge" }, t("panel.demoBadge")) : null,
    ),
    h(
      "dl",
      { class: "stats" },
      stat("panel.enrolled", integer(s.enrolled, l)),
      stat("panel.claimed", integer(s.claimed, l)),
      stat("panel.paid", money(BigInt(s.paid), l)),
      stat("panel.balance", money(BigInt(s.balance), l)),
      stat("panel.amount", money(BigInt(s.amount), l)),
      stat("panel.deadline", utcDate(BigInt(s.claim_until), l)),
      stat("panel.state", h("span", { class: `state ${stateKey}` }, t(`state.${stateKey}` as Key))),
    ),
    root,
    txs.length > 0
      ? h(
          "p",
          { class: "txs" },
          `${t("panel.txs")}: `,
          ...txs.flatMap((x, i) => [i > 0 ? ", " : "", ext(txLink(x.hash), `${t(`tx.${x.label}` as Key)} ${x.hash.slice(0, 8)}`)]),
        )
      : null,
  );
}

function mark(ok: boolean): HTMLElement {
  return h("span", { class: "mark", "aria-hidden": "true" }, ok ? "✓ " : "✗ ");
}

async function loadPanel(): Promise<void> {
  state.panel.status = "loading";
  render();
  try {
    const [campaigns, now] = await Promise.all([listCampaigns(), ledgerTime()]);
    campaigns.sort((a, b) => (a.id === DEMO_CAMPAIGN ? -1 : b.id === DEMO_CAMPAIGN ? 1 : a.id - b.id));
    state.panel = {
      status: "ready",
      error: "",
      now,
      campaigns: campaigns.map((c) => ({ ...c, root: { status: "pending" } })),
    };
    render();
  } catch (e) {
    state.panel.status = "error";
    state.panel.error = errorText(e);
    render();
    return;
  }
  // A raiz de cada campanha, uma de cada vez, no navegador.
  for (const row of state.panel.campaigns) {
    try {
      row.root = { status: "done", check: await checkRoot(await poseidon(), row.id, row.stats) };
    } catch (e) {
      row.root = { status: "error", message: errorText(e) };
    }
    render();
  }
}

// ------------------------------------------------ 2. sacar

function credentialOf(family: number): Credential | undefined {
  return state.credentials.list[family - 1];
}

let typingTimer: ReturnType<typeof setTimeout> | undefined;

async function checkSelected(): Promise<void> {
  const cred = credentialOf(state.selected.family);
  if (!cred) return;
  state.selected.checking = true;
  state.selected.spent = undefined;
  render();
  try {
    const nullifier = await nullifierOf(await poseidon(), CONTRACTS.aid, DEMO_CAMPAIGN, cred.nullifierKey);
    const spent = await isSpent(DEMO_CAMPAIGN, nullifier);
    if (state.selected.family === cred.family) state.selected.spent = spent;
  } catch (e) {
    state.claim.error = errorText(e);
  } finally {
    state.selected.checking = false;
    render();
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
  render();
  try {
    const cred = await pickFree();
    if (cred) {
      state.selected = { family: cred.family, spent: false, checking: false };
    } else {
      state.selected.checking = false;
      state.claim.error = t("claim.credential.none");
    }
  } catch (e) {
    state.selected.checking = false;
    state.claim.error = errorText(e);
  }
  render();
}

function claimSection(): HTMLElement {
  const total = state.credentials.list.length || 100;
  const c = state.claim;
  const sel = state.selected;
  const cred = credentialOf(sel.family);

  let chooser: Child;
  if (state.credentials.status === "loading") chooser = h("p", { class: "muted", role: "status" }, t("claim.credential.loading"));
  else if (state.credentials.status === "error") chooser = h("p", { class: "bad", role: "alert" }, state.credentials.error);
  else {
    chooser = h(
      "div",
      { class: "chooser" },
      h(
        "div",
        { class: "field" },
        h("label", { for: "cred-input" }, t("claim.credential.label", { total })),
        h(
          "div",
          { class: "row" },
          h("input", {
            id: "cred-input",
            type: "number",
            inputmode: "numeric",
            min: 1,
            max: total,
            value: sel.family || "",
            disabled: c.running,
            // Confere enquanto a pessoa digita (com uma pausa curta), para o botão de sacar já
            // estar certo quando ela clicar nele.
            oninput: (e: Event) => {
              const n = Number((e.target as HTMLInputElement).value);
              clearTimeout(typingTimer);
              if (Number.isInteger(n) && n >= 1 && n <= total && n !== state.selected.family) {
                typingTimer = setTimeout(() => {
                  state.selected.family = n;
                  state.claim.error = "";
                  void checkSelected();
                }, 300);
              }
            },
          }),
          h(
            "button",
            { id: "cred-random", type: "button", class: "btn secondary", disabled: c.running || sel.checking, onclick: () => void randomCredential() },
            t("claim.credential.random"),
          ),
        ),
      ),
      cred
        ? h(
            "p",
            { class: "cred-info", role: "status" },
            t("claim.credential.info", { family: cred.family, commitment: hex64(cred.commitment).slice(0, 16) }),
            ": ",
            sel.checking
              ? h("span", { class: "muted" }, "…")
              : sel.spent === undefined
                ? ""
                : h("strong", { class: sel.spent ? "bad" : "ok" }, t(sel.spent ? "claim.credential.spent" : "claim.credential.free")),
          )
        : sel.checking
          ? h("p", { class: "muted", role: "status" }, t("claim.credential.picking"))
          : null,
      h("p", { class: "note" }, t("claim.credential.note")),
    );
  }

  const canStart = !!cred && sel.spent === false && !sel.checking && !c.running;
  const startLabel = c.running ? t("claim.running") : c.result ? t("claim.again") : t("claim.start");

  return h(
    "section",
    { id: "sacar", class: "section wrap", "aria-labelledby": "sacar-title" },
    h("h2", { id: "sacar-title" }, t("claim.title")),
    h("p", { class: "lead" }, t("claim.lead", { total, campaign: DEMO_CAMPAIGN })),
    chooser,
    h(
      "div",
      { class: "row" },
      h(
        "button",
        {
          id: "claim-start",
          type: "button",
          class: "btn primary",
          disabled: !canStart && !(c.result && !c.running),
          onclick: () => void (c.result && !c.running ? resetClaim() : startClaim()),
        },
        startLabel,
      ),
    ),
    h("ol", { class: "steps" }, ...STEPS.map((s) => stepItem(s, c.steps[s]))),
    c.error ? h("p", { class: "bad", role: "alert" }, t("claim.error", { message: c.error })) : null,
    c.result ? claimDone(c.result) : null,
    h("div", { class: "split" }, leavesBox(c.proved), staysBox()),
  );
}

function stepItem(id: StepId, s: StepState): HTMLElement {
  const l = lang();
  let detail = "";
  if (s.status === "done" && s.detail) {
    const d = s.detail;
    if (id === "circuit") detail = t("step.detail.circuit", { mb: megabytes(Number(d.bytes), l) });
    else if (id === "prove") detail = t("step.detail.prove", { seconds: seconds(Number(d.ms), l) });
    else if (id === "tree") detail = t("step.detail.tree", { position: d.position, enrolled: d.enrolled });
    else if (id === "balance") detail = t("step.detail.balance", { amount: money(BigInt(d.balance), l) });
    else if (id === "submit") detail = "";
    else detail = String(d.address ?? "");
  }
  const icon = { waiting: "○", running: "◌", done: "✓", error: "✗" }[s.status];
  return h(
    "li",
    { class: `step ${s.status}` },
    h("span", { class: "step-icon", "aria-hidden": "true" }, icon),
    h(
      "div",
      { class: "step-body" },
      h("span", { class: "step-label" }, t(`step.${id}` as Key)),
      h("span", { class: "sr-only" }, ` (${t(`step.status.${s.status}` as Key)})`),
      detail ? h("span", { class: "step-detail" }, detail) : null,
      id === "submit" && s.status === "done" && s.detail?.hash
        ? h("span", { class: "step-detail" }, ext(txLink(String(s.detail.hash)), mono(middle(String(s.detail.hash), 10, 6))))
        : null,
    ),
  );
}

function leavesBox(p: ProvedPackage | undefined): HTMLElement {
  const items: Child[] = [];
  if (!p) items.push(h("p", { class: "muted" }, t("claim.leaves.empty")));
  else {
    const pkg = p.pkg;
    const nullifier = hex64(BigInt(pkg.nullifier_hash));
    items.push(
      h(
        "dl",
        { class: "kv" },
        h("dt", {}, t("claim.leaves.campaign")),
        h("dd", {}, String(pkg.campaign_id)),
        h("dt", {}, t("claim.leaves.recipient")),
        h("dd", {}, mono(middle(pkg.recipient, 10, 6), pkg.recipient)),
        h("dt", {}, t("claim.leaves.nullifier")),
        h("dd", {}, mono(middle(nullifier, 12, 6), nullifier)),
        h("dt", {}, t("claim.leaves.proof")),
        h("dd", {}, mono(`a ${pkg.proof.a.slice(0, 12)}…  b ${pkg.proof.b.slice(0, 12)}…  c ${pkg.proof.c.slice(0, 12)}…`)),
      ),
      h("p", { class: "note" }, t("claim.leaves.sender")),
    );
  }
  return h("div", { class: "box leaves" }, h("h3", {}, t("claim.leaves.title")), ...items);
}

function staysBox(): HTMLElement {
  return h(
    "div",
    { class: "box stays" },
    h("h3", {}, t("claim.stays.title")),
    h(
      "ul",
      {},
      h("li", {}, t("claim.stays.secrets")),
      h("li", {}, t("claim.stays.which")),
      h("li", {}, t("claim.stays.path")),
      h("li", {}, t("claim.stays.wallet")),
    ),
  );
}

function claimDone(r: ClaimResult): HTMLElement {
  const total = state.credentials.list.length || 100;
  return h(
    "div",
    { class: "result ok-box", role: "status" },
    h("p", {}, mark(true), t("claim.done", { amount: money(r.balanceAfter - r.balanceBefore, lang()), total })),
    h("p", {}, ext(txLink(r.hash), t("claim.viewTx")), " ", mono(middle(r.hash, 10, 6), r.hash)),
  );
}

function resetClaim(): void {
  state.claim = { running: false, steps: freshSteps(), proved: undefined, result: undefined, error: "" };
  void randomCredential();
}

async function startClaim(): Promise<void> {
  const cred = credentialOf(state.selected.family);
  // Só com a credencial conferida como livre, a mesma que a página mostra.
  if (!cred || state.claim.running || state.selected.checking || state.selected.spent !== false) return;
  // Um número digitado há menos de 300 ms ainda não foi conferido: espera a conferência.
  const typed = Number((document.getElementById("cred-input") as HTMLInputElement | null)?.value);
  if (typed && typed !== cred.family) return;
  state.claim = { running: true, steps: freshSteps(), proved: undefined, result: undefined, error: "" };
  render();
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
        state.claim.steps[e.id] = { status: e.status, detail: e.detail };
        if (e.status === "running") announce(`${t(`step.${e.id}` as Key)}…`);
        render();
      },
    });
    state.claim.proved = result;
    state.claim.result = result;
    state.selected.spent = true;
    state.attacks.results.replay = { running: false };
    announce(t("claim.done", { amount: money(result.balanceAfter - result.balanceBefore, lang()), total: state.credentials.list.length }));
    void loadPanel();
  } catch (e) {
    if (current) state.claim.steps[current] = { status: "error" };
    state.claim.error = errorText(e);
    announce(t("claim.error", { message: state.claim.error }));
  } finally {
    state.claim.running = false;
    render();
  }
}

// ------------------------------------------------ 3. fraudar

/** O pacote já sacado para o replay: o do visitante, se ele sacou; senão, o publicado com o site. */
function spentForReplay(): { pkg: ClaimPackage; hash: string; mine: boolean } | undefined {
  const mine = state.claim.result;
  if (mine) return { pkg: mine.pkg, hash: mine.hash, mine: true };
  const demo = state.attacks.demoSpent;
  return demo ? { ...demo, mine: false } : undefined;
}

async function runAttack(id: AttackId): Promise<void> {
  const r = state.attacks.results;
  r[id] = { running: true };
  announce(t("attacks.running"));
  render();
  try {
    let outcome: AttackOutcome;
    if (id === "replay") {
      const spent = spentForReplay();
      if (!spent) throw new Error(t("attacks.needValid"));
      outcome = await replay(spent.pkg);
    } else {
      const valid = state.attacks.valid;
      if (!valid) throw new Error(t("attacks.needValid"));
      outcome = id === "swap" ? await swapRecipient(valid.pkg) : await tamperedProof(valid.pkg);
    }
    r[id] = { running: false, outcome };
    announce(outcome.attack.accepted ? t("attacks.accepted") : t("attacks.rejected", { name: outcome.attack.name, code: outcome.attack.code }));
  } catch (e) {
    r[id] = { running: false, error: errorText(e) };
  }
  render();
}

async function makeValidProof(): Promise<void> {
  const a = state.attacks;
  a.validRunning = true;
  a.validError = "";
  announce(t("attacks.valid.making"));
  render();
  try {
    const cred = await pickFree(state.selected.family);
    if (!cred) throw new Error(t("claim.credential.none"));
    const proved = await proveFor({
      credential: cred,
      aidId: CONTRACTS.aid,
      campaignId: DEMO_CAMPAIGN,
      poseidon: await poseidon(),
      loadCircuit,
    });
    a.valid = { ...proved, family: cred.family };
    a.results.swap = { running: false };
    a.results.forged = { running: false };
    announce(t("attacks.valid.ready", { family: cred.family, seconds: seconds(proved.proved.ms, lang()) }));
  } catch (e) {
    a.validError = errorText(e);
  } finally {
    a.validRunning = false;
    render();
  }
}

function attackResult(s: AttackState, showThief: boolean): Child {
  if (s.running) return h("p", { class: "muted", role: "status" }, t("attacks.running"));
  if (s.error) return h("p", { class: "bad", role: "alert" }, t("attacks.error", { message: s.error }));
  const o = s.outcome;
  if (!o) return null;
  const yesNo = (b: boolean) => t(b ? "attacks.yes" : "attacks.no");
  return h(
    "div",
    { class: `result ${o.attack.accepted ? "bad-box" : "ok-box"}` },
    o.control
      ? h(
          "p",
          {},
          o.control.accepted
            ? t("attacks.control.ok")
            : t("attacks.control.bad", { name: o.control.name, code: o.control.code }),
        )
      : null,
    showThief ? h("p", {}, t("attacks.thief", { address: middle(o.target, 10, 6) })) : null,
    o.attack.accepted
      ? h("p", { class: "bad" }, mark(false), t("attacks.accepted"))
      : h("p", { class: "verdict" }, mark(true), t("attacks.rejected", { name: o.attack.name, code: o.attack.code })),
    h(
      "p",
      { class: "note" },
      t("attacks.unchanged", {
        before: yesNo(o.before.spent),
        after: yesNo(o.after.spent),
        balance: money(o.after.balance, lang()),
      }),
    ),
  );
}

function attackCard(id: AttackId, title: Key, what: Key, why: Key, extra: Child, enabled: boolean): HTMLElement {
  const s = state.attacks.results[id];
  return h(
    "article",
    { class: "card attack", "aria-labelledby": `atk-${id}-title` },
    h("h3", { id: `atk-${id}-title` }, t(title)),
    h("p", {}, t(what)),
    extra,
    h(
      "div",
      { class: "row" },
      h(
        "button",
        { id: `atk-${id}`, type: "button", class: "btn secondary", disabled: !enabled || s.running, onclick: () => void runAttack(id) },
        s.running ? t("attacks.running") : t("attacks.try"),
      ),
    ),
    attackResult(s, id === "swap"),
    s.outcome && !s.outcome.attack.accepted ? h("p", { class: "why" }, t(why)) : null,
  );
}

function attacksSection(): HTMLElement {
  const a = state.attacks;
  const spent = spentForReplay();
  const replaySource = spent
    ? h(
        "p",
        { class: "note" },
        spent.mine
          ? t("attacks.replay.source.mine")
          : t("attacks.replay.source.demo", { campaign: DEMO_CAMPAIGN, hash: spent.hash.slice(0, 8) }),
        " ",
        ext(txLink(spent.hash), mono(middle(spent.hash, 8, 4), spent.hash)),
      )
    : null;

  const validCard = h(
    "article",
    { class: "card valid", "aria-labelledby": "atk-valid-title" },
    h("h3", { id: "atk-valid-title" }, t("attacks.valid.title")),
    h("p", {}, t("attacks.valid.what")),
    h(
      "div",
      { class: "row" },
      h(
        "button",
        {
          id: "atk-valid",
          type: "button",
          class: "btn secondary",
          disabled: a.validRunning || state.credentials.status !== "ready",
          onclick: () => void makeValidProof(),
        },
        a.validRunning ? t("attacks.valid.making") : t("attacks.valid.make"),
      ),
    ),
    a.validError ? h("p", { class: "bad", role: "alert" }, a.validError) : null,
    a.valid
      ? h(
          "p",
          { class: "ok", role: "status" },
          mark(true),
          t("attacks.valid.ready", { family: a.valid.family, seconds: seconds(a.valid.proved.ms, lang()) }),
        )
      : null,
  );

  const failed = h(
    "article",
    { class: "card failed", "aria-labelledby": "atk-failed-title" },
    h("h3", { id: "atk-failed-title" }, t("attacks.failed.title")),
    h("p", {}, t("attacks.failed.text")),
    h(
      "ul",
      {},
      ...FAILED_TXS.map((x) =>
        h("li", {}, ext(txLink(x.hash), mono(middle(x.hash, 8, 4), x.hash)), ` (${t(`attacks.failed.${x.origin}` as Key)})`),
      ),
    ),
    h("p", {}, ext(repoFile("docs/DEMO_TXS.md"), t("attacks.failed.more"))),
  );

  return h(
    "section",
    { id: "fraudar", class: "section wrap", "aria-labelledby": "fraudar-title" },
    h("h2", { id: "fraudar-title" }, t("attacks.title")),
    h("p", { class: "lead" }, t("attacks.lead")),
    h(
      "div",
      { class: "cards" },
      attackCard("replay", "attacks.replay.title", "attacks.replay.what", "attacks.replay.why", replaySource, !!spent),
      validCard,
      attackCard("swap", "attacks.swap.title", "attacks.swap.what", "attacks.swap.why", a.valid ? null : h("p", { class: "note" }, t("attacks.needValid")), !!a.valid),
      attackCard("forged", "attacks.forged.title", "attacks.forged.what", "attacks.forged.why", a.valid ? null : h("p", { class: "note" }, t("attacks.needValid")), !!a.valid),
      failed,
    ),
  );
}

// ------------------------------------------------ arquivos e rodapé

function filesSection(): HTMLElement {
  const l = lang();
  return h(
    "section",
    { class: "section wrap files", "aria-labelledby": "files-title" },
    h(
      "details",
      {},
      h("summary", { id: "files-title" }, t("files.title")),
      h("p", {}, t("files.text"), " ", ext(repoFile("docs/THREAT_MODEL.md"), t("footer.threat"))),
      h(
        "ul",
        {},
        ...(Object.keys(__ZK_FILES__) as ZkName[]).map((name) => {
          const f = __ZK_FILES__[name];
          return h(
            "li",
            {},
            mono(name),
            ` (${megabytes(f.bytes, l)} MB, ${f.source}) sha256 `,
            mono(middle(f.sha256, 12, 8), f.sha256),
            fileStatus[name] ? h("span", { class: "ok" }, " ✓") : null,
          );
        }),
      ),
    ),
  );
}

function footer(): HTMLElement {
  return h(
    "footer",
    { class: "site-footer" },
    h(
      "div",
      { class: "wrap" },
      h(
        "p",
        { class: "links" },
        ext(REPO_URL, t("footer.repo")),
        ext(VIDEO_URL, t("footer.video")),
        ext(repoFile("docs/THREAT_MODEL.md"), t("footer.threat")),
        ext(repoFile("docs/DEMO_TXS.md"), t("footer.txs")),
      ),
      h("p", { class: "muted" }, t("footer.note")),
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
  render();
}

async function loadCredentials(): Promise<void> {
  try {
    const [credsRes, spentRes] = await Promise.all([
      fetch(`${BASE}demo/${DEMO_CREDENTIALS_FILE}`),
      fetch(`${BASE}demo/${SPENT_PACKAGE_FILE}`),
    ]);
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
  render();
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
void loadPanel();
void loadCredentials();

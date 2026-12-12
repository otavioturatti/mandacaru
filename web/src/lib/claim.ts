// O saque no site, do lado da família e do relayer. Repete o que os scripts fazem
// (scripts/lib/make-claim.ts e scripts/relayer/submit.ts), com as mesmas funções puras
// de scripts/lib/shared/, mas com a prova gerada no navegador e sem nada em disco.
import { Keypair } from "@stellar/stellar-sdk";
import type { CampaignStatsV3 } from "../../../scripts/lib/aid-types.ts";
import { claimPackage, type ClaimPackage, type FamilySecrets } from "../../../scripts/lib/shared/claim.ts";
import { CodedError } from "../../../scripts/lib/shared/coded-error.ts";
import { recipientHashOf, scopeOf } from "../../../scripts/lib/shared/encoding.ts";
import type { Poseidon } from "../../../scripts/lib/shared/poseidon.ts";
import {
  claimInputV3,
  criteriaHashWith,
  fitsCriteria,
  leafWith,
  type ClaimInputV3,
  type Criteria,
  type FamilyAttributes,
} from "../../../scripts/lib/shared/registry.ts";
import { buildTreeWith } from "../../../scripts/lib/shared/tree.ts";
import { balanceOf, campaignStats, leavesOf, secondOpinion, submitClaim, throwawayRelayer } from "./chain.ts";
import type { Credential } from "./credentials.ts";
import { proveClaim, witnessRefusal, type ProvedClaim, type WitnessRefusal } from "./zk.ts";

/** O nullifier da credencial nesta campanha: Poseidon255(nullifierKey, escopo). */
export async function nullifierOf(
  poseidon: Poseidon,
  aidId: string,
  campaignId: number,
  nullifierKey: bigint,
): Promise<bigint> {
  return poseidon.poseidon2(nullifierKey, scopeOf(aidId, campaignId));
}

/** Os critérios como o contrato os gravou na abertura (a ordem dos municípios muda o hash). */
export function criteriaOf(stats: Pick<CampaignStatsV3, "municipios" | "renda_max">): Criteria {
  return { municipios: stats.municipios.map(Number), rendaMax: Number(stats.renda_max) };
}

/** Por que uma família não se encaixa: município fora da lista ou renda acima do limite. */
export type Mismatch = "municipio" | "renda";

/** A conferência que o navegador faz antes de provar; `undefined` se a família se encaixa. */
export function mismatchOf(a: FamilyAttributes, criteria: Criteria): Mismatch | undefined {
  if (!criteria.municipios.includes(a.municipio)) return "municipio";
  if (a.renda > criteria.rendaMax) return "renda";
  return undefined;
}

/** Tudo o que a prova precisa, calculado a partir do cadastro publicado, da campanha e da credencial. */
export type ClaimPlan = {
  /** A folha da família, recalculada: P2(P2(nullifierKey, secret), P2(município, renda)). */
  leaf: bigint;
  leafIndex: number;
  /** Folhas na raiz da campanha (o cadastro quando ela abriu). */
  enrolled: number;
  /** Folhas publicadas hoje no cadastro. */
  registry: number;
  root: bigint;
  criteria: Criteria;
  criteriaHash: bigint;
  /** A família se encaixa nos critérios (o circuito só prova se sim). */
  fits: boolean;
  scope: bigint;
  nullifierHash: bigint;
  recipientHash: bigint;
  input: ClaimInputV3;
};

/**
 * O lado da família antes da prova, como o makeClaim dos scripts: recalcula a própria
 * folha, acha a folha entre as `enrolled` primeiras do cadastro publicado (o cadastro
 * quando a campanha abriu), monta a árvore, confere a raiz e o hash dos critérios com os
 * do contrato e monta as entradas do circuito para pagar `recipient`. Não confere se a
 * família se encaixa nos critérios: quem decide é o circuito.
 */
export async function planClaim(opts: {
  poseidon: Poseidon;
  aidId: string;
  campaignId: number;
  credential: FamilySecrets & FamilyAttributes;
  leaves: bigint[];
  stats: Pick<CampaignStatsV3, "enrolled" | "root" | "municipios" | "renda_max" | "criteria_hash">;
  recipient: string;
}): Promise<ClaimPlan> {
  const hash2 = opts.poseidon.poseidon2;
  const commitment = await hash2(opts.credential.nullifierKey, opts.credential.secret);
  const leaf = await leafWith(hash2, commitment, opts.credential);
  const enrolled = Number(opts.stats.enrolled);
  const atOpening = opts.leaves.slice(0, enrolled);
  if (atOpening.length !== enrolled) {
    throw new CodedError(
      "leavesShort",
      `a campanha registra ${enrolled} folhas na abertura, mas só ${opts.leaves.length} estão publicadas`,
      { enrolled, published: opts.leaves.length },
    );
  }
  const leafIndex = atOpening.indexOf(leaf);
  if (leafIndex < 0) {
    throw opts.leaves.includes(leaf)
      ? new CodedError(
          "lateCredential",
          `a credencial foi cadastrada depois da abertura da campanha ${opts.campaignId}: não está na raiz dela`,
          { campaign: opts.campaignId },
        )
      : new CodedError("notEnrolled", "a credencial não está no cadastro publicado");
  }
  const tree = await buildTreeWith(hash2, atOpening);
  if (tree.root !== BigInt(opts.stats.root)) {
    throw new CodedError("rootMismatch", "a raiz da campanha não é a das folhas publicadas até a abertura");
  }
  const criteria = criteriaOf(opts.stats);
  const criteriaHash = await criteriaHashWith(hash2, criteria);
  if (criteriaHash !== BigInt(opts.stats.criteria_hash)) {
    throw new CodedError("criteriaMismatch", "o hash dos critérios gravado não é o dos municípios e da renda máxima publicados");
  }
  const scope = scopeOf(opts.aidId, opts.campaignId);
  const nullifierHash = await hash2(opts.credential.nullifierKey, scope);
  const recipientHash = recipientHashOf(opts.recipient);
  return {
    leaf,
    leafIndex,
    enrolled,
    registry: opts.leaves.length,
    root: tree.root,
    criteria,
    criteriaHash,
    fits: fitsCriteria(opts.credential, criteria),
    scope,
    nullifierHash,
    recipientHash,
    input: claimInputV3({
      family: opts.credential,
      path: tree.path(leafIndex),
      root: tree.root,
      scope,
      recipientHash,
      criteria,
      criteriaHash,
    }),
  };
}

/** Os arquivos do circuito claim: main.wasm (witness) e circuit_final.zkey (chave de prova). */
export type CircuitFiles = { wasm: Uint8Array; zkey: Uint8Array };

/**
 * Os 17 nós do caminho, da folha até a raiz: em cada nível, o hash do nó
 * com o irmão, na ordem que o bit do índice manda (a mesma convenção do circuito e da
 * árvore dos scripts). O último é a raiz que a prova afirma.
 */
export async function climb(hash2: Poseidon["poseidon2"], leaf: bigint, siblings: bigint[], index: number): Promise<bigint[]> {
  const nodes = [leaf];
  for (let i = 0; i < siblings.length; i++) {
    const node = nodes[i];
    nodes.push((index >> i) & 1 ? await hash2(siblings[i], node) : await hash2(node, siblings[i]));
  }
  return nodes;
}

/**
 * Os passos do saque. Os quatro primeiros são comuns; depois, o saque de verdade segue por
 * "relayer", "submit" e "balance", e o modo de reserva (lib/reserve.ts) por "verify" (o
 * verifier, em simulação) e "aidSim" (o claim no aid, em simulação).
 */
export type StepId = "wallet" | "tree" | "circuit" | "prove" | "relayer" | "submit" | "balance" | "verify" | "aidSim";
export type StepEvent = {
  id: StepId;
  status: "running" | "done";
  detail?: Record<string, string | number>;
  /**
   * No fim do passo "wallet": a carteira nova. A chave secreta fica só na memória desta
   * página; o site a mostra só se o visitante pedir (é uma carteira de teste).
   */
  wallet?: Keypair;
  /** No fim do passo "tree": o plano (folha, caminho, raiz), que fica só no navegador. */
  plan?: ClaimPlan;
  /** No fim do passo "prove": o pacote que vai para o relayer. */
  pkg?: ClaimPackage;
};

export type ProvedPackage = {
  plan: ClaimPlan;
  /** A carteira nova: a chave secreta fica só na memória desta página (e na tela, se o visitante pedir). */
  wallet: Keypair;
  proved: ProvedClaim;
  /** O que vai para o relayer: campanha, destinatário, nullifier e prova. Nenhum segredo. */
  pkg: ClaimPackage;
};

type PlanOptions = { credential: Credential; aidId: string; campaignId: number; poseidon: Poseidon };

/** Lê o cadastro e a campanha na rede e monta o plano da prova para pagar `recipient`. */
async function planFromChain(opts: PlanOptions, recipient: string): Promise<ClaimPlan> {
  const [leaves, stats] = await Promise.all([leavesOf(), campaignStats(opts.campaignId)]);
  if (!stats) throw new CodedError("campaignMissing", `a campanha ${opts.campaignId} não existe`, { campaign: opts.campaignId });
  return planClaim({ ...opts, leaves, stats, recipient });
}

/** O circuito não deixou provar: onde recusou e quanto tempo levou o witness. */
export type IneligibleAttempt = { plan: ClaimPlan; refusal: WitnessRefusal; ms: number };

/**
 * A família de fora da regra tenta sacar: o navegador monta as entradas verdadeiras (a
 * folha dela está no cadastro, mas o município ou a renda não cumprem os critérios) e
 * pede a prova. O witness falha numa restrição do circuito e não sai prova nenhuma, então
 * não há o que enviar. Se o circuito gerasse uma prova, isso seria um erro grave.
 */
export async function tryIneligible(opts: PlanOptions & { loadCircuit: () => Promise<CircuitFiles> }): Promise<IneligibleAttempt> {
  const plan = await planFromChain(opts, Keypair.random().publicKey());
  if (plan.fits) throw new CodedError("credentialFits", "esta credencial se encaixa nas regras da campanha");
  const circuit = await opts.loadCircuit();
  const started = performance.now();
  try {
    await proveClaim(plan.input, plan, circuit.wasm, circuit.zkey);
  } catch (e) {
    const refusal = witnessRefusal(e);
    if (refusal) return { plan, refusal, ms: performance.now() - started };
    throw e;
  }
  throw new CodedError("ineligibleProved", "o circuito gerou uma prova para uma família de fora da regra");
}

/** Carteira nova, lista publicada, árvore e prova: o pacote que a família entrega ao relayer. */
export async function proveFor(opts: {
  credential: Credential;
  aidId: string;
  campaignId: number;
  poseidon: Poseidon;
  loadCircuit: () => Promise<CircuitFiles>;
  onStep?: (e: StepEvent) => void;
}): Promise<ProvedPackage> {
  const step = opts.onStep ?? (() => {});

  // Carteira nova: nunca apareceu na rede, não tem ligação com a família.
  step({ id: "wallet", status: "running" });
  const wallet = Keypair.random();
  step({ id: "wallet", status: "done", detail: { address: wallet.publicKey() }, wallet });

  // A árvore e os critérios vêm da rede (cadastro e campanha publicados), como no makeClaim.
  // A raiz e o criteria_hash da campanha são conferidos também numa segunda RPC, de outro
  // provedor; se ela discordar, nada é provado.
  step({ id: "tree", status: "running" });
  const plan = await planFromChain(opts, wallet.publicKey());
  const second = await secondOpinion(opts.campaignId, { root: plan.root, criteriaHash: plan.criteriaHash });
  step({
    id: "tree",
    status: "done",
    detail: { position: plan.leafIndex + 1, enrolled: plan.enrolled, second: second.status },
    plan,
  });

  step({ id: "circuit", status: "running" });
  const circuit = await opts.loadCircuit();
  step({ id: "circuit", status: "done", detail: { bytes: circuit.wasm.length + circuit.zkey.length } });

  step({ id: "prove", status: "running" });
  const proved = await proveClaim(plan.input, plan, circuit.wasm, circuit.zkey);
  const pkg = claimPackage({
    campaignId: opts.campaignId,
    recipient: wallet.publicKey(),
    nullifierHash: plan.nullifierHash,
    proof: proved.bytes,
  });
  step({ id: "prove", status: "done", detail: { ms: Math.round(proved.ms) }, pkg });
  return { plan, wallet, proved, pkg };
}

export type ClaimResult = ProvedPackage & {
  relayer: string;
  hash: string;
  balanceBefore: bigint;
  balanceAfter: bigint;
};

/** O saque inteiro: prova no navegador, conta descartável do relayer, envio e saldo da carteira nova. */
export async function runClaim(opts: Parameters<typeof proveFor>[0] & { relayer?: () => Promise<Keypair> }): Promise<ClaimResult> {
  const step = opts.onStep ?? (() => {});
  const proved = await proveFor(opts);

  step({ id: "relayer", status: "running" });
  const relayer = await (opts.relayer ?? throwawayRelayer)();
  step({ id: "relayer", status: "done", detail: { address: relayer.publicKey() } });

  step({ id: "submit", status: "running" });
  const balanceBefore = await balanceOf(proved.pkg.recipient);
  const hash = await submitClaim(proved.pkg, relayer);
  step({ id: "submit", status: "done", detail: { hash } });

  step({ id: "balance", status: "running" });
  const balanceAfter = await balanceOf(proved.pkg.recipient);
  step({ id: "balance", status: "done", detail: { balance: balanceAfter.toString() } });

  return { ...proved, relayer: relayer.publicKey(), hash, balanceBefore, balanceAfter };
}

// O saque no site, do lado da família e do relayer. Repete o que os scripts fazem
// (scripts/lib/make-claim.ts e scripts/relayer/submit.ts), com as mesmas funções puras
// de scripts/lib/shared/, mas com a prova gerada no navegador e sem nada em disco.
import { Keypair } from "@stellar/stellar-sdk";
import {
  claimInput,
  claimPackage,
  type ClaimInput,
  type ClaimPackage,
  type FamilySecrets,
} from "../../../scripts/lib/shared/claim.ts";
import { recipientHashOf, scopeOf } from "../../../scripts/lib/shared/encoding.ts";
import type { Poseidon } from "../../../scripts/lib/shared/poseidon.ts";
import { buildTreeWith } from "../../../scripts/lib/shared/tree.ts";
import { balanceOf, campaignStats, commitmentsOf, submitClaim, throwawayRelayer } from "./chain.ts";
import type { Credential } from "./credentials.ts";
import { proveClaim, type ProvedClaim } from "./zk.ts";

/** O nullifier da credencial nesta campanha: Poseidon255(nullifierKey, escopo). */
export async function nullifierOf(
  poseidon: Poseidon,
  aidId: string,
  campaignId: number,
  nullifierKey: bigint,
): Promise<bigint> {
  return poseidon.poseidon2(nullifierKey, scopeOf(aidId, campaignId));
}

/** Tudo o que a prova precisa, calculado a partir da lista publicada e da credencial. */
export type ClaimPlan = {
  leafIndex: number;
  enrolled: number;
  root: bigint;
  scope: bigint;
  nullifierHash: bigint;
  recipientHash: bigint;
  input: ClaimInput;
};

/**
 * O lado da família antes da prova, como o makeClaim dos scripts: acha a folha da
 * credencial na lista publicada, monta a árvore, confere a raiz com a do contrato e
 * monta as entradas do circuito para pagar `recipient`.
 */
export async function planClaim(opts: {
  poseidon: Poseidon;
  aidId: string;
  campaignId: number;
  credential: FamilySecrets & { commitment: bigint };
  commitments: bigint[];
  onChainRoot: bigint;
  recipient: string;
}): Promise<ClaimPlan> {
  const leafIndex = opts.commitments.indexOf(opts.credential.commitment);
  if (leafIndex < 0) throw new Error(`a credencial não está cadastrada na campanha ${opts.campaignId}`);
  const tree = await buildTreeWith(opts.poseidon.poseidon2, opts.commitments);
  if (tree.root !== BigInt(opts.onChainRoot)) {
    throw new Error("a raiz on-chain não corresponde aos compromissos publicados");
  }
  const scope = scopeOf(opts.aidId, opts.campaignId);
  const nullifierHash = await opts.poseidon.poseidon2(opts.credential.nullifierKey, scope);
  const recipientHash = recipientHashOf(opts.recipient);
  return {
    leafIndex,
    enrolled: opts.commitments.length,
    root: tree.root,
    scope,
    nullifierHash,
    recipientHash,
    input: claimInput(opts.credential, tree.path(leafIndex), tree.root, scope, recipientHash),
  };
}

/** Os arquivos do circuito claim: main.wasm (witness) e circuit_final.zkey (chave de prova). */
export type CircuitFiles = { wasm: Uint8Array; zkey: Uint8Array };

/**
 * Os 17 nós do caminho, da folha (o compromisso) até a raiz: em cada nível, o hash do nó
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

export type StepId = "wallet" | "tree" | "circuit" | "prove" | "relayer" | "submit" | "balance";
export type StepEvent = {
  id: StepId;
  status: "running" | "done";
  detail?: Record<string, string | number>;
  /** No fim do passo "tree": o plano (folha, caminho, raiz), que fica só no navegador. */
  plan?: ClaimPlan;
  /** No fim do passo "prove": o pacote que vai para o relayer. */
  pkg?: ClaimPackage;
};

export type ProvedPackage = {
  plan: ClaimPlan;
  /** A carteira nova: a chave secreta fica só na memória desta página. */
  wallet: Keypair;
  proved: ProvedClaim;
  /** O que vai para o relayer: campanha, destinatário, nullifier e prova. Nenhum segredo. */
  pkg: ClaimPackage;
};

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
  step({ id: "wallet", status: "done", detail: { address: wallet.publicKey() } });

  // A árvore vem da rede (compromissos publicados), como no makeClaim.
  step({ id: "tree", status: "running" });
  const [commitments, stats] = await Promise.all([commitmentsOf(opts.campaignId), campaignStats(opts.campaignId)]);
  if (!stats) throw new Error(`a campanha ${opts.campaignId} não existe`);
  const plan = await planClaim({
    poseidon: opts.poseidon,
    aidId: opts.aidId,
    campaignId: opts.campaignId,
    credential: opts.credential,
    commitments,
    onChainRoot: stats.root,
    recipient: wallet.publicKey(),
  });
  step({ id: "tree", status: "done", detail: { position: plan.leafIndex + 1, enrolled: plan.enrolled }, plan });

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

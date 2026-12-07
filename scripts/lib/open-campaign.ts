import { buildTree } from "./tree.ts";

export type OpenArgs = { campaign_id: number; amount: bigint; claim_until: bigint };

const hex16 = (x: bigint) => x.toString(16).padStart(64, "0").slice(0, 16);

/**
 * Abre a campanha só se a raiz que o contrato vai gravar for a da árvore das famílias.
 * Primeiro simula o `open_campaign` (nada é enviado) e compara; se divergir, para ali:
 * com a raiz errada, nenhuma família conseguiria provar e a campanha ficaria aberta sem
 * saque possível. Os argumentos da simulação e do envio são os mesmos.
 */
export async function openCampaignChecked(
  args: OpenArgs,
  expectedRoot: bigint,
  simulate: (args: OpenArgs) => Promise<bigint>,
  send: (args: OpenArgs) => Promise<{ result: bigint; hash: string }>,
): Promise<{ root: bigint; hash: string }> {
  const simulated = BigInt(await simulate(args));
  if (simulated !== expectedRoot) {
    throw new Error(
      `a raiz que o contrato calcularia (${hex16(simulated)}...) não é a da árvore das famílias ` +
        `(${hex16(expectedRoot)}...); nada foi enviado`,
    );
  }
  const { result, hash } = await send(args);
  if (BigInt(result) !== expectedRoot) {
    throw new Error(
      `a campanha já foi aberta (${hash}), mas com a raiz ${hex16(BigInt(result))}..., ` +
        `diferente da simulada (${hex16(expectedRoot)}...)`,
    );
  }
  return { root: expectedRoot, hash };
}

/** A raiz gravada é a da árvore destes compromissos, nesta ordem? (retomada do setup) */
export async function rootMatchesCommitments(root: bigint, commitments: bigint[]): Promise<boolean> {
  return BigInt(root) === (await buildTree(commitments)).root;
}

/**
 * A lista publicada é a das famílias salvas em .secrets/, completa e na mesma ordem?
 * (retomada do setup, com a campanha já aberta)
 */
export function sameCommitments(saved: bigint[], onChain: bigint[]): boolean {
  return saved.length === onChain.length && saved.every((c, i) => c === onChain[i]);
}

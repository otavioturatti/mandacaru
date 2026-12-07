import { chmodSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Keypair } from "@stellar/stellar-sdk";
import type { CampaignStats } from "./aid-types.ts";
import { readClaimPackage, writeClaimPackage, type ClaimPackage } from "./claim-package.ts";
import { writeClaimInput } from "./claim-input.ts";
import { loadFamilies } from "./family.ts";
import { recipientHashOf, scopeOf } from "./field.ts";
import { poseidon2 } from "./poseidon.ts";
import { proofBytes, proveClaim } from "./proof.ts";
import { withSecretDir } from "./secret-dir.ts";
import { commitmentsOf } from "./commitments.ts";
import { clientFor, contractId, read } from "./stellar.ts";
import { buildTree } from "./tree.ts";

/**
 * O que a família faz no celular dela: confere a árvore publicada on-chain,
 * cria uma carteira nova (se não vier um destinatário), gera a prova pelo
 * Caatinga e grava o pacote para o relayer.
 *
 * Ela só lê da rede o que é igual para todas as famílias (a lista e os totais da
 * campanha). Não pergunta se o próprio nullifier já foi gasto: quem opera o RPC
 * veria o nullifier e o IP, e depois o mesmo nullifier no saque. Se ela já sacou,
 * o contrato recusa quando o relayer envia, e nada é pago: AlreadyClaimed (#7) com a
 * campanha aberta, no prazo, com saldo e com vagas; senão, um erro anterior (#2, #15,
 * #16 ou #17).
 */
export async function makeClaim(opts: { campaignId: number; family: number; recipient?: string }): Promise<{
  file: string;
  pkg: ClaimPackage;
  seconds: number;
}> {
  const families = loadFamilies(opts.campaignId);
  if (opts.family < 1 || opts.family > families.length) {
    throw new Error(`use --family entre 1 e ${families.length}`);
  }
  const family = families[opts.family - 1];

  // A árvore vem da rede (compromissos publicados), não de arquivo local.
  const aidId = contractId("aid");
  const aid = await clientFor("aid");
  const commitments = await commitmentsOf(aid, opts.campaignId);
  const stats = await read<CampaignStats>(aid, "stats", { campaign_id: opts.campaignId });
  const index = commitments.indexOf(family.commitment);
  if (index < 0) throw new Error(`a família ${opts.family} não está cadastrada na campanha ${opts.campaignId}`);
  const tree = await buildTree(commitments);
  if (tree.root !== stats.root) throw new Error("a raiz on-chain não corresponde aos compromissos publicados");

  const scope = scopeOf(aidId, opts.campaignId);
  const nullifierHash = await poseidon2(family.nullifierKey, scope);

  // Carteira nova: nunca apareceu na rede, não tem ligação com a família.
  let recipient = opts.recipient;
  if (!recipient) {
    const wallet = Keypair.random();
    recipient = wallet.publicKey();
    const dir = join(process.env.MANDACARU_SECRETS_DIR ?? ".secrets", "wallets");
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const walletFile = join(dir, `${recipient}.json`);
    writeFileSync(walletFile, JSON.stringify({ publicKey: recipient, secret: wallet.secret() }, null, 2) + "\n", {
      mode: 0o600,
    });
    chmodSync(walletFile, 0o600);
  }
  const recipientHash = recipientHashOf(recipient);

  // Sobra de versões antigas, que gravavam o input dentro do repositório.
  rmSync("circuits/claim/input.json", { force: true });

  // O input tem os segredos da família: vive numa pasta 0700 fora do repositório,
  // apagada no fim da prova, inclusive se ela falhar ou o processo levar Ctrl+C.
  const started = Date.now();
  return withSecretDir(async (dir) => {
    const inputPath = join(dir, "input.json");
    writeClaimInput(family, tree.path(index), tree.root, scope, recipientHash, inputPath);
    const { proof, publicSignals } = await proveClaim(inputPath);
    if (BigInt(publicSignals[0]) !== nullifierHash || BigInt(publicSignals[3]) !== recipientHash) {
      throw new Error("os sinais públicos da prova não são os esperados");
    }
    const file = writeClaimPackage({ campaignId: opts.campaignId, recipient, nullifierHash, proof: proofBytes(proof) });
    return { file, pkg: readClaimPackage(file), seconds: (Date.now() - started) / 1000 };
  });
}

import { chmodSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Keypair } from "@stellar/stellar-sdk";
import type { CampaignStatsV3 } from "./aid-types.ts";
import { readClaimPackage, writeClaimPackage, type ClaimPackage } from "./claim-package.ts";
import { recipientHashOf, scopeOf } from "./field.ts";
import { criteriaHashOf, proveRegistryClaim, type RegistryFamily } from "./registry.ts";
import { leavesOf, registryFamily } from "./registry-store.ts";
import { clientFor, contractId, read } from "./stellar.ts";
import { buildTree } from "./tree.ts";

/**
 * O que a família faz no celular dela (v3): lê o cadastro e a campanha publicados, monta a
 * árvore do cadastro como estava na abertura da campanha (as `enrolled` primeiras folhas),
 * confere a raiz e o hash dos critérios gravados, cria uma carteira nova (se não vier um
 * destinatário), gera a prova pelo Caatinga e grava o pacote para o relayer.
 *
 * Os critérios vêm do `stats` da campanha, na ordem gravada pelo contrato (a ordem dos
 * municípios muda o hash). A prova diz: "minha folha está no cadastro da abertura, meu
 * município está na lista, minha renda está no limite"; não diz qual folha, nem o
 * município, nem a renda.
 *
 * Ela só lê da rede o que é igual para todas as famílias (as folhas e a situação da
 * campanha). Não pergunta se o próprio nullifier já foi gasto: quem opera o RPC veria o
 * nullifier e o IP, e depois o mesmo nullifier no saque. Se ela já sacou, o contrato
 * recusa quando o relayer envia, e nada é pago.
 */
export async function makeClaim(opts: {
  campaignId: number;
  /** Número da família no cadastro salvo em .secrets/registry-v3.json (1 a N). */
  family: number;
  recipient?: string;
  /** Família já carregada (para quem não usa o cadastro salvo, como os testes). */
  familyData?: RegistryFamily;
}): Promise<{ file: string; pkg: ClaimPackage; seconds: number }> {
  const family = opts.familyData ?? registryFamily(opts.family);

  // A árvore vem da rede (folhas publicadas), não de arquivo local.
  const aidId = contractId("aid");
  const aid = await clientFor("aid");
  const leaves = await leavesOf(aid);
  const stats = await read<CampaignStatsV3>(aid, "stats", { campaign_id: opts.campaignId });
  const atOpening = leaves.slice(0, stats.enrolled);
  if (atOpening.length !== stats.enrolled) {
    throw new Error(`a campanha registra ${stats.enrolled} folhas na abertura, mas só ${leaves.length} estão publicadas`);
  }
  const tree = await buildTree(atOpening);
  if (tree.root !== BigInt(stats.root)) throw new Error("a raiz da campanha não é a das folhas publicadas na abertura");
  if (!atOpening.includes(family.leaf)) {
    throw new Error(
      leaves.includes(family.leaf)
        ? `a família ${opts.family} foi cadastrada depois da abertura da campanha ${opts.campaignId}: não está na raiz dela`
        : `a família ${opts.family} não está no cadastro publicado`,
    );
  }
  const criteria = { municipios: stats.municipios.map(Number), rendaMax: Number(stats.renda_max) };
  if ((await criteriaHashOf(criteria)) !== BigInt(stats.criteria_hash)) {
    throw new Error("o hash dos critérios gravado não é o dos municípios e da renda máxima publicados");
  }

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

  // Sobra de versões antigas, que gravavam o input dentro do repositório.
  rmSync("circuits/claim/input.json", { force: true });

  // proveRegistryClaim grava o input (com os segredos) numa pasta 0700 fora do
  // repositório, apagada no fim, e confere os 5 sinais públicos da prova.
  const started = Date.now();
  const proof = await proveRegistryClaim({
    family,
    tree,
    criteria,
    scope: scopeOf(aidId, opts.campaignId),
    recipientHash: recipientHashOf(recipient),
  });
  const file = writeClaimPackage({
    campaignId: opts.campaignId,
    recipient,
    nullifierHash: proof.nullifierHash,
    proof: proof.bytes,
  });
  return { file, pkg: readClaimPackage(file), seconds: (Date.now() - started) / 1000 };
}

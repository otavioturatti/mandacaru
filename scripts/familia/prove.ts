// Família: gera uma carteira nova, monta a prova de que é uma das famílias
// cadastradas (sem dizer qual) e grava o pacote que vai para o relayer.
//
//   npm run familia:prove -- --family 7 [--campaign 1] [--recipient G...]
import { chmodSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Keypair } from "@stellar/stellar-sdk";
import type { CampaignStats } from "../lib/aid-types.ts";
import { flag, intFlag } from "../lib/args.ts";
import { writeClaimPackage } from "../lib/claim-package.ts";
import { CLAIM, proofBytes, proveClaim } from "../lib/proof.ts";
import { writeClaimInput } from "../lib/claim-input.ts";
import { loadFamilies } from "../lib/family.ts";
import { recipientHashOf, scopeOf } from "../lib/field.ts";
import { poseidon2 } from "../lib/poseidon.ts";
import { clientFor, contractId, read } from "../lib/stellar.ts";
import { buildTree } from "../lib/tree.ts";

const CAMPAIGN = intFlag("campaign", 1);
const N = intFlag("family", 0);
const families = loadFamilies(CAMPAIGN);
if (N < 1 || N > families.length) throw new Error(`use --family entre 1 e ${families.length}`);
const family = families[N - 1];

// A árvore vem da rede (compromissos publicados), não de arquivo local.
const aidId = contractId("aid");
const aid = await clientFor("aid");
const commitments = (await read<bigint[]>(aid, "commitments", { campaign_id: CAMPAIGN })).map(BigInt);
const s = await read<CampaignStats>(aid, "stats", { campaign_id: CAMPAIGN });
const index = commitments.indexOf(family.commitment);
if (index < 0) throw new Error(`a família ${N} não está cadastrada na campanha ${CAMPAIGN}`);
const tree = await buildTree(commitments);
if (tree.root !== s.root) throw new Error("a raiz on-chain não corresponde aos compromissos publicados");

const scope = scopeOf(aidId, CAMPAIGN);
const nullifierHash = await poseidon2(family.nullifierKey, scope);
if (await read<boolean>(aid, "is_spent", { campaign_id: CAMPAIGN, nullifier_hash: nullifierHash })) {
  console.error(`A família ${N} já sacou nesta campanha.`);
  process.exit(1);
}

// Carteira nova: nunca apareceu na rede, não tem ligação com a família.
let recipient = flag("recipient");
if (!recipient) {
  const wallet = Keypair.random();
  recipient = wallet.publicKey();
  const dir = join(process.env.MANDACARU_SECRETS_DIR ?? ".secrets", "wallets");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = join(dir, `${recipient}.json`);
  writeFileSync(file, JSON.stringify({ publicKey: recipient, secret: wallet.secret() }, null, 2) + "\n", { mode: 0o600 });
  chmodSync(file, 0o600);
}
const recipientHash = recipientHashOf(recipient);

const started = Date.now();
writeClaimInput(family, tree.path(index), tree.root, scope, recipientHash, CLAIM.inputPath);
try {
  const { proof, publicSignals } = await proveClaim();
  if (BigInt(publicSignals[0]) !== nullifierHash || BigInt(publicSignals[3]) !== recipientHash) {
    throw new Error("os sinais públicos da prova não são os esperados");
  }
  const file = writeClaimPackage({ campaignId: CAMPAIGN, recipient, nullifierHash, proof: proofBytes(proof) });
  console.log(`✓ Prova gerada em ${((Date.now() - started) / 1000).toFixed(1)} s`);
  console.log(`  destinatário (carteira nova): ${recipient}`);
  console.log(`  nullifier desta campanha:     ${nullifierHash.toString(16).padStart(64, "0").slice(0, 16)}...`);
  console.log(`  pacote para o relayer:        ${file}`);
} finally {
  // O input.json tem os segredos da família: não fica no disco depois da prova.
  rmSync(CLAIM.inputPath, { force: true });
}

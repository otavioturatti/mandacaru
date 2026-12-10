// Transação FAILED registrada no ledger: simula um saque válido (a rede devolve
// recursos e taxa), monta a mesma transação com uma prova forjada (pontos válidos
// da curva, mas que não satisfazem a equação do Groth16) e envia sem nova
// simulação. A rede aceita a transação, o verifier devolve false, o aid recusa
// com InvalidProof (#8) e a transação entra no ledger como FAILED. O nullifier
// continua livre.
//
//   npm run attack:failed-tx -- [--campaign 1] [--family N]
import { intFlag } from "../lib/args.ts";
import { claimArgs } from "../lib/claim-package.ts";
import { makeClaim } from "../lib/make-claim.ts";
import { clientFor, read, txLink } from "../lib/stellar.ts";
import { forged, sendWithoutSimulation, snapshot, unclaimedFamily } from "./common.ts";

// Sem --family, uma família que ainda pode sacar na campanha (a prova de controle tem de valer).
const campaignId = intFlag("campaign", 1);
const family = intFlag("family", 0) || (await unclaimedFamily(campaignId, 1));
const { pkg } = await makeClaim({ campaignId, family });
const valid = claimArgs(pkg);
console.log(`antes:  ${await snapshot(valid)}`);

const { hash, status, operation, codes } = await sendWithoutSimulation(valid, forged(valid));
console.log(`status no ledger: ${status}  ${txLink(hash)}`);
console.log(`resultado da operação: ${operation}`);
console.log(`erros nos eventos de diagnóstico: ${codes.join(", ")}`);
console.log(`depois: ${await snapshot(valid)}`);

const aid = await clientFor("aid");
const stillFree = !(await read<boolean>(aid, "is_spent", { campaign_id: valid.campaign_id, nullifier_hash: valid.nullifier_hash }));
if (status !== "FAILED" || !codes.includes("contrato #8") || !stillFree) {
  console.error(`✗ esperado FAILED com o erro #8 do aid e o nullifier livre; veio ${status}, ${codes.join(", ")}, livre=${stillFree}`);
  process.exit(1);
}
console.log("✓ transação FAILED no ledger com InvalidProof (#8), nada pago, e a família continua podendo sacar");
process.exit(0);

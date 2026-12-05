// Transação FAILED registrada no ledger: simula um saque válido (a rede devolve
// recursos e taxa), monta a mesma transação com um byte da prova trocado e envia
// sem nova simulação. A rede aceita a transação, o contrato recusa na execução,
// e ela entra no ledger como FAILED. O nullifier continua livre.
//
//   npm run attack:failed-tx -- [--family 13] [--campaign 1]
import { intFlag } from "../lib/args.ts";
import { claimArgs } from "../lib/claim-package.ts";
import { makeClaim } from "../lib/make-claim.ts";
import { txLink } from "../lib/stellar.ts";
import { sendWithoutSimulation, snapshot } from "./common.ts";

const { pkg } = await makeClaim({ campaignId: intFlag("campaign", 1), family: intFlag("family", 13) });
const valid = claimArgs(pkg);
console.log(`antes:  ${await snapshot(valid)}`);

const tampered = claimArgs(pkg);
tampered.proof.a[95] ^= 1;
const { hash, status, operation, codes } = await sendWithoutSimulation(valid, tampered);
console.log(`status no ledger: ${status}  ${txLink(hash)}`);
if (status !== "FAILED") {
  console.error("✗ esperado FAILED");
  process.exit(1);
}
console.log(`resultado da operação: ${operation}`);
console.log(`erros nos eventos de diagnóstico: ${codes.join(", ")}`);
console.log(`depois: ${await snapshot(valid)}`);
console.log("✓ transação FAILED no ledger, nada pago, e a família continua podendo sacar");

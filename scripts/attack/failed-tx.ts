// Transação FAILED registrada no ledger: simula um saque válido (a rede devolve
// recursos e taxa), monta a mesma transação com um byte da prova trocado e envia
// sem nova simulação. A rede aceita a transação, o contrato recusa na execução,
// e ela entra no ledger como FAILED. O nullifier continua livre.
//
//   npm run attack:failed-tx -- [--family 13] [--campaign 1]
import { Operation, rpc, TransactionBuilder, xdr, type contract } from "@stellar/stellar-sdk";
import { intFlag } from "../lib/args.ts";
import { claimArgs } from "../lib/claim-package.ts";
import { makeClaim } from "../lib/make-claim.ts";
import { clientFor, contractId, identity, keypairOf, NETWORK, txLink } from "../lib/stellar.ts";
import { snapshot } from "./common.ts";

const relayer = keypairOf(identity("relayer"));
const aid = await clientFor("aid", relayer);
const { pkg } = await makeClaim({ campaignId: intFlag("campaign", 1), family: intFlag("family", 13) });
const valid = claimArgs(pkg);
console.log(`antes:  ${await snapshot(valid)}`);

// 1. Simulação do saque válido.
type Claimable = { claim(a: typeof valid): Promise<contract.AssembledTransaction<unknown>> };
const assembled = await (aid as unknown as Claimable).claim(valid);
const built = assembled.built;
if (!built) throw new Error("a simulação do saque válido não montou a transação");
const sorobanData = built.toEnvelope().v1().tx().ext().sorobanData() as xdr.SorobanTransactionData;
const inclusionFee = (BigInt(built.fee) - BigInt(sorobanData.resourceFee().toString())).toString();

// 2. Mesma transação, um byte da prova trocado, enviada sem simular de novo.
const tampered = claimArgs(pkg);
tampered.proof.a[95] ^= 1;
const server = new rpc.Server(NETWORK.rpcUrl);
const account = await server.getAccount(relayer.publicKey());
const tx = new TransactionBuilder(account, { fee: inclusionFee, networkPassphrase: NETWORK.networkPassphrase })
  .addOperation(
    Operation.invokeContractFunction({
      contract: contractId("aid"),
      function: "claim",
      args: aid.spec.funcArgsToScVals("claim", tampered),
    }),
  )
  .setSorobanData(sorobanData)
  .setTimeout(120)
  .build();
tx.sign(relayer);

const sent = await server.sendTransaction(tx);
if (sent.status !== "PENDING") throw new Error(`a rede não aceitou a transação: ${sent.status}`);
const final = await server.pollTransaction(sent.hash, { attempts: 30 });
console.log(`status no ledger: ${final.status}  ${txLink(sent.hash)}`);
if (final.status !== rpc.Api.GetTransactionStatus.FAILED) {
  console.error("✗ esperado FAILED");
  process.exit(1);
}
const failed = final as rpc.Api.GetFailedTransactionResponse;
const result = failed.resultXdr.result().results()[0];
console.log(`resultado da operação: ${result.tr().invokeHostFunctionResult().switch().name}`);
// Nos eventos de diagnóstico: o verifier recusa o ponto fora da curva e o aid devolve o próprio erro.
const codes = new Set<string>();
for (const ev of failed.diagnosticEventsXdr ?? []) {
  const body = ev.event().body().v0();
  for (const v of [...body.topics(), body.data()]) {
    if (v.switch().name !== "scvError") continue;
    const err = v.error();
    codes.add(err.switch().name === "sceContract" ? `contrato #${err.contractCode()}` : `${err.switch().name}/${err.code().name}`);
  }
}
console.log(`erros nos eventos de diagnóstico: ${[...codes].join(", ")}`);
console.log(`depois: ${await snapshot(valid)}`);
console.log("✓ transação FAILED no ledger, nada pago, e a família continua podendo sacar");

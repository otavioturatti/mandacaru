// Custo de transações Soroban já confirmadas: instruções de CPU, bytes lidos e
// escritos e taxa cobrada, lidos da própria transação no RPC.
//
//   npm run tx:costs -- <hash> [<hash> ...]
import { rpc } from "@stellar/stellar-sdk";
import { NETWORK } from "./lib/stellar.ts";

const server = new rpc.Server(NETWORK.rpcUrl);
// Limite de instruções por transação na testnet: tx_max_instructions, lido com
// `stellar network settings --network testnet` em 7/12/2026.
const LIMIT = 400_000_000;
console.log("hash              status   instruções (% do limite)   leitura/escrita (bytes)   taxa (XLM)");
for (const hash of process.argv.slice(2)) {
  const tx = await server.getTransaction(hash);
  if (tx.status === rpc.Api.GetTransactionStatus.NOT_FOUND) {
    console.log(`${hash.slice(0, 16)}  não encontrada`);
    continue;
  }
  const env = tx.envelopeXdr;
  const v1 = env.switch().name === "envelopeTypeTxFeeBump" ? env.feeBump().tx().innerTx().v1() : env.v1();
  const res = v1.tx().ext().sorobanData().resources();
  const cpu = res.instructions();
  const fee = Number(tx.resultXdr.feeCharged().toString()) / 1e7;
  console.log(
    `${hash.slice(0, 16)}  ${tx.status.padEnd(7)}  ${cpu.toLocaleString("pt-BR").padStart(12)} (${((cpu / LIMIT) * 100).toFixed(1)}%)` +
      `   ${String(res.diskReadBytes()).padStart(7)} / ${String(res.writeBytes()).padStart(7)}` +
      `   ${fee.toFixed(4)}`,
  );
}

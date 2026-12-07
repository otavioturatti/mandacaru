// Custo de transações Soroban já confirmadas, lido da própria transação no RPC:
// instruções de CPU, entradas do footprint (só leitura / leitura e escrita),
// bytes escritos e taxa cobrada.
//
// Não mostra bytes lidos do disco: desde o protocolo 23, as entradas Soroban vivas
// ficam em memória e não contam como leitura de disco, então o campo diskReadBytes
// declarado é 0 nessas transações e não diria nada sobre o tamanho do que foi lido.
//
//   npm run tx:costs -- <hash> [<hash> ...]
import { rpc } from "@stellar/stellar-sdk";
import { NETWORK } from "./lib/stellar.ts";

const server = new rpc.Server(NETWORK.rpcUrl);
// Limites por transação da testnet (`stellar network settings --network testnet` em
// 7/12/2026, salvos em docs/evidencias/v2/limites-testnet.json): tx_max_instructions
// e tx_max_write_bytes.
const LIMIT = 400_000_000;
const WRITE_LIMIT = 132_096;
const n = (x: number) => x.toLocaleString("pt-BR");
console.log("hash              status   instruções (% do limite)   footprint só leitura/escrita   bytes escritos (% do limite)   taxa (XLM)");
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
  const footprint = res.footprint();
  const written = res.writeBytes();
  const fee = Number(tx.resultXdr.feeCharged().toString()) / 1e7;
  console.log(
    `${hash.slice(0, 16)}  ${tx.status.padEnd(7)}  ${n(cpu).padStart(12)} (${((cpu / LIMIT) * 100).toFixed(1)}%)` +
      `         ${String(footprint.readOnly().length).padStart(4)} / ${String(footprint.readWrite().length).padEnd(4)}` +
      `             ${n(written).padStart(6)} (${((written / WRITE_LIMIT) * 100).toFixed(1)}%)` +
      `              ${fee.toFixed(4)}`,
  );
}

// Órgão: renova o TTL (tempo de vida no ledger) dos contratos, do cadastro único e das campanhas.
// Na testnet, entrada persistente que ninguém renova é arquivada; o verifier, por exemplo,
// nasce com o mínimo da rede (cerca de 7 dias) e nenhuma chamada o renova.
//
//   npm run orgao:extend -- [--ledgers 3110000] [--campaigns 10]
//
// --ledgers: até quantos ledgers à frente do atual (o máximo da rede é 3.110.400, cerca de 180 dias).
// --campaigns: procura as campanhas 1..N e renova as que existem (mais a árvore e as páginas do cadastro).
import { readFileSync } from "node:fs";
import { Operation, rpc, SorobanDataBuilder, TransactionBuilder, xdr } from "@stellar/stellar-sdk";
import { intFlag } from "../lib/args.ts";
import type { RegistryStats } from "../lib/aid-types.ts";
import { clientFor, ContractCallError, identity, keypairOf, NETWORK, read, txLink } from "../lib/stellar.ts";
import { labelOf, ledgerKeysToExtend, type Deployed } from "../lib/ttl.ts";

const LEDGERS = intFlag("ledgers", 3_110_000);
const CAMPAIGNS = intFlag("campaigns", 10);
const DAY = 17_280;

const deployed = JSON.parse(readFileSync("caatinga.artifacts.json", "utf8")).networks[NETWORK.name]
  .contracts as Deployed;
const server = new rpc.Server(NETWORK.rpcUrl);
const orgao = keypairOf(identity("orgao"));

const aid = await clientFor("aid");
const campaigns: number[] = [];
for (let id = 1; id <= CAMPAIGNS; id++) {
  try {
    await read(aid, "stats", { campaign_id: id });
    campaigns.push(id);
  } catch (e) {
    if (!(e instanceof ContractCallError && e.errorName === "CampaignNotFound")) throw e;
  }
}
const { enrolled } = await read<RegistryStats>(aid, "registry_stats");
const candidates = ledgerKeysToExtend(deployed, { campaigns, enrolled });
const b64 = (k: xdr.LedgerKey) => k.toXDR("base64");

let latest = 0;
async function ttls(keys: xdr.LedgerKey[]): Promise<Map<string, number>> {
  const res = await server.getLedgerEntries(...keys);
  latest ||= res.latestLedger;
  return new Map(res.entries.map((e) => [b64(e.key), e.liveUntilLedgerSeq ?? 0]));
}

const before = await ttls(candidates);
const keys = candidates.filter((k) => before.has(b64(k)));
const days = (until: number) => ((until - latest) / DAY).toFixed(1);

console.log(`Ledger atual ${latest}. Renovando ${keys.length} entradas até o ledger ${latest + LEDGERS} (cerca de ${(LEDGERS / DAY).toFixed(0)} dias).\n`);
for (const k of keys) console.log(`  antes  ${labelOf(k, deployed).padEnd(28)} vive até ${before.get(b64(k))} (${days(before.get(b64(k))!)} dias)`);

const account = await server.getAccount(orgao.publicKey());
const tx = new TransactionBuilder(account, { fee: "100000", networkPassphrase: NETWORK.networkPassphrase })
  .setSorobanData(new SorobanDataBuilder().setReadOnly(keys).build())
  .addOperation(Operation.extendFootprintTtl({ extendTo: LEDGERS }))
  .setTimeout(120)
  .build();
const prepared = await server.prepareTransaction(tx);
prepared.sign(orgao);
const sent = await server.sendTransaction(prepared);
if (sent.status === "ERROR") throw new Error(`envio recusado: ${sent.errorResult?.toXDR("base64")}`);
const done = await server.pollTransaction(sent.hash, { attempts: 30 });
if (done.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
  throw new Error(`a transação ${sent.hash} terminou com status ${done.status}`);
}
const charged = Number(done.resultXdr.feeCharged().toString()) / 1e7;
console.log(`\n✓ TTL renovado  ${txLink(sent.hash)}  taxa cobrada ${charged} XLM (máxima oferecida ${Number(prepared.fee) / 1e7} XLM)\n`);

const after = await ttls(keys);
let short = 0;
for (const k of keys) {
  const until = after.get(b64(k)) ?? 0;
  const ok = until >= latest + LEDGERS;
  if (!ok) short++;
  console.log(`  ${ok ? "✓" : "✗"} depois ${labelOf(k, deployed).padEnd(28)} vive até ${until} (${days(until)} dias)`);
}
if (short > 0) {
  console.error(`\n✗ ${short} entradas ficaram abaixo do alvo`);
  process.exit(1);
}

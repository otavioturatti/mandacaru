import { readdirSync } from "node:fs";
import { join } from "node:path";
import { Address, nativeToScVal, Operation, rpc, SorobanDataBuilder, TransactionBuilder, xdr, type contract } from "@stellar/stellar-sdk";
import type { CampaignStatsV3 } from "../lib/aid-types.ts";
import { claimArgs, readClaimPackage } from "../lib/claim-package.ts";
import { scopeOf } from "../lib/field.ts";
import { poseidon2 } from "../lib/poseidon.ts";
import { attackFamilyFor, isAttackFamily } from "../lib/demo-v3.ts";
import { fitsCriteria } from "../lib/registry.ts";
import { leavesOf, loadRegistry, registryFamily } from "../lib/registry-store.ts";
import type { ClaimArgs } from "../lib/shared/claim.ts";
import { brl, clientFor, ContractCallError, contractId, identity, keypairOf, NETWORK, read } from "../lib/stellar.ts";

export type { ClaimArgs };
// A prova forjada (C vira A) vive em shared/claim.ts, que o site (web/) também usa.
export { forged } from "../lib/shared/claim.ts";

/** Lê o estado que importa antes e depois de um ataque: nullifier gasto e saldo do destinatário. */
export async function snapshot(args: ClaimArgs): Promise<string> {
  const aid = await clientFor("aid");
  const token = await clientFor("token");
  const spent = await read<boolean>(aid, "is_spent", { campaign_id: args.campaign_id, nullifier_hash: args.nullifier_hash });
  const balance = await read<bigint>(token, "balance", { id: args.recipient });
  return `nullifier gasto: ${spent}, saldo de ${args.recipient.slice(0, 8)}...: ${brl(balance)}`;
}

/** Simula o claim (nada é enviado, nenhuma chave é lida) e devolve o erro do contrato, se houver. */
export async function simulateClaim(args: ClaimArgs): Promise<string | undefined> {
  const aid = await clientFor("aid");
  try {
    await read(aid, "claim", args);
    return undefined;
  } catch (e) {
    if (e instanceof ContractCallError) return e.errorName;
    throw e;
  }
}

/**
 * Confere que o contrato recusa o ataque com o erro esperado; sai com código 1 se não recusar.
 * `watch` é o saque cujo estado é mostrado antes e depois (por padrão, o próprio ataque).
 */
export async function expectRejected(label: string, args: ClaimArgs, expected: string, watch = args): Promise<void> {
  console.log(`antes:  ${await snapshot(watch)}`);
  const error = await simulateClaim(args);
  if (error !== expected) {
    console.error(`✗ ${label}: esperado ${expected}, veio ${error ?? "ACEITO"}`);
    process.exit(1);
  }
  console.log(`✓ ${label}: recusado pelo contrato com ${expected}`);
  console.log(`depois: ${await snapshot(watch)}`);
}

/** Primeiro pacote em .secrets/claims cujo nullifier já foi gasto (um saque que já aconteceu). */
export async function spentPackage(): Promise<ClaimArgs> {
  const dir = join(process.env.MANDACARU_SECRETS_DIR ?? ".secrets", "claims");
  const aid = await clientFor("aid");
  for (const name of readdirSync(dir).sort()) {
    const args = claimArgs(readClaimPackage(join(dir, name)));
    if (await read<boolean>(aid, "is_spent", { campaign_id: args.campaign_id, nullifier_hash: args.nullifier_hash })) {
      return args;
    }
  }
  throw new Error("nenhum saque feito ainda: rode familia:prove e relayer:submit antes");
}

/**
 * Transação FAILED no ledger: simula o saque válido (a rede devolve recursos e
 * taxa), monta a mesma transação com os argumentos adulterados e envia sem
 * simular de novo (`retarget` ajusta o footprint, se os argumentos adulterados
 * tocam outras chaves). A rede aceita, o contrato recusa na execução, e a transação
 * fica registrada como FAILED. Devolve o hash, o status e os erros que aparecem
 * nos eventos de diagnóstico.
 */
export async function sendWithoutSimulation(
  valid: ClaimArgs,
  tampered: ClaimArgs,
  retarget?: (data: xdr.SorobanTransactionData) => xdr.SorobanTransactionData,
): Promise<{ hash: string; status: string; operation: string; codes: string[] }> {
  const relayer = keypairOf(identity("relayer"));
  const aid = await clientFor("aid", relayer);

  type Claimable = { claim(a: ClaimArgs): Promise<contract.AssembledTransaction<unknown>> };
  const built = (await (aid as unknown as Claimable).claim(valid)).built;
  if (!built) throw new Error("a simulação do saque válido não montou a transação");
  const simulated = built.toEnvelope().v1().tx().ext().sorobanData() as xdr.SorobanTransactionData;
  const inclusionFee = (BigInt(built.fee) - BigInt(simulated.resourceFee().toString())).toString();
  const sorobanData = retarget ? retarget(simulated) : simulated;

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
  if (final.status !== rpc.Api.GetTransactionStatus.FAILED) {
    return { hash: sent.hash, status: final.status, operation: "", codes: [] };
  }
  const failed = final as rpc.Api.GetFailedTransactionResponse;
  const operation = failed.resultXdr.result().results()[0].tr().invokeHostFunctionResult().switch().name;
  // Com a prova forjada (pontos válidos), o verifier devolve false e o aid responde #8.
  const codes = new Set<string>();
  for (const ev of failed.diagnosticEventsXdr ?? []) {
    const body = ev.event().body().v0();
    for (const v of [...body.topics(), body.data()]) {
      if (v.switch().name !== "scvError") continue;
      const err = v.error();
      codes.add(err.switch().name === "sceContract" ? `contrato #${err.contractCode()}` : `${err.switch().name}/${err.code().name}`);
    }
  }
  return { hash: sent.hash, status: final.status, operation, codes: [...codes] };
}

/** Chave de dados do aid é a variante `tag` (Campaign, Spent...) com o primeiro campo u32 igual a `id`? */
function aidKeyOf(key: xdr.LedgerKey, aidId: string, tag: string, id: number): xdr.ScVal[] | undefined {
  if (key.switch() !== xdr.LedgerEntryType.contractData()) return undefined;
  const data = key.contractData();
  if (Address.fromScAddress(data.contract()).toString() !== aidId) return undefined;
  const k = data.key();
  if (k.switch() !== xdr.ScValType.scvVec()) return undefined;
  const [sym, first, ...rest] = k.vec()!;
  if (sym.switch() !== xdr.ScValType.scvSymbol() || sym.sym().toString() !== tag) return undefined;
  if (!first || first.switch() !== xdr.ScValType.scvU32() || first.u32() !== id) return undefined;
  return rest;
}

/**
 * Para enviar à campanha `to` um saque simulado na campanha `from`: troca no footprint as
 * chaves Campaign(from) e Spent(from, n) por Campaign(to) e Spent(to, n), as que o claim
 * de `to` lê antes de verificar a prova, e dá 20% de folga em instruções e na taxa de
 * recursos (a campanha `to` pode ter outro tamanho). O resto do footprint fica como estava.
 */
export function retargetCampaign(
  from: number,
  to: number,
): (data: xdr.SorobanTransactionData) => xdr.SorobanTransactionData {
  const aidId = contractId("aid");
  const swap = (key: xdr.LedgerKey): xdr.LedgerKey => {
    for (const tag of ["Campaign", "Spent"]) {
      const rest = aidKeyOf(key, aidId, tag, from);
      if (!rest) continue;
      const data = key.contractData();
      return xdr.LedgerKey.contractData(
        new xdr.LedgerKeyContractData({
          contract: data.contract(),
          key: xdr.ScVal.scvVec([xdr.ScVal.scvSymbol(tag), nativeToScVal(to, { type: "u32" }), ...rest]),
          durability: data.durability(),
        }),
      );
    }
    return key;
  };
  return (data) => {
    const res = data.resources();
    const footprint = res.footprint();
    const swapped = [...footprint.readOnly(), ...footprint.readWrite()].filter((k) => swap(k) !== k).length;
    if (swapped < 2) throw new Error(`o footprint simulado não tem Campaign(${from}) e Spent(${from}, n)`);
    return new SorobanDataBuilder(data)
      .setFootprint(footprint.readOnly().map(swap), footprint.readWrite().map(swap))
      .setResources(Math.ceil(res.instructions() * 1.2), res.diskReadBytes(), res.writeBytes())
      .setResourceFee((BigInt(data.resourceFee().toString()) * 12n) / 10n)
      .build();
  };
}

/**
 * Número (1 a N) de uma família do cadastro salvo que pode sacar na campanha: estava no
 * cadastro na abertura, se encaixa nos critérios e ainda não sacou ali. `skip` pula as
 * primeiras. Pula as famílias reservadas para as fraudes (ATTACK_FAMILIES), que nunca sacam.
 * O nullifier é calculado aqui, com o segredo da família: é o script de ataque ou a demo,
 * não o celular da família.
 */
export async function unclaimedFamily(campaignId: number, skip = 0): Promise<number> {
  const aid = await clientFor("aid");
  const s = await read<CampaignStatsV3>(aid, "stats", { campaign_id: campaignId });
  const leaves = (await leavesOf(aid)).slice(0, s.enrolled);
  const criteria = { municipios: s.municipios.map(Number), rendaMax: Number(s.renda_max) };
  const scope = scopeOf(contractId("aid"), campaignId);
  let seen = 0;
  for (const [i, f] of loadRegistry().entries()) {
    if (isAttackFamily(i + 1) || !leaves.includes(f.leaf) || !fitsCriteria(f, criteria)) continue;
    const nullifier_hash = await poseidon2(f.nullifierKey, scope);
    if (await read<boolean>(aid, "is_spent", { campaign_id: campaignId, nullifier_hash })) continue;
    if (seen++ === skip) return i + 1;
  }
  throw new Error(`não há ${skip + 1} famílias que ainda podem sacar na campanha ${campaignId}`);
}

/**
 * A família reservada para as fraudes na campanha (ATTACK_FAMILIES, scripts/lib/demo-v3.ts).
 * Ela nunca saca, então uma fraude enviada à rede com o nullifier dela não liga carteira
 * nenhuma a um saque. Confere na rede que ela está na raiz da campanha, cumpre os critérios
 * gravados (a prova de controle tem de valer) e não sacou.
 */
export async function attackFamily(campaignId: number): Promise<number> {
  const n = attackFamilyFor(campaignId);
  const aid = await clientFor("aid");
  const s = await read<CampaignStatsV3>(aid, "stats", { campaign_id: campaignId });
  const f = registryFamily(n);
  const leaves = (await leavesOf(aid)).slice(0, s.enrolled);
  const criteria = { municipios: s.municipios.map(Number), rendaMax: Number(s.renda_max) };
  if (!leaves.includes(f.leaf) || !fitsCriteria(f, criteria)) {
    throw new Error(`a família reservada ${n} não consegue provar na campanha ${campaignId}`);
  }
  const nullifier_hash = await poseidon2(f.nullifierKey, scopeOf(contractId("aid"), campaignId));
  if (await read<boolean>(aid, "is_spent", { campaign_id: campaignId, nullifier_hash })) {
    throw new Error(`a família reservada ${n} sacou na campanha ${campaignId}, e ela nunca devia sacar`);
  }
  return n;
}

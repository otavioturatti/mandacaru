import { readdirSync } from "node:fs";
import { join } from "node:path";
import { Operation, rpc, TransactionBuilder, xdr, type contract } from "@stellar/stellar-sdk";
import { claimArgs, readClaimPackage } from "../lib/claim-package.ts";
import { brl, clientFor, ContractCallError, contractId, identity, keypairOf, NETWORK, read } from "../lib/stellar.ts";

export type ClaimArgs = ReturnType<typeof claimArgs>;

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

/**
 * Prova forjada: mesmos pontos de uma prova real, com C trocado por A. Os três
 * continuam pontos válidos da curva (nada de erro de codificação), mas a equação
 * de verificação do Groth16 não fecha, então o verifier devolve false.
 */
export function forged(args: ClaimArgs): ClaimArgs {
  const copy = claimArgsCopy(args);
  copy.proof.c = Buffer.from(copy.proof.a);
  return copy;
}

function claimArgsCopy(args: ClaimArgs): ClaimArgs {
  return {
    ...args,
    proof: { a: Buffer.from(args.proof.a), b: Buffer.from(args.proof.b), c: Buffer.from(args.proof.c) },
  };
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
 * simular de novo. A rede aceita, o contrato recusa na execução, e a transação
 * fica registrada como FAILED. Devolve o hash, o status e os erros que aparecem
 * nos eventos de diagnóstico.
 */
export async function sendWithoutSimulation(
  valid: ClaimArgs,
  tampered: ClaimArgs,
): Promise<{ hash: string; status: string; operation: string; codes: string[] }> {
  const relayer = keypairOf(identity("relayer"));
  const aid = await clientFor("aid", relayer);

  type Claimable = { claim(a: ClaimArgs): Promise<contract.AssembledTransaction<unknown>> };
  const built = (await (aid as unknown as Claimable).claim(valid)).built;
  if (!built) throw new Error("a simulação do saque válido não montou a transação");
  const sorobanData = built.toEnvelope().v1().tx().ext().sorobanData() as xdr.SorobanTransactionData;
  const inclusionFee = (BigInt(built.fee) - BigInt(sorobanData.resourceFee().toString())).toString();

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

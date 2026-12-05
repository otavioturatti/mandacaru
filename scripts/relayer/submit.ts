// Relayer: recebe o pacote da família e envia o saque, pagando a taxa da rede.
// Não precisa de nenhuma assinatura da família nem do destinatário.
//
//   npm run relayer:submit -- .secrets/claims/<arquivo>.json
import { claimArgs, readClaimPackage } from "../lib/claim-package.ts";
import { brl, clientFor, ContractCallError, identity, invoke, keypairOf, read, txLink } from "../lib/stellar.ts";

const file = process.argv[2];
if (!file) throw new Error("uso: npm run relayer:submit -- <pacote.json>");
const args = claimArgs(readClaimPackage(file));

const relayer = keypairOf(identity("relayer"));
const aid = await clientFor("aid", relayer);
const token = await clientFor("token");
const before = await read<bigint>(token, "balance", { id: args.recipient });

try {
  const { hash } = await invoke(aid, "claim", args);
  const after = await read<bigint>(token, "balance", { id: args.recipient });
  const spent = await read<boolean>(aid, "is_spent", {
    campaign_id: args.campaign_id,
    nullifier_hash: args.nullifier_hash,
  });
  console.log(`✓ Saque confirmado  ${txLink(hash)}`);
  console.log(`  enviado pelo relayer ${relayer.publicKey()}`);
  console.log(`  ${args.recipient} recebeu ${brl(after - before)} (saldo ${brl(after)})`);
  console.log(`  nullifier gasto: ${spent}`);
} catch (e) {
  if (e instanceof ContractCallError) {
    console.error(`✗ Recusado pelo contrato: ${e.errorName} (#${e.code}). Nada foi pago.`);
    process.exit(2);
  }
  throw e;
}

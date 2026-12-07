// Demo para o vídeo: um saque anônimo de verdade na testnet e três fraudes
// recusadas pelo contrato, com pausas para narrar. Roda sozinho.
//
//   npm run demo -- [--family 20] [--campaign 1] [--pause 5]
//
// Usa a primeira família, a partir de --family, que ainda não sacou; com 64
// cadastradas, dá para repetir a demo muitas vezes.
import { setTimeout as sleep } from "node:timers/promises";
import { forged, sendWithoutSimulation, simulateClaim } from "./attack/common.ts";
import type { CampaignStats } from "./lib/aid-types.ts";
import { intFlag } from "./lib/args.ts";
import { claimArgs, type ClaimPackage } from "./lib/claim-package.ts";
import { loadFamilies } from "./lib/family.ts";
import { scopeOf } from "./lib/field.ts";
import { makeClaim } from "./lib/make-claim.ts";
import { poseidon2 } from "./lib/poseidon.ts";
import { brl, clientFor, contractId, identity, invoke, keypairOf, read, txLink } from "./lib/stellar.ts";

const CAMPAIGN = intFlag("campaign", 1);
const PAUSE = intFlag("pause", 5) * 1000;

const b = (s: string) => `\x1b[1m${s}\x1b[0m`;
const green = (s: string) => `\x1b[32m${s}\x1b[0m`;
const red = (s: string) => `\x1b[31m${s}\x1b[0m`;
const dim = (s: string) => `\x1b[2m${s}\x1b[0m`;
const short = (g: string) => `${g.slice(0, 8)}...${g.slice(-4)}`;
const pause = (factor = 1) => sleep(PAUSE * factor);

function title(n: string, text: string) {
  console.log(`\n${b(`${n}  ${text}`)}`);
}

const relayer = keypairOf(identity("relayer"));
const aid = await clientFor("aid", relayer);
const token = await clientFor("token");
const balance = (id: string) => read<bigint>(token, "balance", { id });
const stats = () => read<CampaignStats>(aid, "stats", { campaign_id: CAMPAIGN });

/**
 * As duas primeiras famílias, a partir de `from`, que ainda não sacaram (só leituras, nada é enviado).
 * Só a demo faz isso, porque conhece os segredos de todas as famílias sintéticas; o script
 * de uma família de verdade não consulta o próprio nullifier (ver lib/make-claim.ts).
 */
async function twoFreeFamilies(from: number): Promise<[number, number]> {
  const families = loadFamilies(CAMPAIGN);
  const scope = scopeOf(contractId("aid"), CAMPAIGN);
  const free: number[] = [];
  for (let n = from; n <= families.length && free.length < 2; n++) {
    const nullifier_hash = await poseidon2(families[n - 1].nullifierKey, scope);
    if (!(await read<boolean>(aid, "is_spent", { campaign_id: CAMPAIGN, nullifier_hash }))) free.push(n);
  }
  if (free.length < 2) throw new Error(`faltam famílias livres a partir da ${from}; rode com --family menor`);
  return [free[0], free[1]];
}

/** Carteira nova e prova para a família `family`. */
async function claimFor(family: number): Promise<{ family: number; pkg: ClaimPackage; seconds: number }> {
  return { family, ...(await makeClaim({ campaignId: CAMPAIGN, family })) };
}

// ------------------------------------------------------------------ abertura
console.log(b("Mandacaru · auxílio emergencial com saque anônimo · Stellar testnet"));
const before = await stats();
console.log(`Contrato aid ${contractId("aid")}`);
console.log(
  `Campanha ${CAMPAIGN}: ${before.enrolled} famílias cadastradas, ${before.claimed} saques, ` +
    `${brl(before.paid)} pagos, ${brl(before.amount)} por família, saldo ${brl(before.balance)}`,
);
console.log(dim("Na rede há só compromissos (hashes) e a raiz que o próprio contrato calculou. Nenhum nome, nenhum CPF."));
// Antes de qualquer envio: garante duas famílias livres (o saque e a base das fraudes).
const [familyA, familyB] = await twoFreeFamilies(intFlag("family", 20));
await pause();

// ------------------------------------------------------------------ saque
title("1.", "A família gera uma carteira nova e a prova (no aparelho dela; aqui, no terminal)");
const first = await claimFor(familyA);
const pkg = first.pkg;
console.log(`  carteira nova: ${b(pkg.recipient)}`);
console.log(dim("  (essa carteira nunca existiu na rede)"));
console.log(`  prova de conhecimento zero gerada em ${first.seconds.toFixed(1).replace(".", ",")} s`);
console.log(`  a prova diz: "estou na lista e este é o meu nullifier desta campanha; pague esta carteira"`);
console.log(dim("  o contrato confere se esse nullifier já foi gasto: é o que impede o segundo saque"));
console.log(dim(`  só para a demo: é a família ${first.family} da lista. A transação não revela isso a ninguém.`));
console.log(dim("  o pacote entregue ao relayer: campanha, carteira, nullifier e prova. Nenhum segredo."));
await pause();

title("2.", "O relayer envia o saque. A família não assina nada.");
const args = claimArgs(pkg);
const { hash } = await invoke(aid, "claim", args);
console.log(green(`  ✓ saque confirmado na testnet`));
console.log(`    ${txLink(hash)}`);
console.log(`    enviado e pago (taxa) pelo relayer ${short(relayer.publicKey())}`);
console.log(`    a carteira nova ${short(pkg.recipient)} recebeu ${b(brl(await balance(pkg.recipient)))}`);
await pause(1.5);

// ------------------------------------------------------------------ fraudes
// Pacote válido de outra família que ainda não sacou: base das duas primeiras fraudes.
const other = await claimFor(familyB);
const otherArgs = claimArgs(other.pkg);
if ((await simulateClaim(otherArgs)) !== undefined) throw new Error("o pacote de controle deveria ser aceito");

title("3.", "Fraude: prova forjada, enviada direto para a rede");
console.log(dim("  pontos válidos da curva, mas a equação de verificação do Groth16 não fecha"));
const failed = await sendWithoutSimulation(otherArgs, forged(otherArgs));
if (failed.status !== "FAILED" || !failed.codes.includes("contrato #8")) {
  throw new Error(`esperado FAILED com o erro #8 do aid, veio ${failed.status} ${failed.codes.join(", ")}`);
}
console.log(red(`  ✗ recusada pelo contrato: InvalidProof (#8). Transação registrada como FAILED:`));
console.log(`    ${txLink(failed.hash)}`);
console.log(`    nada foi pago; a família dona daquela prova continua podendo sacar`);
await pause();

title("4.", "Fraude: o relayer troca a carteira de destino pela dele");
const stolen = { ...claimArgs(other.pkg), recipient: relayer.publicKey() };
const swapError = await simulateClaim(stolen);
if (swapError !== "InvalidProof") throw new Error(`esperado InvalidProof, veio ${swapError ?? "ACEITO"}`);
console.log(red(`  ✗ recusada pelo contrato: InvalidProof (#8)`));
console.log(`    a carteira está amarrada na prova; trocar a carteira invalida a prova`);
console.log(dim("    (testada em simulação no RPC: recusada antes de virar transação, nada foi enviado)"));
await pause();

title("5.", "Fraude: sacar de novo com o mesmo pacote");
const replayError = await simulateClaim(args);
if (replayError !== "AlreadyClaimed") throw new Error(`esperado AlreadyClaimed, veio ${replayError ?? "ACEITO"}`);
console.log(red(`  ✗ recusada pelo contrato: AlreadyClaimed (#7)`));
console.log(`    o nullifier desta família nesta campanha já está gasto`);
console.log(dim("    (testada em simulação no RPC: recusada antes de virar transação, nada foi enviado)"));
await pause();

// ------------------------------------------------------------------ auditoria
title("6.", "Auditoria: qualquer pessoa confere as contas");
const after = await stats();
if (
  after.claimed !== before.claimed + 1 ||
  after.paid !== before.paid + before.amount ||
  after.balance !== before.balance - before.amount
) {
  throw new Error(`totais inesperados: ${before.claimed} -> ${after.claimed} saques, ${brl(before.paid)} -> ${brl(after.paid)}`);
}
console.log(
  `  campanha ${CAMPAIGN}: ${after.enrolled} cadastradas, ${b(String(after.claimed))} saques, ${b(brl(after.paid))} pagos, ` +
    `saldo ${brl(after.balance)}`,
);
console.log(`  um saque a mais, exatamente ${brl(after.paid - before.paid)} a mais pagos; as três fraudes não mudaram nada`);
console.log(dim("  dá para ver quanto saiu e quantas famílias sacaram, mas não quem sacou"));
console.log(green(b("\n✓ Demo completa.")));

// Termina mesmo com conexões HTTP do cliente ainda abertas.
process.exit(0);

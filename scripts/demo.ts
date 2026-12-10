// Demo para o vídeo (v3): um saque anônimo de verdade na testnet, numa campanha com
// critérios (municípios e renda máxima), e quatro fraudes recusadas pelo contrato, com
// pausas para narrar. Roda sozinho.
//
//   npm run demo -- [--campaign 1] [--other 3] [--pause 5]
//
// O saque usa a primeira família elegível do cadastro que ainda não sacou na campanha; dá
// para repetir a demo enquanto houver famílias livres. As fraudes usam a família reservada
// para elas (ATTACK_FAMILIES, scripts/lib/demo-v3.ts), que nunca saca: a prova forjada vai
// à rede como transação FAILED com o nullifier dela. --other é a campanha para onde a
// fraude 6 manda uma prova desta (pulada se ela não existir ou se for a própria campanha).
import { setTimeout as sleep } from "node:timers/promises";
import { attackFamily, forged, sendWithoutSimulation, simulateClaim, unclaimedFamily } from "./attack/common.ts";
import type { CampaignStatsV3 } from "./lib/aid-types.ts";
import { intFlag } from "./lib/args.ts";
import { claimArgs, type ClaimPackage } from "./lib/claim-package.ts";
import { municipioName, reais } from "./lib/demo-v3.ts";
import { makeClaim } from "./lib/make-claim.ts";
import { loadRegistry } from "./lib/registry-store.ts";
import { brl, clientFor, ContractCallError, contractId, identity, invoke, keypairOf, read, txLink } from "./lib/stellar.ts";

const CAMPAIGN = intFlag("campaign", 1);
const OTHER = intFlag("other", 3);
const PAUSE = intFlag("pause", 5) * 1000;

const b = (s: string) => `\x1b[1m${s}\x1b[0m`;
const green = (s: string) => `\x1b[32m${s}\x1b[0m`;
const red = (s: string) => `\x1b[31m${s}\x1b[0m`;
const dim = (s: string) => `\x1b[2m${s}\x1b[0m`;
const short = (g: string) => `${g.slice(0, 8)}...${g.slice(-4)}`;
const pause = (factor = 1) => sleep(PAUSE * factor);
const COUNT = ["nenhuma", "uma", "duas", "três", "quatro"];
let frauds = 0;

function title(n: string, text: string) {
  console.log(`\n${b(`${n}  ${text}`)}`);
}

const relayer = keypairOf(identity("relayer"));
const aid = await clientFor("aid", relayer);
const token = await clientFor("token");
const balance = (id: string) => read<bigint>(token, "balance", { id });
const stats = () => read<CampaignStatsV3>(aid, "stats", { campaign_id: CAMPAIGN });

/** Carteira nova e prova para a família `family`. */
async function claimFor(family: number): Promise<{ family: number; pkg: ClaimPackage; seconds: number }> {
  return { family, ...(await makeClaim({ campaignId: CAMPAIGN, family })) };
}

// ------------------------------------------------------------------ abertura
console.log(b("Mandacaru · auxílio emergencial com saque anônimo · Stellar testnet"));
const before = await stats();
console.log(`Contrato aid ${contractId("aid")}`);
console.log(
  `Campanha ${CAMPAIGN}: ${before.enrolled} famílias no cadastro único na abertura, teto de ${before.max_claims} saques, ` +
    `${before.claimed} saques, ${brl(before.paid)} pagos, ${brl(before.amount)} por família, saldo ${brl(before.balance)}`,
);
console.log(
  `  critérios: ${before.municipios.map(Number).map(municipioName).join(", ")}; renda até ${reais(Number(before.renda_max))} por pessoa`,
);
console.log(dim("Na rede há só folhas (hashes) do cadastro, a raiz e o hash dos critérios. Nenhum nome, nenhum CPF, nenhuma renda."));
// Antes de qualquer envio: a família do saque e a reservada para as fraudes.
const familyA = await unclaimedFamily(CAMPAIGN, 0);
const familyB = await attackFamily(CAMPAIGN);
await pause();

// ------------------------------------------------------------------ saque
title("1.", "A família gera uma carteira nova e a prova (no aparelho dela; aqui, no terminal)");
const first = await claimFor(familyA);
const pkg = first.pkg;
console.log(`  carteira nova: ${b(pkg.recipient)}`);
console.log(dim("  (essa carteira nunca existiu na rede)"));
console.log(`  prova de conhecimento zero gerada em ${first.seconds.toFixed(1).replace(".", ",")} s`);
console.log(`  a prova diz: "estou no cadastro, meu município está na lista desta campanha, minha renda está no limite,`);
console.log(`  e este é o meu nullifier desta campanha; pague esta carteira"`);
console.log(dim("  não diz qual família, nem o município, nem a renda; o contrato confere se o nullifier já foi gasto"));
const fam = loadRegistry()[first.family - 1];
console.log(
  dim(`  só para a demo: é a família ${first.family} do cadastro (${municipioName(fam.municipio)}, ${reais(fam.renda)}). A transação não revela isso.`),
);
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
// Pacote válido da família reservada para as fraudes (nunca saca): base das fraudes 3, 4 e 6.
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
console.log(`    nada foi pago; o nullifier continua livre`);
frauds++;
await pause();

title("4.", "Fraude: o relayer troca a carteira de destino pela dele");
const stolen = { ...claimArgs(other.pkg), recipient: relayer.publicKey() };
const swapError = await simulateClaim(stolen);
if (swapError !== "InvalidProof") throw new Error(`esperado InvalidProof, veio ${swapError ?? "ACEITO"}`);
console.log(red(`  ✗ recusada pelo contrato: InvalidProof (#8)`));
console.log(`    a carteira está amarrada na prova; trocar a carteira invalida a prova`);
console.log(dim("    (testada em simulação no RPC: recusada antes de virar transação, nada foi enviado)"));
frauds++;
await pause();

title("5.", "Fraude: sacar de novo com o mesmo pacote");
const replayError = await simulateClaim(args);
if (replayError !== "AlreadyClaimed") throw new Error(`esperado AlreadyClaimed, veio ${replayError ?? "ACEITO"}`);
console.log(red(`  ✗ recusada pelo contrato: AlreadyClaimed (#7)`));
console.log(`    o nullifier desta família nesta campanha já está gasto`);
console.log(dim("    (testada em simulação no RPC: recusada antes de virar transação, nada foi enviado)"));
frauds++;
await pause();

title("6.", `Fraude: prova válida desta campanha enviada à campanha ${OTHER}`);
let otherExists = true;
try {
  await read(aid, "stats", { campaign_id: OTHER });
} catch (e) {
  if (!(e instanceof ContractCallError && e.errorName === "CampaignNotFound")) throw e;
  otherExists = false;
}
if (OTHER === CAMPAIGN) {
  console.log(dim(`  --other ${OTHER} é a própria campanha do saque; escolha outra com --other N. Fraude pulada`));
} else if (!otherExists) {
  console.log(dim(`  campanha ${OTHER} não existe nesta implantação; fraude pulada`));
} else {
  const crossError = await simulateClaim({ ...otherArgs, campaign_id: OTHER });
  if (crossError !== "InvalidProof") throw new Error(`esperado InvalidProof, veio ${crossError ?? "ACEITO"}`);
  console.log(red(`  ✗ recusada pelo contrato: InvalidProof (#8)`));
  console.log(`    a prova carrega a raiz, o escopo e os critérios da campanha ${CAMPAIGN}; não vale em outra`);
  console.log(dim("    (testada em simulação no RPC: recusada antes de virar transação, nada foi enviado)"));
  frauds++;
}
await pause();

// ------------------------------------------------------------------ auditoria
title("7.", "Auditoria: qualquer pessoa confere as contas");
const after = await stats();
if (
  after.claimed !== before.claimed + 1 ||
  after.paid !== before.paid + before.amount ||
  after.balance !== before.balance - before.amount
) {
  throw new Error(`totais inesperados: ${before.claimed} -> ${after.claimed} saques, ${brl(before.paid)} -> ${brl(after.paid)}`);
}
console.log(
  `  campanha ${CAMPAIGN}: teto ${after.max_claims}, ${b(String(after.claimed))} saques, ${b(brl(after.paid))} pagos, ` +
    `saldo ${brl(after.balance)}`,
);
const fraudsText = frauds === 1 ? "a fraude não mudou nada" : `as ${COUNT[frauds] ?? frauds} fraudes não mudaram nada`;
console.log(`  um saque a mais, exatamente ${brl(after.paid - before.paid)} a mais pagos; ${fraudsText}`);
console.log(dim("  dá para ver quanto saiu e quantas famílias sacaram, mas não quem sacou"));
console.log(green(b("\n✓ Demo completa.")));

// Termina mesmo com conexões HTTP do cliente ainda abertas.
process.exit(0);

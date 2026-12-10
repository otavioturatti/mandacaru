// Ataque: prova válida de uma campanha enviada a outra. A família tem uma prova
// verdadeira para a campanha --from (raiz, escopo e critérios dela) e o relayer tenta
// sacar com ela na campanha --to. Os sinais públicos que o aid monta para --to (raiz,
// escopo e hash dos critérios de --to) não são os da prova: o verifier devolve false e o
// aid recusa com InvalidProof (#8).
//
// Primeiro a simulação (nada enviado) mostra a recusa. Depois a transação vai para a rede
// sem nova simulação (o footprint do saque válido, com as chaves da campanha trocadas) e
// fica no ledger como FAILED, com o erro #8 nos eventos de diagnóstico. Nada é pago, e a
// família continua podendo sacar nas duas campanhas.
//
//   npm run attack:cross-campaign -- [--from 1] [--to 3] [--family N]
import type { CampaignStatsV3 } from "../lib/aid-types.ts";
import { intFlag } from "../lib/args.ts";
import { claimArgs } from "../lib/claim-package.ts";
import { municipioName } from "../lib/demo-v3.ts";
import { scopeOf } from "../lib/field.ts";
import { makeClaim } from "../lib/make-claim.ts";
import { poseidon2 } from "../lib/poseidon.ts";
import { fitsCriteria } from "../lib/registry.ts";
import { leavesOf, loadRegistry } from "../lib/registry-store.ts";
import { clientFor, contractId, read, txLink } from "../lib/stellar.ts";
import { retargetCampaign, sendWithoutSimulation, simulateClaim, snapshot } from "./common.ts";

const FROM = intFlag("from", 1);
const TO = intFlag("to", 3);
const FAMILY = intFlag("family", 0);
if (FROM === TO) throw new Error("--from e --to têm de ser campanhas diferentes");

const aid = await clientFor("aid");
const leaves = await leavesOf(aid);
const from = await read<CampaignStatsV3>(aid, "stats", { campaign_id: FROM });
const to = await read<CampaignStatsV3>(aid, "stats", { campaign_id: TO });
const criteriaOf = (s: CampaignStatsV3) => ({ municipios: s.municipios.map(Number), rendaMax: Number(s.renda_max) });
const spentIn = async (campaignId: number, nullifierKey: bigint) =>
  read<boolean>(aid, "is_spent", {
    campaign_id: campaignId,
    nullifier_hash: await poseidon2(nullifierKey, scopeOf(contractId("aid"), campaignId)),
  });

// Família com prova possível em --from e que ainda não sacou ali. De preferência, uma que
// também se encaixa em --to: assim a única razão da recusa é a prova ser de outra campanha.
const registry = loadRegistry();
const inFrom = leaves.slice(0, from.enrolled);
const inTo = leaves.slice(0, to.enrolled);
let family = FAMILY;
if (family === 0) {
  const candidates = registry
    .map((f, i) => ({ f, n: i + 1 }))
    .filter(({ f }) => inFrom.includes(f.leaf) && fitsCriteria(f, criteriaOf(from)));
  const both = candidates.filter(({ f }) => inTo.includes(f.leaf) && fitsCriteria(f, criteriaOf(to)));
  for (const { f, n } of [...both, ...candidates]) {
    if (!(await spentIn(FROM, f.nullifierKey))) {
      family = n;
      break;
    }
  }
  if (family === 0) throw new Error(`nenhuma família elegível na campanha ${FROM} que ainda não sacou`);
}
const f = registry[family - 1];
const eligibleInTo = inTo.includes(f.leaf) && fitsCriteria(f, criteriaOf(to));
console.log(
  `Família ${family} (${municipioName(f.municipio)}): elegível na campanha ${FROM}` +
    (eligibleInTo ? ` e também na ${TO}` : `, não na ${TO}`) +
    `. Prova feita para a campanha ${FROM}, enviada à ${TO}.\n`,
);

const { pkg, seconds } = await makeClaim({ campaignId: FROM, family });
console.log(`prova da campanha ${FROM} gerada em ${seconds.toFixed(1)} s`);
const valid = claimArgs(pkg);
const cross = { ...valid, campaign_id: TO };
if ((await simulateClaim(valid)) !== undefined) throw new Error(`o pacote de controle deveria ser aceito na campanha ${FROM}`);
console.log(`controle: na campanha ${FROM}, o pacote seria aceito`);
const simulated = await simulateClaim(cross);
console.log(`simulação na campanha ${TO}: ${simulated ?? "ACEITO"}`);
if (simulated !== "InvalidProof") {
  console.error(`✗ esperado InvalidProof na simulação, veio ${simulated ?? "ACEITO"}`);
  process.exit(1);
}

const claimedBefore = to.claimed;
console.log(`\nantes:  campanha ${TO}: ${claimedBefore} saques; ${await snapshot(cross)}`);
const { hash, status, operation, codes } = await sendWithoutSimulation(valid, cross, retargetCampaign(FROM, TO));
console.log(`status no ledger: ${status}  ${txLink(hash)}`);
console.log(`resultado da operação: ${operation}`);
console.log(`erros nos eventos de diagnóstico: ${codes.join(", ")}`);
const after = await read<CampaignStatsV3>(aid, "stats", { campaign_id: TO });
console.log(`depois: campanha ${TO}: ${after.claimed} saques; ${await snapshot(cross)}`);

const freeFrom = !(await spentIn(FROM, f.nullifierKey));
const freeTo = !(await spentIn(TO, f.nullifierKey));
if (status !== "FAILED" || !codes.includes("contrato #8") || after.claimed !== claimedBefore || !freeFrom || !freeTo) {
  console.error(
    `✗ esperado FAILED com o erro #8 do aid, nada pago e a família livre nas duas campanhas; ` +
      `veio ${status}, ${codes.join(", ")}, saques ${claimedBefore} -> ${after.claimed}, livre ${freeFrom}/${freeTo}`,
  );
  process.exit(1);
}
console.log(
  `✓ transação FAILED no ledger com InvalidProof (#8): a prova da campanha ${FROM} não vale na ${TO}; ` +
    `nada pago, e a família continua podendo sacar nas duas`,
);
process.exit(0);

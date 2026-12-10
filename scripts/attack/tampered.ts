// Ataque: prova forjada. Pega um pacote válido e troca o ponto C da prova pelo
// ponto A: continuam pontos válidos da curva, mas a equação do Groth16 não fecha.
// Esperado: InvalidProof (#8), nada pago. Só simulação, nada é enviado.
//
//   npm run attack:tampered -- [--campaign 1] [--family N]
import { intFlag } from "../lib/args.ts";
import { claimArgs } from "../lib/claim-package.ts";
import { makeClaim } from "../lib/make-claim.ts";
import { expectRejected, forged, simulateClaim, unclaimedFamily } from "./common.ts";

// Sem --family, uma família que ainda pode sacar na campanha (a prova de controle tem de valer).
const campaignId = intFlag("campaign", 1);
const family = intFlag("family", 0) || (await unclaimedFamily(campaignId, 0));
const { pkg } = await makeClaim({ campaignId, family });
const valid = claimArgs(pkg);
if ((await simulateClaim(valid)) !== undefined) throw new Error("o pacote de controle deveria ser aceito");
console.log("controle: o pacote original seria aceito");

await expectRejected("prova forjada", forged(valid), "InvalidProof");

// Ataque: prova forjada. Pega um pacote válido e troca o ponto C da prova pelo
// ponto A: continuam pontos válidos da curva, mas a equação do Groth16 não fecha.
// Esperado: InvalidProof (#8), nada pago. Só simulação, nada é enviado.
//
//   npm run attack:tampered -- [--family 12] [--campaign 1]
import { intFlag } from "../lib/args.ts";
import { claimArgs } from "../lib/claim-package.ts";
import { makeClaim } from "../lib/make-claim.ts";
import { expectRejected, forged, simulateClaim } from "./common.ts";

const { pkg } = await makeClaim({ campaignId: intFlag("campaign", 1), family: intFlag("family", 12) });
const valid = claimArgs(pkg);
if ((await simulateClaim(valid)) !== undefined) throw new Error("o pacote de controle deveria ser aceito");
console.log("controle: o pacote original seria aceito");

await expectRejected("prova forjada", forged(valid), "InvalidProof");

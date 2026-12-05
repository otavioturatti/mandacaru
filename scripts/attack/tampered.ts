// Ataque: prova adulterada. Pega um pacote válido e troca um ponto da prova
// por outro ponto válido da curva. Esperado: InvalidProof (#8), nada pago.
//
//   npm run attack:tampered -- [--family 12] [--campaign 1]
import { intFlag } from "../lib/args.ts";
import { claimArgs } from "../lib/claim-package.ts";
import { makeClaim } from "../lib/make-claim.ts";
import { expectRejected, simulateClaim } from "./common.ts";

const { pkg } = await makeClaim({ campaignId: intFlag("campaign", 1), family: intFlag("family", 12) });
const valid = claimArgs(pkg);
if ((await simulateClaim(valid)) !== undefined) throw new Error("o pacote de controle deveria ser aceito");
console.log("controle: o pacote original seria aceito");

const tampered = claimArgs(pkg);
tampered.proof.c = Buffer.from(tampered.proof.a);
await expectRejected("prova adulterada", tampered, "InvalidProof");

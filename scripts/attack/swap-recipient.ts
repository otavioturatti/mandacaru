// Ataque: relayer desonesto troca o destinatário por outro endereço (uma carteira aleatória),
// mantendo a prova da família. Esperado: InvalidProof (#8), o ladrão não recebe.
//
//   npm run attack:swap-recipient -- [--family 12] [--campaign 1]
import { Keypair } from "@stellar/stellar-sdk";
import { intFlag } from "../lib/args.ts";
import { claimArgs } from "../lib/claim-package.ts";
import { makeClaim } from "../lib/make-claim.ts";
import { expectRejected, simulateClaim } from "./common.ts";

const { pkg } = await makeClaim({ campaignId: intFlag("campaign", 1), family: intFlag("family", 12) });
const valid = claimArgs(pkg);
if ((await simulateClaim(valid)) !== undefined) throw new Error("o pacote de controle deveria ser aceito");
console.log(`controle: o pacote para ${valid.recipient.slice(0, 8)}... seria aceito`);

const stolen = { ...claimArgs(pkg), recipient: Keypair.random().publicKey() };
console.log(`ladrão troca o destinatário por ${stolen.recipient.slice(0, 8)}...`);
await expectRejected("destinatário trocado", stolen, "InvalidProof");

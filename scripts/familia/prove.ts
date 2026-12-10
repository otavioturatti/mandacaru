// Família: gera uma carteira nova, monta a prova de que é uma das famílias
// cadastradas (sem dizer qual) e grava o pacote que vai para o relayer.
//
//   npm run familia:prove -- --family 7 [--campaign 1] [--recipient G...]
import { flag, intFlag } from "../lib/args.ts";
import { isAttackFamily } from "../lib/demo-v3.ts";
import { makeClaim } from "../lib/make-claim.ts";

const family = intFlag("family", 0);
if (isAttackFamily(family)) {
  throw new Error(
    `a família ${family} é reservada para as fraudes da demonstração e nunca saca: o nullifier dela já foi a ` +
      "transações FAILED, e um saque ligaria a carteira dele a elas (scripts/lib/demo-v3.ts, ATTACK_FAMILIES)",
  );
}

// Não consulta se a família já sacou (ver make-claim.ts): se já sacou, o contrato
// recusa o pacote quando o relayer envia.
const { file, pkg, seconds } = await makeClaim({
  campaignId: intFlag("campaign", 1),
  family,
  recipient: flag("recipient"),
});
console.log(`✓ Prova gerada em ${seconds.toFixed(1)} s`);
console.log(`  destinatário: ${pkg.recipient}`);
console.log(`  nullifier desta campanha: ${BigInt(pkg.nullifier_hash).toString(16).padStart(64, "0").slice(0, 16)}...`);
console.log(`  pacote para o relayer: ${file}`);

// Família: gera uma carteira nova, monta a prova de que é uma das famílias
// cadastradas (sem dizer qual) e grava o pacote que vai para o relayer.
//
//   npm run familia:prove -- --family 7 [--campaign 1] [--recipient G...]
import { flag, intFlag } from "../lib/args.ts";
import { AlreadySpentError, makeClaim } from "../lib/make-claim.ts";

try {
  const { file, pkg, seconds } = await makeClaim({
    campaignId: intFlag("campaign", 1),
    family: intFlag("family", 0),
    recipient: flag("recipient"),
  });
  console.log(`✓ Prova gerada em ${seconds.toFixed(1)} s`);
  console.log(`  destinatário: ${pkg.recipient}`);
  console.log(`  nullifier desta campanha: ${BigInt(pkg.nullifier_hash).toString(16).padStart(64, "0").slice(0, 16)}...`);
  console.log(`  pacote para o relayer: ${file}`);
} catch (e) {
  if (e instanceof AlreadySpentError) {
    console.error(`✗ ${e.message}`);
    process.exit(1);
  }
  throw e;
}

// Teste de ponta a ponta do site, em Node, contra a testnet (v3): os mesmos módulos de
// web/src/lib/ que o navegador usa leem o cadastro e os critérios da campanha, geram a
// prova, criam a conta descartável do relayer pelo friendbot e sacam de verdade com uma
// credencial de demonstração que se encaixa nas regras; depois vêm as cinco fraudes do
// site: a família de fora da regra (o circuito não deixa provar) e quatro simuladas no
// contrato (nada é enviado). Sai com código 1 se algo não confere.
//
//   npm run site:e2e -- [--credential N] [--save-package]
//
// --credential: a credencial de demonstração, de 1 a 100 (padrão: a primeira que se
// encaixa e ainda não sacou).
// --save-package: grava o pacote do saque em web/public/demo/v3/saque-ja-feito.json, o que
// o site usa na fraude de repetir o saque. O pacote não tem segredo: é o que vai na transação.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { municipioName, reais } from "../lib/demo-v3.ts";
import { intFlag } from "../lib/args.ts";
import { recipientHashOf } from "../lib/shared/encoding.ts";
import { brl, txLink } from "../lib/shared/stellar.ts";
import { CONTRACTS, DEMO_CAMPAIGN, DEMO_CREDENTIALS_FILE, OTHER_CAMPAIGN, SECOND_RPC, SPENT_PACKAGE_FILE } from "../../web/src/config.ts";
import { crossCampaign, replay, swapRecipient, tamperedProof, type AttackOutcome } from "../../web/src/lib/attacks.ts";
import { campaignStats, isSpent } from "../../web/src/lib/chain.ts";
import { criteriaOf, mismatchOf, nullifierOf, proveFor, runClaim, tryIneligible, type CircuitFiles } from "../../web/src/lib/claim.ts";
import { parseDemoCredentials, type Credential } from "../../web/src/lib/credentials.ts";
import { poseidonFromWasm } from "../../web/src/lib/zk.ts";

const started = Date.now();
const at = () => `[${((Date.now() - started) / 1000).toFixed(1).padStart(5)} s]`;
const log = (msg: string) => console.log(`${at()} ${msg}`);
let failures = 0;
function check(ok: boolean, msg: string): void {
  console.log(`${at()} ${ok ? "✓" : "✗"} ${msg}`);
  if (!ok) failures++;
}

const poseidon = poseidonFromWasm(readFileSync("build/hash2_js/hash2.wasm"));
// As chaves da v3, as mesmas que o site serve (web/vite.config.ts).
const circuit: CircuitFiles = {
  wasm: readFileSync(".artifacts/zk/claim/main_js/main.wasm"),
  zkey: readFileSync(".artifacts/zk/claim/circuit_final.zkey"),
};
const credentials = parseDemoCredentials(
  JSON.parse(readFileSync(join("web", "public", "demo", DEMO_CREDENTIALS_FILE), "utf8")),
  { aid: CONTRACTS.aid, campaignId: DEMO_CAMPAIGN },
);
const before = (await campaignStats(DEMO_CAMPAIGN))!;
const criteria = criteriaOf(before);
const fits = (c: Credential) => mismatchOf(c, criteria) === undefined;
log(`aid ${CONTRACTS.aid}, campanha ${DEMO_CAMPAIGN}, ${credentials.length} credenciais de demonstração (${credentials.filter(fits).length} se encaixam)`);
log(`regras lidas do stats: ${criteria.municipios.map(municipioName).join(", ")}; renda até ${reais(criteria.rendaMax)} por pessoa`);
log(`antes: ${before.claimed} de ${before.max_claims} saques (teto), ${before.enrolled} famílias no cadastro da abertura, ${brl(BigInt(before.paid))} pagos, saldo ${brl(BigInt(before.balance))}`);

async function free(except: number[] = []): Promise<Credential> {
  for (const c of credentials) {
    if (except.includes(c.number) || !fits(c)) continue;
    if (!(await isSpent(DEMO_CAMPAIGN, await nullifierOf(poseidon, CONTRACTS.aid, DEMO_CAMPAIGN, c.nullifierKey)))) return c;
  }
  throw new Error("todas as credenciais de demonstração que se encaixam já sacaram");
}

const chosen = intFlag("credential", 0);
const credential = chosen > 0 ? credentials[chosen - 1] : await free();
if (!credential) throw new Error(`use --credential entre 1 e ${credentials.length}`);
if (!fits(credential)) throw new Error(`a credencial nº ${credential.number} não se encaixa nas regras da campanha`);

// 1. O saque, como o botão "Gerar a prova e sacar" do site.
log(
  `saque com a credencial de demonstração nº ${credential.number} (família ${credential.family} do cadastro, ` +
    `${municipioName(credential.municipio)}, renda ${reais(credential.renda)}): se encaixa, conferido antes de provar`,
);
const result = await runClaim({
  credential,
  aidId: CONTRACTS.aid,
  campaignId: DEMO_CAMPAIGN,
  poseidon,
  loadCircuit: async () => circuit,
  onStep: (e) => {
    if (e.status === "running") return;
    const d = e.detail ?? {};
    const detail =
      e.id === "prove"
        ? `prova gerada em ${(Number(d.ms) / 1000).toFixed(1)} s`
        : e.id === "tree"
          ? `folha ${d.position} de ${d.enrolled} do cadastro da abertura, raiz e hash dos critérios conferem com os do contrato; segunda RPC (${SECOND_RPC.name}): ${d.second === "ok" ? "mesma raiz e mesmo hash" : "não respondeu"}`
          : e.id === "circuit"
            ? `${d.bytes} bytes`
            : e.id === "submit"
              ? txLink(String(d.hash))
              : e.id === "balance"
                ? brl(BigInt(String(d.balance)))
                : String(d.address ?? "");
    log(`  ${e.id.padEnd(8)} ${detail}`);
  },
});
log(`  o que saiu do "navegador": campanha ${result.pkg.campaign_id}, destinatário ${result.pkg.recipient},`);
log(`  nullifier ${BigInt(result.pkg.nullifier_hash).toString(16).padStart(64, "0")}, prova de ${result.pkg.proof.a.length / 2 + result.pkg.proof.b.length / 2 + result.pkg.proof.c.length / 2} bytes`);
log(`  enviado pela conta descartável ${result.relayer}`);

const after = (await campaignStats(DEMO_CAMPAIGN))!;
const amount = BigInt(before.amount);
check(result.balanceAfter - result.balanceBefore === amount, `a carteira nova recebeu ${brl(result.balanceAfter - result.balanceBefore)} (o valor por família)`);
check(await isSpent(DEMO_CAMPAIGN, BigInt(result.pkg.nullifier_hash)), "o nullifier ficou gasto");
check(after.claimed === before.claimed + 1, `a campanha passou de ${before.claimed} para ${after.claimed} saques`);
check(BigInt(after.paid) === BigInt(before.paid) + amount, `total pago ${brl(BigInt(after.paid))}`);
check(BigInt(after.balance) === BigInt(before.balance) - amount, `saldo da campanha ${brl(BigInt(after.balance))}`);

// 2. As cinco fraudes, como a seção "Tentar fraudar".
function report(label: string, o: AttackOutcome, expected: string, withControl: boolean): void {
  if (withControl) check(o.control?.accepted === true, `${label}: controle, o pacote original seria aceito`);
  const got = o.attack.accepted ? "ACEITO" : `${o.attack.name} (#${o.attack.code})`;
  check(!o.attack.accepted && o.attack.name === expected, `${label}: ${got}`);
  check(
    o.before.spent === o.after.spent && o.before.balance === o.after.balance,
    `${label}: nada mudou (nullifier gasto ${o.after.spent}, saldo de quem receberia ${brl(o.after.balance)})`,
  );
}

log("fraude (a): repetir o saque que acabou de acontecer");
report("saque repetido", await replay(result.pkg), "AlreadyClaimed", false);

// (b) Família de fora da regra: uma por motivo, como o botão do site (que sorteia entre as 30).
for (const reason of ["municipio", "renda"] as const) {
  const outside = credentials.find((c) => mismatchOf(c, criteria) === reason)!;
  log(
    `fraude (b): a credencial nº ${outside.number} (${municipioName(outside.municipio)}, renda ${reais(outside.renda)}) ` +
      `tenta gerar a prova`,
  );
  try {
    const r = await tryIneligible({ credential: outside, aidId: CONTRACTS.aid, campaignId: DEMO_CAMPAIGN, poseidon, loadCircuit: async () => circuit });
    const expected = reason === "municipio" ? "AssertInList" : "AssertLessEqThan";
    check(r.refusal.template === expected, `fora da regra (${reason}): sem prova, o witness falhou em ${r.refusal.template}, linha ${r.refusal.line}, em ${(r.ms / 1000).toFixed(1)} s; nada a enviar`);
  } catch (e) {
    check(false, `fora da regra (${reason}): ${(e as Error).message}`);
  }
}

const other = await free([credential.number]);
log(`prova válida de outra credencial (nº ${other.number}), sem enviar, para as fraudes (c), (d) e (e)`);
const valid = await proveFor({ credential: other, aidId: CONTRACTS.aid, campaignId: DEMO_CAMPAIGN, poseidon, loadCircuit: async () => circuit });
log(`  prova gerada em ${(valid.proved.ms / 1000).toFixed(1)} s, para ${valid.pkg.recipient}`);

log("fraude (c): relayer troca o destinatário");
report("destinatário trocado", await swapRecipient(valid.pkg), "InvalidProof", true);
log("fraude (d): prova adulterada (C vira A)");
report("prova adulterada", await tamperedProof(valid.pkg), "InvalidProof", true);
log(`fraude (e): a mesma prova numa campanha com outras regras (a ${OTHER_CAMPAIGN})`);
report("prova de outra campanha", await crossCampaign(valid.pkg, OTHER_CAMPAIGN), "InvalidProof", true);
check(!(await isSpent(DEMO_CAMPAIGN, BigInt(valid.pkg.nullifier_hash))), `a credencial nº ${other.number} continua podendo sacar`);

if (process.argv.includes("--save-package")) {
  const out = join("web", "public", "demo", SPENT_PACKAGE_FILE);
  const saved = {
    aviso: "Pacote de um saque já feito na campanha de demonstração da v3: o que foi na transação, sem segredo nenhum.",
    notice: "Package of a claim already made in the v3 demo campaign: what went in the transaction, no secret at all.",
    hash: result.hash,
    recipient_hash: recipientHashOf(result.pkg.recipient).toString(),
    package: result.pkg,
  };
  writeFileSync(out, JSON.stringify(saved, null, 2) + "\n");
  log(`pacote do saque gravado em ${out}`);
}

log(failures === 0 ? "✓ ponta a ponta: saque real e cinco fraudes recusadas" : `✗ ${failures} conferência(s) falharam`);
process.exit(failures === 0 ? 0 : 1);

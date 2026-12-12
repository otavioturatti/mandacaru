// Teste de ponta a ponta do modo de reserva do site, em Node, contra a testnet, só com
// simulações: nada é enviado, nenhuma credencial é gasta e nenhuma conta é criada no
// friendbot. Os mesmos módulos de web/src/lib/ que o navegador usa escolhem uma credencial
// de demonstração que se encaixa e JÁ SACOU, geram a prova de verdade, simulam
// verify_proof_embedded no verifier (esperado: true) e o claim no aid (esperado:
// AlreadyClaimed, #7); depois, as três fraudes que partem de uma prova válida vão direto
// ao verifier com o sinal adulterado (esperado: false, com o controle true). No fim,
// confere que a campanha e o nullifier continuam como estavam. Sai com código 1 se algo
// não confere.
//
//   npx tsx scripts/site/e2e-reserva.ts [--credential N]
//
// --credential: a credencial de demonstração, de 1 a 100 (padrão: uma que se encaixa e já
// sacou, sorteada como no site).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { intFlag } from "../lib/args.ts";
import { municipioName, reais } from "../lib/demo-v3.ts";
import { brl } from "../lib/shared/stellar.ts";
import { CONTRACTS, DEMO_CAMPAIGN, DEMO_CREDENTIALS_FILE, OTHER_CAMPAIGN, SECOND_RPC } from "../../web/src/config.ts";
import { campaignStats, isSpent } from "../../web/src/lib/chain.ts";
import { criteriaOf, mismatchOf, nullifierOf, type CircuitFiles } from "../../web/src/lib/claim.ts";
import { parseDemoCredentials } from "../../web/src/lib/credentials.ts";
import { pickReserveCredential } from "../../web/src/lib/decisions.ts";
import { changedSignals, crossAtVerifier, forgedAtVerifier, runReserve, swapAtVerifier, type VerifierOutcome } from "../../web/src/lib/reserve.ts";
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
const fitting = credentials.filter((c) => mismatchOf(c, criteria) === undefined).map((c) => c.number);
const nullifier = (n: number) => nullifierOf(poseidon, CONTRACTS.aid, DEMO_CAMPAIGN, credentials[n - 1].nullifierKey);
const isFree = async (n: number) => !(await isSpent(DEMO_CAMPAIGN, await nullifier(n)));
log(`aid ${CONTRACTS.aid}, verifier ${CONTRACTS.verifier}, campanha ${DEMO_CAMPAIGN}`);
log(`antes: ${before.claimed} de ${before.max_claims} saques, ${brl(BigInt(before.paid))} pagos, saldo ${brl(BigInt(before.balance))}`);

// 1. A credencial do modo de reserva: uma que se encaixa e já sacou, como o sorteio do site.
const chosen = intFlag("credential", 0);
let number: number;
if (chosen > 0) number = chosen;
else {
  const pick = await pickReserveCredential({ candidates: fitting, selected: 0, isFree });
  if (pick.kind === "none") throw new Error("nenhuma credencial de demonstração se encaixa");
  number = pick.number;
}
const credential = credentials[number - 1];
if (!credential || mismatchOf(credential, criteria)) throw new Error(`a credencial nº ${number} não se encaixa nas regras da campanha`);
const spentBefore = !(await isFree(number));
log(
  `credencial nº ${number} (família ${credential.family}, ${municipioName(credential.municipio)}, renda ${reais(credential.renda)}): ` +
    `${spentBefore ? "já sacou" : "ainda livre"}`,
);
check(spentBefore, "a credencial escolhida para o modo de reserva já sacou");

// 2. O "saque" do modo de reserva: a prova de verdade e duas simulações.
const reserve = await runReserve({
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
          ? `folha ${d.position} de ${d.enrolled}, raiz e hash dos critérios conferem com os do contrato; segunda RPC (${SECOND_RPC.name}): ${d.second === "ok" ? "mesma raiz e mesmo hash" : "não respondeu"}`
          : e.id === "verify"
            ? `verifier.verify_proof_embedded (simulação): ${d.verified}`
            : e.id === "aidSim"
              ? `aid.claim (simulação): ${d.accepted ? "aceitaria" : `${d.name} (#${d.code})`}`
              : e.id === "circuit"
                ? `${d.bytes} bytes`
                : String(d.address ?? "");
    log(`  ${e.id.padEnd(8)} ${detail}`);
  },
});
const signals = [reserve.plan.nullifierHash, reserve.plan.root, reserve.plan.scope, reserve.plan.recipientHash, reserve.plan.criteriaHash];
log(`  sinais públicos (nullifierHash, root, scope, recipientHash, criteriaHash): ${signals.map((s) => s.toString(16).padStart(64, "0").slice(0, 12) + "…").join(", ")}`);
check(reserve.verified, "o verifier implantado aceita a prova gerada aqui com os 5 sinais que o aid montaria (true)");
check(!reserve.aid.accepted && reserve.aid.code === 7, `o aid recusa a credencial que já sacou: ${reserve.aid.accepted ? "ACEITO" : `${reserve.aid.name} (#${reserve.aid.code})`}`);

// 3. As três fraudes no verifier, a partir dessa prova.
function report(label: string, o: VerifierOutcome): void {
  check(o.control, `${label}: controle, a prova com os sinais certos dá true`);
  check(!o.attack, `${label}: a fraude dá ${o.attack} (sinais trocados: ${changedSignals(o.signals.control, o.signals.attack).join(", ") || "nenhum; mudou a prova"})`);
}
log("fraude: relayer troca o destinatário (direto no verifier)");
const swap = await swapAtVerifier(reserve, CONTRACTS.aid);
log(`  carteira do ladrão ${swap.target}`);
report("destinatário trocado", swap);
log("fraude: prova adulterada, C vira A (direto no verifier)");
report("prova adulterada", await forgedAtVerifier(reserve, CONTRACTS.aid));
log(`fraude: a mesma prova na campanha ${OTHER_CAMPAIGN}, com outras regras (direto no verifier)`);
report("prova de outra campanha", await crossAtVerifier(reserve, CONTRACTS.aid, OTHER_CAMPAIGN));

// 4. Nada mudou na rede.
const after = (await campaignStats(DEMO_CAMPAIGN))!;
check(
  after.claimed === before.claimed && BigInt(after.paid) === BigInt(before.paid) && BigInt(after.balance) === BigInt(before.balance),
  `a campanha continua com ${after.claimed} saques, ${brl(BigInt(after.paid))} pagos e saldo ${brl(BigInt(after.balance))}`,
);
check(!(await isFree(number)) === spentBefore, `o nullifier da credencial nº ${number} continua ${spentBefore ? "gasto" : "livre"}`);

log(failures === 0 ? "tudo conferiu (nada foi enviado)" : `${failures} verificação(ões) falharam`);
process.exit(failures === 0 ? 0 : 1);

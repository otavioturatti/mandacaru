import { readFileSync } from "node:fs";
import { loadConfig } from "@caatinga/core";
import { describe, expect, it } from "vitest";
import { PUBLIC_SIGNAL_ORDER_V3 } from "../scripts/lib/registry.ts";

// O `ctg smoke` verifica no verifier implantado a prova que os testes do verifier usam
// (v3, 5 sinais públicos). Se alguém regenerar contracts/verifier/src/test_fixtures.rs
// (scripts/export-fixtures.ts), este teste falha até a prova do caatinga.config.ts ser
// atualizada também. E essa prova, com os 5 sinais, é a CLAIM_A_FAMILY_0 dos testes do
// aid (contracts/aid/src/test_fixtures.rs), conferida byte a byte.
const fixtures = readFileSync("contracts/verifier/src/test_fixtures.rs", "utf8");

function bytesOf(name: string): Buffer {
  const m = fixtures.match(new RegExp(`pub const ${name}: \\[u8; \\d+\\] = \\[([^\\]]*)\\];`));
  if (!m) throw new Error(`${name} não está em test_fixtures.rs`);
  return Buffer.from([...m[1].matchAll(/0x([0-9a-f]{2})/g)].map((x) => parseInt(x[1], 16)));
}

const proof = {
  a: bytesOf("PROOF_A").toString("hex"),
  b: bytesOf("PROOF_B").toString("hex"),
  c: bytesOf("PROOF_C").toString("hex"),
};
const signals = ["NULLIFIER", "ROOT", "SCOPE", "RECIPIENT_HASH", "CRITERIA_HASH"].map((name) =>
  BigInt(`0x${bytesOf(name).toString("hex")}`).toString(),
);
/** Os bytes (0x..) de um trecho de Rust, na ordem. */
const hexBytes = (src: string): Buffer => Buffer.from([...src.matchAll(/0x([0-9a-f]{2})/g)].map((x) => parseInt(x[1], 16)));

// A CLAIM_A_FAMILY_0 dos testes do aid (contracts/aid/src/test_fixtures.rs): prova e sinais.
const aidFixtures = readFileSync("contracts/aid/src/test_fixtures.rs", "utf8");
const claimA0 = aidFixtures.match(/pub const CLAIM_A_FAMILY_0: ClaimFixture = ClaimFixture \{([\s\S]*?)\n\};/)?.[1];
if (!claimA0) throw new Error("CLAIM_A_FAMILY_0 não está em contracts/aid/src/test_fixtures.rs");
/** O conteúdo de um campo-lista da CLAIM_A_FAMILY_0 (entre `campo: [` e o `],` do mesmo recuo). */
function fieldOf(name: string): string {
  const m = claimA0!.match(new RegExp(`\\n    ${name}: \\[([\\s\\S]*?)\\n    \\],`));
  if (!m) throw new Error(`CLAIM_A_FAMILY_0 sem o campo ${name}`);
  return m[1];
}

// loadConfig lê e valida o caatinga.config.ts como o ctg lê (importar o arquivo
// direto faria o tsc exigir os campos que o esquema preenche por padrão).
const config = await loadConfig();
const proofReads = (config.smoke?.reads ?? []).filter((r) => r.contract === "verifier" && r.method === "verify_proof_embedded");

describe("ctg smoke com prova ZK", () => {
  it("usa a ordem de sinais públicos do circuito v3", () => {
    expect(PUBLIC_SIGNAL_ORDER_V3).toEqual(["nullifierHash", "root", "scope", "recipientHash", "criteriaHash"]);
    expect(signals).toHaveLength(5);
  });

  it("a prova aceita é a de contracts/verifier/src/test_fixtures.rs, com os sinais dela, e espera true", () => {
    expect(proofReads).toHaveLength(2);
    const ok = proofReads[0];
    expect(proof.a).toHaveLength(192);
    expect(proof.b).toHaveLength(384);
    expect(JSON.parse(String(ok.args?.proof))).toEqual(proof);
    expect(JSON.parse(String(ok.args?.pub_signals))).toEqual(signals);
    expect(ok.expect).toEqual({ matcher: "equals", value: "true" });
  });

  it("a prova do verifier e do smoke é a CLAIM_A_FAMILY_0 dos testes do aid", () => {
    expect(hexBytes(fieldOf("proof_a")).toString("hex")).toBe(proof.a);
    expect(hexBytes(fieldOf("proof_b")).toString("hex")).toBe(proof.b);
    expect(hexBytes(fieldOf("proof_c")).toString("hex")).toBe(proof.c);
    const aidSignals = [...fieldOf("pub_signals").matchAll(/\[([^\]]*)\]/g)].map((m) => BigInt(`0x${hexBytes(m[1]).toString("hex")}`).toString());
    expect(aidSignals).toHaveLength(5);
    expect(aidSignals).toEqual(signals);
  });

  it("a mesma prova com o hash do destinatário + 1 (e o resto igual) espera false", () => {
    const other = proofReads[1];
    expect(JSON.parse(String(other.args?.proof))).toEqual(proof);
    expect(JSON.parse(String(other.args?.pub_signals))).toEqual([
      ...signals.slice(0, 3),
      (BigInt(signals[3]) + 1n).toString(),
      signals[4],
    ]);
    expect(other.expect).toEqual({ matcher: "equals", value: "false" });
  });
});

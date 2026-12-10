// O `npm run fixtures:aid` grava o cenário do aid em duas cópias: a que os testes do
// contrato compilam (contracts/aid/src/test_fixtures.rs) e a de tests/vectors/. Se alguém
// editar ou regenerar só uma delas, os testes do aid passariam a usar provas diferentes das
// que o resto do repositório cita, sem nenhum aviso. Este teste acusa a divergência.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("cópias das fixtures do aid (npm run fixtures:aid)", () => {
  it("contracts/aid/src/test_fixtures.rs e tests/vectors/aid_v3_fixtures.rs são idênticos byte a byte", () => {
    const aid = readFileSync("contracts/aid/src/test_fixtures.rs");
    const vectors = readFileSync("tests/vectors/aid_v3_fixtures.rs");
    expect(aid.length).toBeGreaterThan(0);
    expect(aid.equals(vectors)).toBe(true);
  });
});

import { describe, expect, it } from "vitest";
import { auditProblems } from "../../scripts/lib/audit.ts";

const stats = (enrolled: number, claimed: number, root = 7n, amount = 10n, paid = amount * BigInt(claimed)) => ({
  enrolled,
  claimed,
  root,
  amount,
  paid,
});
const list = (n: number) => Array.from({ length: n }, (_, i) => BigInt(i + 1));

describe("auditProblems (o que o verify-root acusa)", () => {
  it("nada a acusar quando raiz, lista, saques e totais conferem", () => {
    expect(auditProblems(stats(64, 64), 7n, list(64))).toEqual([]);
  });

  it("acusa raiz que não corresponde aos compromissos publicados", () => {
    expect(auditProblems(stats(64, 3), 8n, list(64))).toEqual([expect.stringContaining("raiz")]);
  });

  it("acusa número de compromissos diferente do registrado na campanha", () => {
    expect(auditProblems(stats(64, 3), 7n, list(63))).toEqual([expect.stringContaining("63")]);
  });

  it("acusa compromisso repetido na lista publicada", () => {
    expect(auditProblems(stats(64, 3), 7n, [...list(63), 5n])).toEqual([expect.stringContaining("repete 1")]);
  });

  it("acusa mais saques que compromissos distintos, mesmo sem passar dos cadastros", () => {
    expect(auditProblems(stats(64, 64), 7n, [...list(63), 5n])).toEqual([
      expect.stringContaining("repete 1"),
      expect.stringContaining("mais saques (64) que compromissos distintos (63)"),
    ]);
  });

  it("chama de sinal de prova forjada só quando a raiz confere", () => {
    expect(auditProblems(stats(64, 70), 7n, list(64))).toEqual([
      expect.stringContaining("mais saques (70) que compromissos distintos (64): sinal de prova forjada"),
    ]);
    const wrongRoot = auditProblems(stats(64, 70), 8n, list(64));
    expect(wrongRoot).toHaveLength(2);
    expect(wrongRoot[1]).toContain("mais saques (70)");
    expect(wrongRoot[1]).not.toContain("prova forjada");
  });

  it("acusa total pago diferente de saques vezes o valor", () => {
    expect(auditProblems(stats(64, 3, 7n, 10n, 31n), 7n, list(64))).toEqual([expect.stringContaining("pago")]);
  });
});

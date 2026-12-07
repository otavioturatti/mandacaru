import { describe, expect, it } from "vitest";
import { auditProblems } from "../../scripts/lib/audit.ts";

const stats = (enrolled: number, claimed: number, root = 7n) => ({
  enrolled,
  claimed,
  root,
});

describe("auditProblems (o que o verify-root acusa)", () => {
  it("nada a acusar quando raiz, cadastros e saques conferem", () => {
    expect(auditProblems(stats(64, 64), 7n, 64)).toEqual([]);
  });

  it("acusa raiz que não corresponde aos compromissos publicados", () => {
    expect(auditProblems(stats(64, 3), 8n, 64)).toEqual([
      expect.stringContaining("raiz"),
    ]);
  });

  it("acusa número de compromissos diferente do registrado na campanha", () => {
    expect(auditProblems(stats(64, 3), 7n, 63)).toEqual([
      expect.stringContaining("63"),
    ]);
  });

  it("acusa mais saques que famílias cadastradas, mesmo com a raiz certa", () => {
    expect(auditProblems(stats(64, 70), 7n, 64)).toEqual([
      expect.stringContaining("mais saques"),
    ]);
  });
});

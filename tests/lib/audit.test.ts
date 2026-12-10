import { describe, expect, it } from "vitest";
import { auditProblems, auditProblemsV3 } from "../../scripts/lib/audit.ts";

const stats = (enrolled: number, claimed: number, root = 7n, amount = 10n, paid = amount * BigInt(claimed)) => ({
  enrolled,
  claimed,
  root,
  amount,
  paid,
});
const list = (n: number) => Array.from({ length: n }, (_, i) => BigInt(i + 1));

describe("auditProblems da v2 (histórico: o verify-root da v3 usa auditProblemsV3)", () => {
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

// O verify-root da v3 (scripts/lib/verify-root.ts) chama esta função para cada campanha.
const statsV3 = (
  o: Partial<{ enrolled: number; claimed: number; root: bigint; amount: bigint; paid: bigint; max_claims: number; criteria_hash: bigint }> = {},
) => {
  const claimed = o.claimed ?? 3;
  const amount = o.amount ?? 10n;
  return {
    enrolled: o.enrolled ?? 64,
    claimed,
    root: o.root ?? 7n,
    amount,
    paid: o.paid ?? amount * BigInt(claimed),
    max_claims: o.max_claims ?? 10,
    criteria_hash: o.criteria_hash ?? 99n,
  };
};

describe("auditProblemsV3 (o que o verify-root acusa)", () => {
  it("nada a acusar quando raiz, folhas, critérios, teto e totais conferem", () => {
    expect(auditProblemsV3(statsV3(), 7n, list(64), 99n)).toEqual([]);
  });

  it("acusa raiz que não corresponde às folhas publicadas até a abertura", () => {
    expect(auditProblemsV3(statsV3(), 8n, list(64), 99n)).toEqual([expect.stringContaining("raiz on-chain")]);
  });

  it("acusa número de folhas até a abertura diferente do registrado", () => {
    expect(auditProblemsV3(statsV3(), 7n, list(63), 99n)).toEqual([expect.stringContaining("63 folhas")]);
  });

  it("acusa hash dos critérios que não é o dos municípios e da renda máxima publicados", () => {
    expect(auditProblemsV3(statsV3(), 7n, list(64), 98n)).toEqual([expect.stringContaining("hash dos critérios")]);
  });

  it("acusa folha repetida no cadastro publicado", () => {
    expect(auditProblemsV3(statsV3(), 7n, [...list(63), 5n], 99n)).toEqual([expect.stringContaining("repete 1 folha")]);
  });

  it("acusa mais saques que o teto da campanha", () => {
    expect(auditProblemsV3(statsV3({ claimed: 11 }), 7n, list(64), 99n)).toEqual([
      expect.stringContaining("mais saques (11) que o teto da campanha (10)"),
    ]);
  });

  it("acusa teto maior que o total de famílias na abertura", () => {
    expect(auditProblemsV3(statsV3({ max_claims: 65 }), 7n, list(64), 99n)).toEqual([
      expect.stringContaining("o teto (65) passa do total de famílias na abertura (64)"),
    ]);
  });

  it("acusa mais saques que folhas distintas, e chama de prova forjada só com a raiz certa", () => {
    const s = statsV3({ enrolled: 4, claimed: 4, max_claims: 4 });
    expect(auditProblemsV3(s, 7n, [1n, 2n, 3n, 3n], 99n)).toEqual([
      expect.stringContaining("repete 1 folha"),
      expect.stringContaining("mais saques (4) que folhas distintas (3): sinal de prova forjada"),
    ]);
    const wrongRoot = auditProblemsV3(s, 8n, [1n, 2n, 3n, 3n], 99n);
    expect(wrongRoot.find((p) => p.includes("mais saques (4)"))).not.toContain("prova forjada");
  });

  it("acusa total pago diferente de saques vezes o valor", () => {
    expect(auditProblemsV3(statsV3({ paid: 31n }), 7n, list(64), 99n)).toEqual([expect.stringContaining("total pago (31)")]);
  });
});

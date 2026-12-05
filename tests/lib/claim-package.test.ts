import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { claimArgs, readClaimPackage, writeClaimPackage } from "../../scripts/lib/claim-package.ts";

// Cada teste usa uma pasta de segredos sintética no tmp; apaga no fim.
afterEach(() => {
  if (process.env.MANDACARU_SECRETS_DIR) rmSync(process.env.MANDACARU_SECRETS_DIR, { recursive: true, force: true });
  delete process.env.MANDACARU_SECRETS_DIR;
});

describe("pacote de saque", () => {
  it("grava, lê e converte para os argumentos do claim, sem segredos da família", () => {
    process.env.MANDACARU_SECRETS_DIR = mkdtempSync(join(tmpdir(), "mandacaru-"));
    const proof = { a: Buffer.alloc(96, 1), b: Buffer.alloc(192, 2), c: Buffer.alloc(96, 3) };
    const path = writeClaimPackage({
      campaignId: 1,
      recipient: "GAEQSCIJBEEQSCIJBEEQSCIJBEEQSCIJBEEQSCIJBEEQSCIJBEEQSH7S",
      nullifierHash: 0xabcdef0123456789n,
      proof,
    });
    expect(statSync(path).mode & 0o077).toBe(0);
    const pkg = readClaimPackage(path);
    expect(Object.keys(pkg).sort()).toEqual(["campaign_id", "nullifier_hash", "proof", "recipient"]);
    const args = claimArgs(pkg);
    expect(args.campaign_id).toBe(1);
    expect(args.nullifier_hash).toBe(0xabcdef0123456789n);
    expect(args.proof.a.equals(proof.a) && args.proof.b.equals(proof.b) && args.proof.c.equals(proof.c)).toBe(true);
  });

  it("recusa prova com tamanho errado", () => {
    expect(() =>
      claimArgs({ campaign_id: 1, recipient: "G", nullifier_hash: "1", proof: { a: "00", b: "00", c: "00" } }),
    ).toThrow();
  });
});

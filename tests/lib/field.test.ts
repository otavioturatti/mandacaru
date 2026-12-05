import { createHash } from "node:crypto";
import { StrKey } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import vectors from "../vectors/encoding.json" with { type: "json" };
import { R, randomField, recipientHashOf, scopeOf, trunc248 } from "../../scripts/lib/field.ts";

const TWO_248 = 1n << 248n;

// XDR escrito à mão, sem passar pelo stellar-sdk, para conferir a codificação:
//   ScVal::Address      = 0x00000012
//   ScAddress::Contract = 0x00000001 + 32 bytes do contrato
//   ScAddress::Account  = 0x00000000 + PublicKey::Ed25519 (0x00000000) + 32 bytes
const contractXdr = (id: string) =>
  Buffer.concat([Buffer.from([0, 0, 0, 0x12, 0, 0, 0, 1]), StrKey.decodeContract(id)]);
const accountXdr = (g: string) =>
  Buffer.concat([Buffer.from([0, 0, 0, 0x12, 0, 0, 0, 0, 0, 0, 0, 0]), StrKey.decodeEd25519PublicKey(g)]);
const u32be = (n: number) => {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
};
const manualTrunc = (bytes: Buffer) => {
  const b = Buffer.from(createHash("sha256").update(bytes).digest());
  b[0] = 0;
  return BigInt("0x" + b.toString("hex"));
};

describe("field", () => {
  it("R é a ordem do campo escalar do BLS12-381", () => {
    expect(R).toBe(0x73eda753299d7d483339d80809a1d80553bda402fffe5bfeffffffff00000001n);
  });

  it("trunc248 zera o byte mais significativo", () => {
    expect(trunc248(new Uint8Array(32).fill(0xff))).toBe(TWO_248 - 1n);
    const b = new Uint8Array(32);
    b[0] = 0xab;
    b[31] = 5;
    expect(trunc248(b)).toBe(5n);
  });

  it("trunc248 recusa entrada que não tem 32 bytes", () => {
    expect(() => trunc248(new Uint8Array(31))).toThrow();
  });

  it("scopeOf = sha256(XDR(Address do aid) || u32 BE), truncado, igual ao vetor compartilhado", () => {
    const manual = manualTrunc(Buffer.concat([contractXdr(vectors.aidContractId), u32be(vectors.campaignId)]));
    expect(manual).toBe(BigInt(vectors.scope));
    expect(scopeOf(vectors.aidContractId, vectors.campaignId)).toBe(manual);
    expect(manual < TWO_248).toBe(true);
  });

  it("scopeOf muda com a campanha", () => {
    expect(scopeOf(vectors.aidContractId, 2)).not.toBe(scopeOf(vectors.aidContractId, 1));
  });

  it("recipientHashOf = sha256(XDR(Address)), truncado, igual ao vetor compartilhado (conta G)", () => {
    const manual = manualTrunc(accountXdr(vectors.recipient));
    expect(manual).toBe(BigInt(vectors.recipientHash));
    expect(recipientHashOf(vectors.recipient)).toBe(manual);
  });

  it("recipientHashOf aceita destinatário contrato (carteira inteligente)", () => {
    expect(recipientHashOf(vectors.aidContractId)).toBe(manualTrunc(contractXdr(vectors.aidContractId)));
  });

  it("randomField devolve valores distintos abaixo de 2^248", () => {
    const a = randomField();
    const b = randomField();
    expect(a).not.toBe(b);
    expect(a < TWO_248 && b < TWO_248).toBe(true);
  });
});

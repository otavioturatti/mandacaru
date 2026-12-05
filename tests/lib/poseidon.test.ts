import { describe, expect, it } from "vitest";
import vectors from "../vectors/poseidon.json" with { type: "json" };
import { poseidon1, poseidon2 } from "../../scripts/lib/poseidon.ts";

// Os vetores vêm da implementação oficial da Stellar (soroban-poseidon 27.0.0),
// gerados por tools/poseidon-vectors. Se o oráculo circom divergir dela, a
// árvore calculada pelos scripts não seria a mesma que um contrato calcularia.
describe("Poseidon255 do circuito bate com o soroban-poseidon oficial", () => {
  for (const v of vectors.h1) {
    it(`poseidon1(${v.in[0].slice(0, 12)})`, async () => {
      expect(await poseidon1(BigInt(v.in[0]))).toBe(BigInt(v.out));
    });
  }
  for (const v of vectors.h2) {
    it(`poseidon2(${v.in[0].slice(0, 12)}, ${v.in[1].slice(0, 12)})`, async () => {
      expect(await poseidon2(BigInt(v.in[0]), BigInt(v.in[1]))).toBe(BigInt(v.out));
    });
  }

  it("recusa valores fora do campo em vez de reduzir módulo R", async () => {
    const R = 0x73eda753299d7d483339d80809a1d80553bda402fffe5bfeffffffff00000001n;
    await expect(poseidon2(R, 0n)).rejects.toThrow(RangeError);
    await expect(poseidon2(0n, R + 1n)).rejects.toThrow(RangeError);
    await expect(poseidon1(-1n)).rejects.toThrow(RangeError);
  });
});

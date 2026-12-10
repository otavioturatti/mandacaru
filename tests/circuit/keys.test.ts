// Ligação entre o circuito publicado e a chave que o verifier implantado usa:
//   main.r1cs + ptau versionado -> circuit_final.zkey   (snarkjs zkey verify)
//   circuit_final.zkey          -> verification_key.json (exportada de novo e comparada)
//   verification_key.json       -> vk.rs embutido no verifier (mesmos bytes)
// Com os três, quem audita não precisa confiar em quem importou a cerimônia
// para saber que a VK implantada é a deste circuito. (As chaves vêm da cerimônia
// MPC do branch cerimonia-v3; em quem é preciso confiar está no THREAT_MODEL.)
import { readFileSync } from "node:fs";
import { afterAll, describe, expect, it } from "vitest";
import * as snarkjs from "snarkjs";
import { serializeVk } from "@caatinga/zk";

const ART = ".artifacts/zk/claim";
const vkJson = JSON.parse(readFileSync(`${ART}/verification_key.json`, "utf8"));

type G1 = { x: Uint8Array; y: Uint8Array };
type G2 = { x: [Uint8Array, Uint8Array]; y: [Uint8Array, Uint8Array] };
const g1 = (p: G1) => Buffer.concat([p.x, p.y]);
const g2 = (p: G2) => Buffer.concat([p.x[0], p.x[1], p.y[0], p.y[1]]);

afterAll(async () => {
  // O snarkjs deixa as threads da curva abertas; sem isto o vitest não encerra.
  await (globalThis as { curve_bls12381?: { terminate(): Promise<void> } }).curve_bls12381?.terminate();
});

describe("chaves do circuito claim", () => {
  it("o vk.rs do verifier codifica exatamente a verification_key.json", () => {
    const src = readFileSync("contracts/verifier/src/vk.rs", "utf8");
    const embedded = Buffer.from([...src.matchAll(/0x([0-9a-f]{2})/g)].map((m) => parseInt(m[1], 16)));
    const s = serializeVk(vkJson) as unknown as { alpha: G1; beta: G2; gamma: G2; delta: G2; ic: G1[] };
    const expected = Buffer.concat([g1(s.alpha), g2(s.beta), g2(s.gamma), g2(s.delta), ...s.ic.map(g1)]);
    expect(s.ic.length).toBe(6); // 5 sinais públicos (v3) + 1
    expect(embedded.length).toBe(expected.length);
    expect(embedded.equals(expected)).toBe(true);
  });

  it("a zkey versionada exporta a mesma verification_key.json", async () => {
    const exported = await snarkjs.zKey.exportVerificationKey(`${ART}/circuit_final.zkey`);
    expect(exported).toEqual(vkJson);
  });

  it("a zkey deriva deste main.r1cs e do ptau versionado (snarkjs zkey verify)", async () => {
    const ok = await snarkjs.zKey.verifyFromR1cs(`${ART}/main.r1cs`, "ceremony/pot14_final.ptau", `${ART}/circuit_final.zkey`);
    expect(ok).toBe(true);
  }, 300_000);
});

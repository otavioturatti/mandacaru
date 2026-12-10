// Só o que os testes e o site usam do snarkjs 0.7.5 (a mesma versão que o Caatinga fixa).
declare module "snarkjs" {
  /** Arquivo em memória, como o fastfile do snarkjs aceita (no navegador e no Node). */
  type MemFile = { type: "mem"; data: Uint8Array };

  export const zKey: {
    verifyFromR1cs(r1csPath: string, ptauPath: string, zkeyPath: string, logger?: unknown): Promise<boolean>;
    exportVerificationKey(zkeyPath: string): Promise<unknown>;
  };

  export const groth16: {
    fullProve(
      input: Record<string, unknown>,
      wasm: string | MemFile,
      zkey: string | MemFile,
      logger?: unknown,
    ): Promise<{
      proof: {
        pi_a: [string, string, string];
        pi_b: [[string, string], [string, string]];
        pi_c: [string, string, string];
        protocol: string;
        curve: string;
      };
      publicSignals: string[];
    }>;
    verify(vk: unknown, publicSignals: string[], proof: unknown, logger?: unknown): Promise<boolean>;
  };
}

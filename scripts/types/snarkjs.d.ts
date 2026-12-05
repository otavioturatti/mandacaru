// Só o que os testes usam do snarkjs 0.7.5 (a mesma versão que o Caatinga fixa).
declare module "snarkjs" {
  export const zKey: {
    verifyFromR1cs(r1csPath: string, ptauPath: string, zkeyPath: string, logger?: unknown): Promise<boolean>;
    exportVerificationKey(zkeyPath: string): Promise<unknown>;
  };
}

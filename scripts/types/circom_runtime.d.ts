// Só o que o site usa do circom_runtime 0.1.28 (dependência do snarkjs 0.7.5): o mesmo
// calculador de witness que o circom gera em witness_calculator.js, em ESM.
declare module "circom_runtime" {
  export function WitnessCalculatorBuilder(
    code: Uint8Array | ArrayBuffer,
    options?: { memorySize?: number },
  ): Promise<{ calculateWitness(input: Record<string, unknown>, sanityCheck: boolean): Promise<bigint[]> }>;
}

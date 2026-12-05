import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

/**
 * Acha o binário do circom: variável CIRCOM, depois `circom` no PATH, depois a
 * cópia que o próprio Caatinga instala em ~/.caatinga/zk-tools/circom/<versão>/.
 */
export function findCircom(): string {
  if (process.env.CIRCOM) return process.env.CIRCOM;
  try {
    execFileSync("circom", ["--version"], { stdio: "ignore" });
    return "circom";
  } catch {
    // segue para a cópia do Caatinga
  }
  const base = join(homedir(), ".caatinga", "zk-tools", "circom");
  if (existsSync(base)) {
    for (const version of readdirSync(base).sort().reverse()) {
      const bin = join(base, version, "circom-linux-amd64");
      if (existsSync(bin)) return bin;
    }
  }
  // Não sugerir `ctg zk build`: com a cerimônia de dev ele gera chaves novas, e as provas
  // deixam de bater com o verifier implantado.
  throw new Error(
    "circom não encontrado: instale o circom 2.1.9 (README, passo 1) ou defina CIRCOM. " +
      "Não rode `ctg zk build`: ele gera chaves novas e as provas deixam de valer no verifier implantado.",
  );
}

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Roda `fn` com uma pasta temporária 0700 fora do repositório e a apaga no fim,
 * dê certo ou não. Se o processo receber Ctrl+C (SIGINT) ou SIGTERM no meio,
 * a pasta também é apagada antes de sair. Serve para o input da prova, que
 * carrega os segredos da família.
 */
export async function withSecretDir<T>(fn: (dir: string) => Promise<T>): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), "mandacaru-"));
  const clean = () => rmSync(dir, { recursive: true, force: true });
  const onSignal = (signal: NodeJS.Signals) => {
    clean();
    process.exit(signal === "SIGINT" ? 130 : 143);
  };
  process.once("SIGINT", onSignal);
  process.once("SIGTERM", onSignal);
  try {
    return await fn(dir);
  } finally {
    process.off("SIGINT", onSignal);
    process.off("SIGTERM", onSignal);
    clean();
  }
}

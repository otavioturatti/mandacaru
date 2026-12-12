import { spawn } from "node:child_process";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { describe, expect, it } from "vitest";
import { withSecretDir } from "../../scripts/lib/secret-dir.ts";

// Processo filho que entra no withSecretDir, imprime a pasta e fica parado, como uma prova em andamento.
const HOLD = `
import { withSecretDir } from "./scripts/lib/secret-dir.ts";
setInterval(() => {}, 1000);
await withSecretDir(async (dir) => {
  console.log(dir);
  await new Promise(() => {});
});
`;

/** Interrompe o filho com `signal` no meio da "prova" e conta o que aconteceu com a pasta. */
async function interrupt(signal: NodeJS.Signals) {
  const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", HOLD], {
    stdio: ["ignore", "pipe", "inherit"],
  });
  const exited = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((done) =>
    child.once("exit", (code, sig) => done({ code, signal: sig })),
  );
  const dir = await new Promise<string>((done, fail) => {
    createInterface({ input: child.stdout! }).once("line", done);
    void exited.then(() => fail(new Error("o processo saiu antes de criar a pasta")));
  });
  const existedBefore = existsSync(dir);
  child.kill(signal);
  // Se o sinal for ignorado, o filho ficaria parado para sempre: mata à força e o teste falha.
  const guard = setTimeout(() => child.kill("SIGKILL"), 30_000);
  const result = await exited;
  clearTimeout(guard);
  return { existedBefore, existsAfter: existsSync(dir), ...result };
}

describe("withSecretDir (onde o input com os segredos da família vive durante a prova)", () => {
  it("cria uma pasta 0700 fora do repositório, dentro do tmp do sistema", async () => {
    await withSecretDir(async (dir) => {
      expect(resolve(dir).startsWith(resolve(tmpdir()))).toBe(true);
      expect(resolve(dir).startsWith(resolve(process.cwd()))).toBe(false);
      expect(statSync(dir).mode & 0o777).toBe(0o700);
    });
  });

  it("apaga a pasta e o que tiver dentro quando a função termina", async () => {
    let seen = "";
    const out = await withSecretDir(async (dir) => {
      seen = dir;
      writeFileSync(join(dir, "input.json"), "{}");
      return readFileSync(join(dir, "input.json"), "utf8");
    });
    expect(out).toBe("{}");
    expect(existsSync(seen)).toBe(false);
  });

  it("apaga a pasta também quando a função falha, e repassa o erro", async () => {
    let seen = "";
    await expect(
      withSecretDir(async (dir) => {
        seen = dir;
        writeFileSync(join(dir, "input.json"), "{}");
        throw new Error("prova falhou");
      }),
    ).rejects.toThrow("prova falhou");
    expect(existsSync(seen)).toBe(false);
  });

  it.each([
    ["SIGINT", 130],
    ["SIGTERM", 143],
  ] as const)("um %s no meio da prova apaga a pasta e encerra o processo com código %i", async (signal, code) => {
    const r = await interrupt(signal);
    expect(r.existedBefore).toBe(true);
    expect(r.code).toBe(code);
    expect(r.existsAfter).toBe(false);
  }, 120_000);

  it("depois da prova, os handlers de sinal saem (o processo volta ao comportamento normal)", async () => {
    const base = { int: process.listenerCount("SIGINT"), term: process.listenerCount("SIGTERM") };
    await withSecretDir(async () => {
      expect(process.listenerCount("SIGINT")).toBe(base.int + 1);
      expect(process.listenerCount("SIGTERM")).toBe(base.term + 1);
    });
    expect(process.listenerCount("SIGINT")).toBe(base.int);
    expect(process.listenerCount("SIGTERM")).toBe(base.term);
  });
});

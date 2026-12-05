import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { withSecretDir } from "../../scripts/lib/secret-dir.ts";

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

  it("durante a prova, Ctrl+C (SIGINT) e SIGTERM limpam a pasta; depois os handlers saem", async () => {
    const base = { int: process.listenerCount("SIGINT"), term: process.listenerCount("SIGTERM") };
    await withSecretDir(async () => {
      expect(process.listenerCount("SIGINT")).toBe(base.int + 1);
      expect(process.listenerCount("SIGTERM")).toBe(base.term + 1);
    });
    expect(process.listenerCount("SIGINT")).toBe(base.int);
    expect(process.listenerCount("SIGTERM")).toBe(base.term);
  });
});

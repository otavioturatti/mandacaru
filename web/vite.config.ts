// Site estático do Mandacaru (GitHub Pages, em /mandacaru/).
//
//   npm run site:dev | site:build | site:preview
//
// Os arquivos do circuito não são copiados para o git: o build serve e publica os
// mesmos de .artifacts/zk/claim/ (versionados) e de build/hash2_js/ (de
// `npm run circuit:hash2`), e grava o sha256 de cada um para o navegador conferir.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..");

const ZK_FILES = {
  "zk/hash2.wasm": "build/hash2_js/hash2.wasm",
  "zk/claim.wasm": ".artifacts/zk/claim/main_js/main.wasm",
  "zk/claim.zkey": ".artifacts/zk/claim/circuit_final.zkey",
} as const;

function read(source: string): Buffer {
  const file = resolve(repo, source);
  if (!existsSync(file)) {
    throw new Error(`${source} não existe${source.startsWith("build/") ? ": rode `npm run circuit:hash2`" : ""}`);
  }
  return readFileSync(file);
}

const zkFiles = Object.fromEntries(
  Object.entries(ZK_FILES).map(([name, source]) => {
    const bytes = read(source);
    return [name, { source, sha256: createHash("sha256").update(bytes).digest("hex"), bytes: bytes.length }];
  }),
);

/** Serve os arquivos do circuito no `vite dev` e os publica no build, sem cópia no git. */
function zkArtifacts(): Plugin {
  return {
    name: "mandacaru-zk-artifacts",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? "").split("?")[0].replace(/^\/mandacaru\//, "");
        const source = ZK_FILES[path as keyof typeof ZK_FILES];
        if (!source) return next();
        res.setHeader("content-type", path.endsWith(".wasm") ? "application/wasm" : "application/octet-stream");
        res.end(read(source));
      });
    },
    generateBundle() {
      for (const [name, source] of Object.entries(ZK_FILES)) {
        this.emitFile({ type: "asset", fileName: name, source: read(source) });
      }
    },
  };
}

export default defineConfig({
  root: here,
  base: "/mandacaru/",
  plugins: [zkArtifacts()],
  define: { __ZK_FILES__: JSON.stringify(zkFiles) },
  // O stellar-sdk sozinho passa de 500 kB; o snarkjs vem num pedaço à parte, só na primeira prova.
  build: { outDir: "dist", emptyOutDir: true, target: "es2022", chunkSizeWarningLimit: 800 },
  server: { fs: { allow: [repo] } },
});

/// <reference types="vite/client" />

/** Arquivos do circuito servidos pelo site, com o sha256 calculado no build (web/vite.config.ts). */
declare const __ZK_FILES__: Record<
  "zk/hash2.wasm" | "zk/claim.wasm" | "zk/claim.zkey",
  { source: string; sha256: string; bytes: number }
>;

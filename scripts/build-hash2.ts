// Compila circuits/hash2 para build/hash2_js (witness em WASM, campo BLS12-381).
import { mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { findCircom } from "./lib/circom.ts";

mkdirSync("build", { recursive: true });
execFileSync(findCircom(), ["circuits/hash2/hash2.circom", "-p", "bls12381", "--wasm", "-o", "build"], {
  stdio: ["ignore", "ignore", "inherit"],
});
console.log("build/hash2_js pronto");

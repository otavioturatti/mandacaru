// Compila circuits/hash2 para build/hash2_js (witness em WASM, campo BLS12-381).
import { mkdirSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { findCircom } from "./lib/circom.ts";

mkdirSync("build", { recursive: true });
execFileSync(findCircom(), ["circuits/hash2/hash2.circom", "-p", "bls12381", "--wasm", "-o", "build"], {
  stdio: ["ignore", "ignore", "inherit"],
});
// O witness_calculator.js gerado pelo circom é CommonJS; o projeto é "type": "module".
writeFileSync("build/hash2_js/package.json", '{ "type": "commonjs" }\n');
console.log("build/hash2_js pronto");

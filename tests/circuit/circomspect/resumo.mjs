// Resume o SARIF do circomspect numa linha por achado, em ordem fixa.
//
// O circomspect 0.9.0 analisa os templates numa ordem diferente a cada execução, então
// a saída em texto não serve para comparar com um arquivo versionado. O SARIF, com os
// achados ordenados por arquivo, linha e coluna, serve.
//
// Uso: node tests/circuit/circomspect/resumo.mjs <achados.sarif> <raiz do repositório>
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [sarifPath, raizArg] = process.argv.slice(2);
if (!sarifPath || !raizArg) {
  console.error("uso: node resumo.mjs <achados.sarif> <raiz do repositório>");
  process.exit(2);
}
const raiz = path.resolve(raizArg);
const sarif = JSON.parse(readFileSync(sarifPath, "utf8"));

function local(loc) {
  const fisico = loc.physicalLocation;
  const arquivo = fileURLToPath(fisico.artifactLocation.uri);
  const relativo = path.relative(raiz, arquivo);
  if (relativo.startsWith("..") || path.isAbsolute(relativo)) {
    throw new Error(`achado fora do repositório: ${arquivo}`);
  }
  const r = fisico.region;
  return { arquivo: relativo.split(path.sep).join("/"), linha: r.startLine, coluna: r.startColumn };
}

const achados = [];
for (const run of sarif.runs) {
  for (const res of run.results) {
    const [primeiro] = res.locations ?? [];
    const onde = primeiro ? local(primeiro) : { arquivo: "(sem local)", linha: 0, coluna: 0 };
    const detalhe = primeiro?.message?.text ? ` [${primeiro.message.text}]` : "";
    achados.push({
      ...onde,
      texto: `${onde.arquivo}:${onde.linha}:${onde.coluna} ${res.level} ${res.ruleId} ${res.message.text}${detalhe}`,
    });
  }
}

achados.sort(
  (a, b) =>
    a.arquivo.localeCompare(b.arquivo) ||
    a.linha - b.linha ||
    a.coluna - b.coluna ||
    a.texto.localeCompare(b.texto),
);

for (const a of achados) console.log(a.texto);
const porNivel = {};
for (const run of sarif.runs) for (const res of run.results) porNivel[res.level] = (porNivel[res.level] ?? 0) + 1;
const contagem = Object.keys(porNivel)
  .sort()
  .map((nivel) => `${porNivel[nivel]} ${nivel}`)
  .join(", ");
console.log(`total: ${achados.length} achados (${contagem || "nenhum"})`);

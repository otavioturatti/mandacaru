// Ataque: sacar de novo usando nullifier + R. Na conversão para Fr feita
// pelo aid vira o mesmo número (redução módulo R, issue #339 do Caatinga), mas seria outra chave de
// gasto. Esperado: NonCanonicalNullifier (#5).
//
//   npm run attack:alias
import { R } from "../lib/field.ts";
import { expectRejected, spentPackage } from "./common.ts";

const spent = await spentPackage();
const aliased = { ...spent, nullifier_hash: spent.nullifier_hash + R };
console.log(`nullifier gasto ${spent.nullifier_hash.toString(16).slice(0, 12)}..., tentando com + R`);
await expectRejected("nullifier com alias (n + R)", aliased, "NonCanonicalNullifier", spent);

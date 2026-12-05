// Ataque: reenviar um saque que já aconteceu (mesma prova, mesmo nullifier).
// Esperado: AlreadyClaimed (#7), ninguém recebe de novo.
//
//   npm run attack:replay
import { expectRejected, spentPackage } from "./common.ts";

await expectRejected("saque repetido", await spentPackage(), "AlreadyClaimed");

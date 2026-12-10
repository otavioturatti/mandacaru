import { randomBytes } from "node:crypto";

// A parte pura (escopo, destinatário, truncagem) vive em shared/encoding.ts, que o site
// (web/) também usa; aqui fica o que depende do Node.
export { PUBLIC_SIGNAL_ORDER, R, recipientHashOf, scopeOf, trunc248 } from "./shared/encoding.ts";

/** Elemento aleatório do campo com 31 bytes de entropia (248 bits). */
export function randomField(): bigint {
  return BigInt("0x" + randomBytes(31).toString("hex"));
}

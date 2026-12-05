import { createHash, randomBytes } from "node:crypto";
import { Address } from "@stellar/stellar-sdk";

/** Ordem do campo escalar do BLS12-381 (onde vivem os sinais do circuito). */
export const R = 0x73eda753299d7d483339d80809a1d80553bda402fffe5bfeffffffff00000001n;

/** Ordem dos sinais públicos no public.json e no verificador (conferida pelo .sym do circuito). */
export const PUBLIC_SIGNAL_ORDER = ["nullifierHash", "root", "scope", "recipientHash"] as const;

/** Lê 32 bytes big-endian com o byte mais significativo zerado: sempre < 2^248 < R. */
export function trunc248(bytes: Uint8Array): bigint {
  if (bytes.length !== 32) throw new RangeError(`trunc248 espera 32 bytes, recebeu ${bytes.length}`);
  const b = Buffer.from(bytes);
  b[0] = 0;
  return BigInt("0x" + b.toString("hex"));
}

const sha256 = (data: Uint8Array) => createHash("sha256").update(data).digest();

/** XDR do ScVal::Address, a mesma sequência que `Address::to_xdr` produz no contrato. */
function addressXdr(address: string): Buffer {
  return new Address(address).toScVal().toXDR();
}

/** Escopo do nullifier: sha256(XDR(Address do aid) || campaign_id u32 big-endian), truncado. */
export function scopeOf(aidContractId: string, campaignId: number): bigint {
  if (!Number.isInteger(campaignId) || campaignId < 0 || campaignId > 0xffffffff) {
    throw new RangeError(`campaign_id fora de u32: ${campaignId}`);
  }
  const id = Buffer.alloc(4);
  id.writeUInt32BE(campaignId);
  return trunc248(sha256(Buffer.concat([addressXdr(aidContractId), id])));
}

/** Destinatário amarrado na prova: sha256(XDR(Address)), truncado. */
export function recipientHashOf(address: string): bigint {
  return trunc248(sha256(addressXdr(address)));
}

/** Elemento aleatório do campo com 31 bytes de entropia (248 bits). */
export function randomField(): bigint {
  return BigInt("0x" + randomBytes(31).toString("hex"));
}

// Parte pura de field.ts, sem dependência do Node: usada pelos scripts e pelo site (web/).
// O comportamento é o mesmo de antes; tests/lib/field.test.ts confere contra os vetores.
import { Address, hash } from "@stellar/stellar-sdk";

/** Ordem do campo escalar do BLS12-381 (onde vivem os sinais do circuito). */
export const R = 0x73eda753299d7d483339d80809a1d80553bda402fffe5bfeffffffff00000001n;

/** Ordem dos sinais públicos no public.json e no verificador (conferida pelo .sym do circuito). */
export const PUBLIC_SIGNAL_ORDER = ["nullifierHash", "root", "scope", "recipientHash"] as const;

/** Bytes em hexadecimal, dois dígitos por byte. */
export function toHex(bytes: Uint8Array): string {
  let out = "";
  for (const b of bytes) out += b.toString(16).padStart(2, "0");
  return out;
}

/** Lê 32 bytes big-endian com o byte mais significativo zerado: sempre < 2^248 < R. */
export function trunc248(bytes: Uint8Array): bigint {
  if (bytes.length !== 32) throw new RangeError(`trunc248 espera 32 bytes, recebeu ${bytes.length}`);
  const b = Uint8Array.from(bytes);
  b[0] = 0;
  return BigInt("0x" + toHex(b));
}

const sha256 = (data: Uint8Array): Uint8Array => Uint8Array.from(hash(data as Parameters<typeof hash>[0]));

/** XDR do ScVal::Address, a mesma sequência que `Address::to_xdr` produz no contrato. */
function addressXdr(address: string): Uint8Array {
  return Uint8Array.from(new Address(address).toScVal().toXDR());
}

/** Escopo do nullifier: sha256(XDR(Address do aid) || campaign_id u32 big-endian), truncado. */
export function scopeOf(aidContractId: string, campaignId: number): bigint {
  if (!Number.isInteger(campaignId) || campaignId < 0 || campaignId > 0xffffffff) {
    throw new RangeError(`campaign_id fora de u32: ${campaignId}`);
  }
  const address = addressXdr(aidContractId);
  const data = new Uint8Array(address.length + 4);
  data.set(address, 0);
  new DataView(data.buffer).setUint32(address.length, campaignId, false);
  return trunc248(sha256(data));
}

/** Destinatário amarrado na prova: sha256(XDR(Address)), truncado. */
export function recipientHashOf(address: string): bigint {
  return trunc248(sha256(addressXdr(address)));
}

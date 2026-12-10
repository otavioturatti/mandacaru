// Parte pura do saque (entradas da prova, bytes da prova, pacote do relayer e argumentos
// do `claim`), sem dependência do Node: usada pelos scripts (claim-input.ts, proof.ts,
// claim-package.ts, attack/common.ts) e pelo site (web/). O `Buffer` vem do pacote
// "buffer": no Node é o próprio Buffer do Node; no navegador, o mesmo que o stellar-sdk usa.
import { Buffer } from "buffer";
import type { SerializedProof } from "@caatinga/zk/browser";
import type { MerklePath } from "./tree.ts";

/** Entradas do circuito claim, em decimal, com os mesmos nomes dos sinais. */
export type ClaimInput = {
  nullifierKey: string;
  secret: string;
  pathSiblings: string[];
  leafIndex: string;
  root: string;
  scope: string;
  recipientHash: string;
};

/** Os dois segredos da família (o `Family` dos scripts serve aqui). */
export type FamilySecrets = { nullifierKey: bigint; secret: bigint };

export function claimInput(
  f: FamilySecrets,
  path: MerklePath,
  root: bigint,
  scope: bigint,
  recipientHash: bigint,
): ClaimInput {
  return {
    nullifierKey: f.nullifierKey.toString(),
    secret: f.secret.toString(),
    pathSiblings: path.siblings.map(String),
    leafIndex: path.index.toString(),
    root: root.toString(),
    scope: scope.toString(),
    recipientHash: recipientHash.toString(),
  };
}

/** Prova no formato do contrato: G1 com 96 bytes (x||y), G2 com 192 bytes. */
export type ProofBytes = { a: Buffer; b: Buffer; c: Buffer };

/** Junta os pontos que o serializeProof do Caatinga devolve nos bytes que o host Soroban espera. */
export function proofBytesFrom(s: SerializedProof): ProofBytes {
  return {
    a: Buffer.concat([s.a.x, s.a.y]),
    b: Buffer.concat([s.b.x[0], s.b.x[1], s.b.y[0], s.b.y[1]]),
    c: Buffer.concat([s.c.x, s.c.y]),
  };
}

/**
 * O que a família entrega ao relayer: campanha, destinatário, nullifier e prova.
 * Nenhum segredo da família vai aqui; o relayer não descobre qual família é.
 */
export type ClaimPackage = {
  campaign_id: number;
  recipient: string;
  nullifier_hash: string;
  proof: { a: string; b: string; c: string };
};

/** Monta o pacote do relayer (os bytes da prova em hexadecimal). */
export function claimPackage(p: {
  campaignId: number;
  recipient: string;
  nullifierHash: bigint;
  proof: ProofBytes;
}): ClaimPackage {
  return {
    campaign_id: p.campaignId,
    recipient: p.recipient,
    nullifier_hash: p.nullifierHash.toString(),
    proof: {
      a: Buffer.from(p.proof.a).toString("hex"),
      b: Buffer.from(p.proof.b).toString("hex"),
      c: Buffer.from(p.proof.c).toString("hex"),
    },
  };
}

/** Argumentos do método claim do contrato aid. */
export function claimArgs(pkg: ClaimPackage) {
  const bytes = (hex: string, len: number, name: string) => {
    const b = Buffer.from(hex, "hex");
    if (b.length !== len) throw new Error(`proof.${name} deveria ter ${len} bytes, tem ${b.length}`);
    return b;
  };
  return {
    campaign_id: pkg.campaign_id,
    recipient: pkg.recipient,
    nullifier_hash: BigInt(pkg.nullifier_hash),
    proof: { a: bytes(pkg.proof.a, 96, "a"), b: bytes(pkg.proof.b, 192, "b"), c: bytes(pkg.proof.c, 96, "c") },
  };
}

export type ClaimArgs = ReturnType<typeof claimArgs>;

/**
 * Prova forjada: mesmos pontos de uma prova real, com C trocado por A. Os três
 * continuam pontos válidos da curva (nada de erro de codificação), mas a equação
 * de verificação do Groth16 não fecha, então o verifier devolve false.
 */
export function forged(args: ClaimArgs): ClaimArgs {
  const copy = claimArgsCopy(args);
  copy.proof.c = Buffer.from(copy.proof.a);
  return copy;
}

function claimArgsCopy(args: ClaimArgs): ClaimArgs {
  return {
    ...args,
    proof: { a: Buffer.from(args.proof.a), b: Buffer.from(args.proof.b), c: Buffer.from(args.proof.c) },
  };
}

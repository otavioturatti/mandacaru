/** CampaignStats do contrato aid, como o cliente do stellar-sdk devolve. */
export type CampaignStats = {
  enrolled: number;
  claimed: number;
  paid: bigint;
  amount: bigint;
  /** Saldo da campanha: doações menos saques e devoluções. */
  balance: bigint;
  /** Último instante (timestamp do ledger, em segundos) em que se pode sacar. */
  claim_until: bigint;
  root: bigint;
  open: boolean;
};

/** Valor por família na campanha da demo: 500 BRLt (7 casas decimais). */
export const DEMO_AMOUNT = 5_000_000_000n;

/** Compromissos por página de `commitments(campaign_id, page)` (PAGE_SIZE do contrato). */
export const PAGE_SIZE = 256;

/** Cadastros por campanha: a capacidade da árvore de profundidade 16 (MAX_ENROLLED do contrato). */
export const MAX_ENROLLED = 65_536;

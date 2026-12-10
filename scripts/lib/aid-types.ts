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

/**
 * CampaignStats do aid v3: além dos totais, o teto de saques, os critérios (códigos IBGE
 * na ordem da abertura e renda máxima por pessoa, em centavos) e o hash deles, o 5º
 * sinal público da prova. `enrolled` é o total do cadastro único quando a campanha abriu.
 */
export type CampaignStatsV3 = CampaignStats & {
  max_claims: number;
  municipios: number[];
  renda_max: number;
  criteria_hash: bigint;
};

/** RegistryStats do aid v3: total e raiz atual do cadastro único. */
export type RegistryStats = { enrolled: number; root: bigint };

/** Valor por família na campanha da demo: 500 BRLt (7 casas decimais). */
export const DEMO_AMOUNT = 5_000_000_000n;

/** Folhas por página de `leaves(page)` na v3 (`commitments(campaign_id, page)` na v2): o PAGE_SIZE do contrato. */
export const PAGE_SIZE = 256;

/** Capacidade do cadastro (por campanha na v2): a árvore de profundidade 16 (MAX_ENROLLED do contrato). */
export const MAX_ENROLLED = 65_536;

/** CampaignStats do contrato aid, como o cliente do stellar-sdk devolve. */
export type CampaignStats = {
  enrolled: number;
  claimed: number;
  paid: bigint;
  amount: bigint;
  root: bigint;
  open: boolean;
};

/** Valor por família na campanha da demo: 500 BRLt (7 casas decimais). */
export const DEMO_AMOUNT = 5_000_000_000n;

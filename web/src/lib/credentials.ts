// Credenciais de demonstração: os segredos das 100 famílias sintéticas da campanha do
// site, publicados de propósito. É a única exceção ao sigilo do projeto e vale só para
// essa campanha; as famílias das campanhas 1 a 3 ficam em .secrets/ e não saem de lá.

/** O arquivo web/public/demo/credenciais-campanha-<id>.json. */
export type DemoCredentialsFile = {
  aviso: string;
  notice: string;
  network: "testnet";
  aid: string;
  campaign_id: number;
  amount_per_family: string;
  generated_by: string;
  credentials: { family: number; nullifierKey: string; secret: string; commitment: string }[];
};

export type Credential = { family: number; nullifierKey: bigint; secret: bigint; commitment: bigint };

/** Lê e confere o arquivo: rede, contrato e campanha esperados, famílias numeradas de 1 a N. */
export function parseDemoCredentials(
  data: unknown,
  expected: { aid: string; campaignId: number },
): Credential[] {
  const f = data as Partial<DemoCredentialsFile>;
  if (f?.network !== "testnet" || f.aid !== expected.aid || f.campaign_id !== expected.campaignId) {
    throw new Error("o arquivo de credenciais não é o da campanha de demonstração deste aid");
  }
  if (!Array.isArray(f.credentials) || f.credentials.length === 0) {
    throw new Error("o arquivo de credenciais está vazio");
  }
  return f.credentials.map((c, i) => {
    if (c.family !== i + 1) throw new Error(`credencial fora de ordem na posição ${i + 1}`);
    return {
      family: c.family,
      nullifierKey: BigInt(c.nullifierKey),
      secret: BigInt(c.secret),
      commitment: BigInt(c.commitment),
    };
  });
}

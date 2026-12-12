// Credenciais de demonstração da v3: os segredos de 100 famílias sintéticas do cadastro
// único (70 que se encaixam nas regras da campanha do site e 30 que não), publicados de
// propósito, com o município e a renda que o órgão cadastrou. É a única exceção ao sigilo
// do projeto e vale só para essas famílias; as demais ficam em .secrets/ e não saem de lá.
// Como o cadastro só cresce, estas folhas entram em toda campanha deste aid aberta depois
// delas: com os segredos públicos, o aid da testnet é só de demonstração.
import { CodedError } from "../../../scripts/lib/shared/coded-error.ts";

/** O arquivo web/public/demo/v3/credenciais-campanha-<id>.json (só o que o site lê). */
export type DemoCredentialsFile = {
  aviso: string;
  notice: string;
  version: 3;
  network: "testnet";
  contracts: { aid: string; verifier: string; token: string };
  campaign: { campaign_id: number; name: string; amount_per_family: string };
  generated_by: string;
  credentials: {
    family: number;
    leaf_index: number;
    nullifierKey: string;
    secret: string;
    commitment: string;
    municipio: number;
    municipio_nome: string;
    renda_centavos: number;
    leaf: string;
    eligible: boolean;
    why_not?: string;
  }[];
};

export type Credential = {
  /** Número da credencial no site (1 a N, a ordem do arquivo). */
  number: number;
  /** Número da família no cadastro único (a folha dela é a `family`-ésima). */
  family: number;
  nullifierKey: bigint;
  secret: bigint;
  /** P2(nullifierKey, secret): o que a família entregou ao órgão. */
  commitment: bigint;
  /** Código IBGE do município cadastrado. */
  municipio: number;
  /** Renda mensal por pessoa cadastrada, em centavos. */
  renda: number;
  /** A folha publicada, segundo o arquivo (o navegador recalcula antes de provar). */
  leaf: bigint;
};

/** Lê e confere o arquivo: versão, rede, contrato e campanha esperados, credenciais completas. */
export function parseDemoCredentials(data: unknown, expected: { aid: string; campaignId: number }): Credential[] {
  const f = data as Partial<DemoCredentialsFile>;
  if (
    f?.version !== 3 ||
    f.network !== "testnet" ||
    f.contracts?.aid !== expected.aid ||
    f.campaign?.campaign_id !== expected.campaignId
  ) {
    throw new CodedError("credentialsOther", "o arquivo de credenciais não é o da campanha de demonstração deste aid");
  }
  if (!Array.isArray(f.credentials) || f.credentials.length === 0) {
    throw new CodedError("credentialsEmpty", "o arquivo de credenciais está vazio");
  }
  const seen = new Set<number>();
  return f.credentials.map((c, i) => {
    const whole = (x: unknown) => Number.isSafeInteger(x) && (x as number) >= 0;
    if (!whole(c.family) || seen.has(c.family) || !whole(c.municipio) || !whole(c.renda_centavos)) {
      throw new CodedError("credentialIncomplete", `credencial incompleta na posição ${i + 1}`, { position: i + 1 });
    }
    seen.add(c.family);
    return {
      number: i + 1,
      family: c.family,
      nullifierKey: BigInt(c.nullifierKey),
      secret: BigInt(c.secret),
      commitment: BigInt(c.commitment),
      municipio: c.municipio,
      renda: c.renda_centavos,
      leaf: BigInt(c.leaf),
    };
  });
}

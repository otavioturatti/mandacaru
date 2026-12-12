// Dados da demonstração da v3 na testnet: municípios, campanhas e os lotes de famílias
// sintéticas do cadastro único. Nada aqui é segredo: os segredos de cada família são
// sorteados na hora do cadastro e ficam em .secrets/ (registry-store.ts).
//
// Códigos IBGE de 7 dígitos e mesorregiões conferidos na API de localidades do IBGE
// (https://servicodados.ibge.gov.br/api/v1/localidades/municipios) em 10/12/2026.
// Os limites de renda são escolhas da demonstração, não limites oficiais de programa nenhum.
import { fitsCriteria, type Criteria, type FamilyAttributes } from "./shared/registry.ts";

export type Municipio = { code: number; nome: string; uf: string; mesorregiao: string };

const m = (code: number, nome: string, uf: string, mesorregiao: string): Municipio => ({ code, nome, uf, mesorregiao });

export const MUNICIPIOS = {
  canoas: m(4304606, "Canoas", "RS", "Metropolitana de Porto Alegre"),
  eldoradoDoSul: m(4306767, "Eldorado do Sul", "RS", "Metropolitana de Porto Alegre"),
  saoLeopoldo: m(4318705, "São Leopoldo", "RS", "Metropolitana de Porto Alegre"),
  portoAlegre: m(4314902, "Porto Alegre", "RS", "Metropolitana de Porto Alegre"),
  novoHamburgo: m(4313409, "Novo Hamburgo", "RS", "Metropolitana de Porto Alegre"),
  gramado: m(4309100, "Gramado", "RS", "Metropolitana de Porto Alegre"),
  lajeado: m(4311403, "Lajeado", "RS", "Centro Oriental Rio-grandense"),
  encantado: m(4306809, "Encantado", "RS", "Centro Oriental Rio-grandense"),
  cruzeiroDoSul: m(4306205, "Cruzeiro do Sul", "RS", "Centro Oriental Rio-grandense"),
  crateus: m(2304103, "Crateús", "CE", "Sertões Cearenses"),
  quixada: m(2311306, "Quixadá", "CE", "Sertões Cearenses"),
  taua: m(2313302, "Tauá", "CE", "Sertões Cearenses"),
  patos: m(2510808, "Patos", "PB", "Sertão Paraibano"),
  sousa: m(2516201, "Sousa", "PB", "Sertão Paraibano"),
  arcoverde: m(2601201, "Arcoverde", "PE", "Sertão Pernambucano"),
  salgueiro: m(2612208, "Salgueiro", "PE", "Sertão Pernambucano"),
  serraTalhada: m(2613909, "Serra Talhada", "PE", "Sertão Pernambucano"),
  petrolina: m(2611101, "Petrolina", "PE", "São Francisco Pernambucano"),
  juazeiro: m(2918407, "Juazeiro", "BA", "Vale São-Franciscano da Bahia"),
  fortaleza: m(2304400, "Fortaleza", "CE", "Metropolitana de Fortaleza"),
  recife: m(2611606, "Recife", "PE", "Metropolitana de Recife"),
  salvador: m(2927408, "Salvador", "BA", "Metropolitana de Salvador"),
  curitiba: m(4106902, "Curitiba", "PR", "Metropolitana de Curitiba"),
  saoPaulo: m(3550308, "São Paulo", "SP", "Metropolitana de São Paulo"),
} as const;

type Key = keyof typeof MUNICIPIOS;
const M = MUNICIPIOS;

/** Nome legível de um código IBGE ("Canoas/RS"), ou o próprio código. */
export function municipioName(code: number): string {
  const found = Object.values(MUNICIPIOS).find((x) => x.code === code);
  return found ? `${found.nome}/${found.uf}` : String(code);
}

/** Renda em centavos como "R$ 450,00". */
export function reais(centavos: number): string {
  return `R$ ${(centavos / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export type CampaignDef = Criteria & {
  id: number;
  nome: string;
  /** Valor por família, em BRLt inteiros. */
  amount: number;
  /** Prazo de saque, em dias a partir da abertura. */
  days: number;
  /** Lote do cadastro depois do qual a campanha abre (a raiz é a do cadastro naquele momento). */
  after: LoteName;
};

/**
 * As campanhas da demonstração. A "Seca no sertão" usa oito municípios de mesorregiões do
 * IBGE com "Sertão" ou "Sertões" no nome, todos na lista oficial de municípios do Semiárido
 * brasileiro (IBGE, Situação 2022, 1.477 municípios), conferida em 10/12/2026 em
 * docs/evidencias/v3/semiarido-ibge-2022.log. A campanha usa só esses oito, não o Semiárido inteiro. A 3 abre depois do segundo lote: uma família do primeiro lote recebe na 1 e
 * na 3, e uma do segundo lote só na 3. A 4 é a do site, aberta depois do lote do site.
 */
export const CAMPAIGNS: readonly CampaignDef[] = [
  {
    id: 1,
    nome: "Enchente RS",
    municipios: [M.canoas.code, M.eldoradoDoSul.code, M.saoLeopoldo.code, M.portoAlegre.code],
    rendaMax: 80_000,
    amount: 500,
    days: 60,
    after: "lote1",
  },
  {
    id: 2,
    nome: "Seca no sertão",
    municipios: [
      M.crateus.code,
      M.quixada.code,
      M.taua.code,
      M.patos.code,
      M.sousa.code,
      M.arcoverde.code,
      M.salgueiro.code,
      M.serraTalhada.code,
    ],
    rendaMax: 60_000,
    amount: 300,
    days: 60,
    after: "lote1",
  },
  {
    id: 3,
    nome: "Reconstrução RS",
    municipios: [
      M.canoas.code,
      M.eldoradoDoSul.code,
      M.saoLeopoldo.code,
      M.portoAlegre.code,
      M.novoHamburgo.code,
      M.lajeado.code,
      M.encantado.code,
      M.cruzeiroDoSul.code,
    ],
    rendaMax: 100_000,
    amount: 250,
    days: 60,
    after: "lote2",
  },
  {
    id: 4,
    nome: "Demonstração do site",
    municipios: [M.canoas.code, M.portoAlegre.code, M.lajeado.code, M.patos.code, M.quixada.code, M.recife.code],
    rendaMax: 50_000,
    amount: 10,
    days: 60,
    after: "site",
  },
];

export function campaignDef(id: number): CampaignDef {
  const c = CAMPAIGNS.find((x) => x.id === id);
  if (!c) throw new Error(`a campanha ${id} não está em scripts/lib/demo-v3.ts (há ${CAMPAIGNS.map((x) => x.id).join(", ")})`);
  return c;
}

export type LoteName = "lote1" | "lote2" | "site";
export const LOTES: readonly LoteName[] = ["lote1", "lote2", "site"];

const f = (k: Key, reaisPorPessoa: number): FamilyAttributes => ({ municipio: M[k].code, renda: reaisPorPessoa * 100 });

/**
 * Município e renda por pessoa (em reais) das famílias de cada lote, na ordem do cadastro.
 * Há famílias que se encaixam em uma campanha, em duas, e em nenhuma (município fora de
 * todas as listas ou renda acima de todos os limites).
 */
export const LOTE_ATTRIBUTES: Record<LoteName, readonly FamilyAttributes[]> = {
  lote1: [
    // Região metropolitana de Porto Alegre: Enchente RS (até R$ 800) e Reconstrução RS (até R$ 1.000).
    f("canoas", 450),
    f("canoas", 120),
    f("canoas", 800),
    f("canoas", 950),
    f("canoas", 1_800),
    f("eldoradoDoSul", 300),
    f("eldoradoDoSul", 700),
    f("saoLeopoldo", 250),
    f("saoLeopoldo", 900),
    f("portoAlegre", 600),
    f("portoAlegre", 200),
    f("portoAlegre", 2_500),
    f("novoHamburgo", 400),
    f("gramado", 300),
    // Sertão: Seca no sertão (até R$ 600).
    f("crateus", 150),
    f("quixada", 320),
    f("quixada", 610),
    f("taua", 90),
    f("patos", 480),
    f("patos", 1_200),
    f("sousa", 600),
    f("arcoverde", 210),
    f("salgueiro", 380),
    f("serraTalhada", 500),
    f("serraTalhada", 75),
    // Vale do São Francisco, capitais e outras regiões: fora das listas das campanhas 1 a 3.
    f("petrolina", 200),
    f("juazeiro", 350),
    f("fortaleza", 150),
    f("recife", 400),
    f("salvador", 300),
    f("curitiba", 700),
    f("saoPaulo", 1_500),
  ],
  // Cadastradas depois da abertura das campanhas 1 e 2.
  lote2: [
    f("lajeado", 300),
    f("lajeado", 850),
    f("encantado", 420),
    f("cruzeiroDoSul", 150),
    f("canoas", 380),
    f("portoAlegre", 700),
    f("novoHamburgo", 1_100),
    f("patos", 260),
    f("quixada", 180),
    f("fortaleza", 220),
  ],
  // As 100 famílias do site (credenciais públicas), cadastradas depois da campanha 3.
  site: siteAttributes(),
};

/**
 * 100 famílias para o site: por volta de dois terços se encaixam na campanha 4 (município
 * da lista e renda até R$ 500); as outras estão em município fora da lista ou com renda
 * acima do limite, para o visitante ver que não consegue gerar a prova.
 */
function siteAttributes(): FamilyAttributes[] {
  const inList: Key[] = ["canoas", "portoAlegre", "lajeado", "patos", "quixada", "recife"];
  const outside: Key[] = ["salvador", "curitiba", "fortaleza", "petrolina", "gramado", "saoPaulo"];
  const rendas = [80, 150, 220, 300, 360, 410, 470, 500, 120, 260];
  const out: FamilyAttributes[] = [];
  for (let i = 0; i < 100; i++) {
    if (i % 10 === 7) out.push(f(outside[i % outside.length], rendas[i % rendas.length]));
    else if (i % 10 === 3) out.push(f(inList[i % inList.length], 520 + (i % 7) * 90));
    else if (i % 10 === 9) out.push(f(outside[(i + 3) % outside.length], 800 + (i % 5) * 100));
    else out.push(f(inList[i % inList.length], rendas[i % rendas.length]));
  }
  return out;
}

/** Quantas famílias, entre as `attrs` (as do cadastro na abertura), se encaixam nos critérios. */
export function eligibleCount(attrs: readonly FamilyAttributes[], criteria: Criteria): number {
  return attrs.filter((a) => fitsCriteria(a, criteria)).length;
}

/** Município, renda e lote da família `n` (1 a N), na ordem do cadastro: lote 1, lote 2, site. */
export function familyAttributes(n: number): FamilyAttributes & { lote: LoteName } {
  let i = n - 1;
  for (const lote of LOTES) {
    const attrs = LOTE_ATTRIBUTES[lote];
    if (i >= 0 && i < attrs.length) return { ...attrs[i], lote };
    i -= attrs.length;
  }
  throw new Error(`não há família ${n} na demonstração`);
}

/**
 * Famílias reservadas para as fraudes da demonstração (scripts/attack/ e a cena da prova
 * forjada do demo.ts), que nunca sacam. Uma fraude enviada à rede (transação FAILED)
 * publica o nullifier da família naquela campanha e uma carteira; se a família sacasse
 * depois com outra carteira, as duas ficariam ligadas a ela. Foi o que aconteceu na testnet
 * em 10/12 com a família 2, na primeira implantação da v3 (FAILED 52458d35 e saque 05ace88b;
 * docs/THREAT_MODEL.md, seção 0). A 3 (Canoas, R$ 800) se encaixa nas campanhas 1 e 3, e o
 * nullifier dela na campanha 1 está nas três FAILED da implantação atual (bda1d3a6, 54382728
 * e 40edad5e). As duas FAILED da prova forjada da primeira implantação (c12643e3 e 75128ddb)
 * foram para o aid daquela implantação e trazem o nullifier da família 3 daquela implantação,
 * que é outro (o scope muda com o aid). A 15 (Crateús, R$ 150) se encaixa na 2. O
 * familia:prove recusa estas famílias, e a escolha de famílias livres as pula. Cada uma
 * ocupa uma vaga do teto que nunca é usada (a sobra volta ao órgão no prazo).
 */
export const ATTACK_FAMILIES: readonly number[] = [3, 15];

export const isAttackFamily = (n: number): boolean => ATTACK_FAMILIES.includes(n);

/** A família reservada para as fraudes na campanha: cadastrada antes da abertura e elegível. */
export function attackFamilyFor(campaignId: number): number {
  const c = campaignDef(campaignId);
  const opened = LOTES.indexOf(c.after);
  const n = ATTACK_FAMILIES.find((k) => {
    const a = familyAttributes(k);
    return LOTES.indexOf(a.lote) <= opened && fitsCriteria(a, c);
  });
  if (n === undefined) throw new Error(`nenhuma família reservada para fraudes se encaixa na campanha ${campaignId}`);
  return n;
}

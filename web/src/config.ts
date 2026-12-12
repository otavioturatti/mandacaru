// O site fala com o grafo v3 implantado na testnet (docs/DEMO_TXS.md, "Versão 3"): o
// cadastro único, com os critérios de cada campanha na prova. Os IDs ficam fixos aqui, e
// não lidos do caatinga.artifacts.json, porque as credenciais de demonstração são folhas
// do cadastro deste aid; um deploy novo não muda o site. Como o cadastro só cresce, elas
// valem em qualquer campanha deste aid aberta depois delas: este aid é só de demonstração.
// Para o site falar com outro grafo, troque os três IDs e regrave as credenciais com
// `npm run site:credentials:v3` (docs/RODAR_DO_ZERO.md).
import { EXPLORER } from "../../scripts/lib/shared/stellar.ts";

export const CONTRACTS = {
  aid: "CBVD3HSJCQAIZCZS2HT4MQPR42E42HVIWGCPMV2PEDIEDA7KPYIVQBJB",
  verifier: "CDAALTLOWTGTFE6QAESTETBCKYLKZAEROEX2JYLKXCZD4F75PX25PIQR",
  token: "CB7QYBIMURDI2P7L3CNFB75IJY3BCIMSJYTCZWTTQSN74K4CJMXRFS5J",
} as const;

/** Campanha aberta para o site: 100 famílias sintéticas do cadastro com credenciais públicas. */
export const DEMO_CAMPAIGN = 4;
/** Credenciais de demonstração: fixo, para o texto não mudar quando os números chegam da rede. */
export const DEMO_FAMILIES = 100;
/** Quantas delas se encaixam nas regras da campanha do site (as outras 30 não). */
export const DEMO_FIT = 70;

/** Campanha com outras regras (Enchente RS), alvo da fraude de usar a prova noutra campanha. */
export const OTHER_CAMPAIGN = 1;

/** Arquivo das credenciais de demonstração da v3, em web/public/demo/. */
export const DEMO_CREDENTIALS_FILE = `v3/credenciais-campanha-${DEMO_CAMPAIGN}.json`;

/** Pacote de um saque já feito na campanha de demonstração (para a fraude de repetir o saque). */
export const SPENT_PACKAGE_FILE = "v3/saque-ja-feito.json";

export const FRIENDBOT_URL = "https://friendbot.stellar.org";
/**
 * Segunda RPC pública da testnet, de outro provedor (Ankr), sem chave de API e com CORS
 * (conferido em 12/12/2026: getNetwork, getLatestLedger e o preflight do navegador).
 * Antes de provar, o site lê nela a raiz e o criteria_hash da campanha e compara com os
 * da RPC principal (lib/chain.ts, secondOpinion).
 */
export const SECOND_RPC = { name: "Ankr", url: "https://rpc.ankr.com/stellar_testnet_soroban" } as const;
export const REPO_URL = "https://github.com/otavioturatti/mandacaru";
export const VIDEO_URL = "https://youtu.be/VRml7zuX2MY";
export const CAATINGA_PR_URL = "https://github.com/Dione-b/caatinga/pull/383";

export const contractLink = (id: string) => `${EXPLORER}/contract/${id}`;
export const accountLink = (id: string) => `${EXPLORER}/account/${id}`;
export const repoFile = (path: string) => `${REPO_URL}/blob/main/${path}`;

export type TxRef = { label: "open" | "mint" | "fund"; hash: string };

/** Os lotes do cadastro único (enroll), com o total de folhas depois de cada um. */
export const REGISTRY_TXS: { hash: string; size: number }[] = [
  { hash: "094dd5137bf77468ad156db4090270b3c3fbab81051e4b550c62e1515cc0ebe3", size: 32 },
  { hash: "2d492921a5753d0dae9487176534cbeef6b643f1d4e5b86609f4b1368a513b5d", size: 42 },
  { hash: "3c1ce0e74948595fe478681fba6e36b16fcf41ba6906ec4f08795ec6b53ad414", size: 74 },
  { hash: "a1d178ef91c274b7bf4398b2779087ba39089ca4518328ae37ff59e5ad2fad0c", size: 106 },
  { hash: "279b81845660077910122d66d67d4b4a29149f05c9f41fcbef2a031ffd13ecbe", size: 138 },
  { hash: "95d192c48ac1ec5a17ec6b7e52e154a6ea67c78cfa969e17de283c5f05a60d02", size: 142 },
];

/** Abertura e doações de cada campanha da v3, as mesmas do docs/DEMO_TXS.md. */
export const CAMPAIGN_TXS: Record<number, TxRef[]> = {
  1: [
    { label: "open", hash: "bd983d369a1a5e2eb419be899b94165edddf26d1913bc55c36c3bfca88d6d13f" },
    { label: "mint", hash: "2ce497f7199c11a5c6e3217f44879541bfe29587c720c334496330878627c9a4" },
    { label: "fund", hash: "0e535ec673b07506ef51bef76a1300cc0ef7f5bc1f80c74d67c0bb5d6dc7d41b" },
  ],
  2: [
    { label: "open", hash: "120f130ba54a1d51cdc7292b437c8e8bfcfe0cc0dd70909a4c2ce7c578f8abe4" },
    { label: "mint", hash: "6c2d5b868b665e6b55c7243443d5347bc781e50c582092658a0fa6dc1271ebe3" },
    { label: "fund", hash: "78c09c386a5df6e1fd7b36a29929a30c73f845b8c437ae9cdc2794963f72c27e" },
  ],
  3: [
    { label: "open", hash: "699089c75ca14adc67e2b3c1b3c8969e58681053d79f6d828fb25e62fff841ef" },
    { label: "mint", hash: "9785e3da011dc200cc6ac48d8e407abc008731fd670645c900a06470114bc27b" },
    { label: "fund", hash: "ff73132f4f2b8092e1fc4ee38c1cb2c65991f4993bd4f5c734213ce5fb49d233" },
  ],
  4: [
    { label: "open", hash: "e7d6afb8160b781e82f64c9bb106d09e13509c75ce6a94cb06631c1ae1b7e184" },
    { label: "mint", hash: "fd5d7451702c5aaee33a114509b45324a7e4bd1b0f1e8d3e08e353e8a1fedc54" },
    { label: "fund", hash: "dcb55ddc37c59cd6332daacb089d48a4cc9ab373a9e84bc8aaffb89fd2aa0024" },
    { label: "mint", hash: "7cfffb4c0cf40a6d565b77d31f9deb305b47068e543f5adaa07adead68570fa6" },
    { label: "fund", hash: "7a358714b958bfe0fd56e2d57110fa22119cc84e4cad7ad14155994434d65836" },
  ],
};

/**
 * Fraudes enviadas sem simulação para o aid v3: a rede aceitou a transação, o contrato
 * recusou durante a execução com InvalidProof (#8), e ela ficou gravada como FAILED, com
 * o nullifier livre (docs/DEMO_TXS.md, "Ataques").
 */
export const FAILED_TXS: { hash: string; origin: "crossCampaign" | "forged" | "demo" }[] = [
  { hash: "bda1d3a65d4fbbeb1e5565fc5b322974bb8f2bbc45af66e0e9e86b77ceb73168", origin: "crossCampaign" },
  { hash: "543827287ab797af41750a56debb0bfda1dc89acb9b50feb61c12d9514da67f4", origin: "forged" },
  { hash: "40edad5eba70f3c71cf86235a44b58c019901d38998d86133b3cb64158d983e9", origin: "demo" },
];

/** A transação FAILED da prova de uma campanha enviada a outra (campanha 1 para a 3). */
export const CROSS_CAMPAIGN_FAILED_TX = FAILED_TXS[0].hash;

// O site fala com o grafo v2 implantado na testnet (docs/DEMO_TXS.md, "Versão 2").
// Os IDs ficam fixos aqui, e não lidos do caatinga.artifacts.json, porque as credenciais
// de demonstração valem só para a campanha deste aid; um deploy novo não muda o site.
import { EXPLORER } from "../../scripts/lib/shared/stellar.ts";

export const CONTRACTS = {
  aid: "CCRAI5HHNRTMWBTL4WZIXAO7LAWXITYBCIBFAPUNJVNCEC47SIANDT6J",
  verifier: "CCO2HGKZ3VANRGX3JA45XFUPDBBSHBR4BURZCBIGMA7OP3SGAKD6M6FB",
  token: "CCAWBZVFFRW7GKTHMCDXS7JZQSN3TUC55UNYNOJEPJ2JTQDZW6YUL4XA",
} as const;

/** Campanha aberta para o site: 100 famílias sintéticas com credenciais públicas. */
export const DEMO_CAMPAIGN = 4;
/** Famílias da campanha de demonstração: fixo, para o título não mudar quando os números chegam da rede. */
export const DEMO_FAMILIES = 100;

/** Nome do arquivo das credenciais de demonstração, em web/public/demo/. */
export const DEMO_CREDENTIALS_FILE = `credenciais-campanha-${DEMO_CAMPAIGN}.json`;

/** Pacote de um saque já feito na campanha de demonstração (para a fraude de repetir o saque). */
export const SPENT_PACKAGE_FILE = "saque-ja-feito.json";

export const FRIENDBOT_URL = "https://friendbot.stellar.org";
export const REPO_URL = "https://github.com/otavioturatti/mandacaru";
export const VIDEO_URL = "https://youtu.be/VRml7zuX2MY";
export const CAATINGA_PR_URL = "https://github.com/Dione-b/caatinga/pull/383";

export const contractLink = (id: string) => `${EXPLORER}/contract/${id}`;
export const accountLink = (id: string) => `${EXPLORER}/account/${id}`;
export const repoFile = (path: string) => `${REPO_URL}/blob/main/${path}`;

export type TxRef = { label: "enroll" | "open" | "mint" | "fund"; hash: string };

/** Transações de cada campanha da v2, as mesmas do docs/DEMO_TXS.md. */
export const CAMPAIGN_TXS: Record<number, TxRef[]> = {
  1: [
    { label: "enroll", hash: "5e4c8765f63d2fc72d3d8dd88a9eec405d57dce72ecdcffded205545c605094e" },
    { label: "enroll", hash: "fcecd8eb80e35ec0e74626c4bb6a24f9010406d55ae5d99340c7a30de98fa71c" },
    { label: "open", hash: "512736b6c08f96dfb2b82bfe81f6819b2bd8e6fe747e2bcc5979c5425c070cce" },
    { label: "fund", hash: "ea540a5fd711f239c15f45e05d07c9ba9e7ce36490f8c28ddb93259370971719" },
  ],
  2: [
    { label: "enroll", hash: "e51d8b627a12e4b55bab95bfe972a78049a18780210fd0493f8633d62eb57b08" },
    { label: "open", hash: "b9fdf5d8e04754be1ce3b6a4b9f11cdc2aa00be12f80e0859da5bddbb94a9c2b" },
    { label: "fund", hash: "9f3a878a83c2e1cbd551de18113586b6b67ff0681163bcb244ed5009857670f1" },
  ],
  3: [
    { label: "enroll", hash: "a31ccd9ff5c3e89c6c092be6797d5624f61b57a58c6c40e3fd96d26981306f82" },
    { label: "open", hash: "6857e756ed068aeb1d407f2b430ff4529d0f8679487b36ee63b6d363c128e40d" },
    { label: "fund", hash: "cc6f932825020f1493d5b5619d0272788005f7fecb8983ff9948ae766ead8e15" },
  ],
  4: [
    { label: "enroll", hash: "a44be5d234f05f5dc6070183bc744aa9162fbdf48b050fd79d5e4b415e1c7a61" },
    { label: "enroll", hash: "8e46f96f8d4795775bf499934547e0675c9fbb9f92dc3228e2814a7060b90e19" },
    { label: "enroll", hash: "d7ae6f2ba7ab2cbfb5268da583863cef73ea6b8243212edd2dcbd06a6ded96b2" },
    { label: "enroll", hash: "13b702289f106330423b18d58c721750251417923eaf81b25af295c5ee5e4292" },
    { label: "open", hash: "f1556b39720179a03148b15f772356a6a271ca3322889992e91204ae09397d23" },
    { label: "fund", hash: "41ed660bcb042e55152fc91dca397f6f1d71ada7c507b8937db61abfcd1b1185" },
  ],
};

/**
 * Provas forjadas enviadas sem simulação para o aid v2: a rede aceitou a transação, o
 * contrato recusou durante a execução com InvalidProof (#8), e ela ficou gravada como
 * FAILED, com o nullifier livre (docs/DEMO_TXS.md, "Transações FAILED no ledger").
 */
export const FAILED_TXS: { hash: string; origin: "demo" | "video" | "failedTx" }[] = [
  { hash: "cb090fa73b5896e2d7a87b1b223d7cba57b1e41f60e4099d2c8fc8fe6ecfddbe", origin: "demo" },
  { hash: "4ad844a8566ae2def250eb1430ee1e7b7c87e049c3adc7b7b94df3b8bceacfd4", origin: "video" },
  { hash: "f5c95bdaa22ce315f82a2accba363b42d221d61f1e0ab5970c8959e5370e8c60", origin: "failedTx" },
];

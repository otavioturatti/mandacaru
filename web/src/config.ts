// O site fala com o grafo v3 implantado na testnet (docs/DEMO_TXS.md, "Versão 3"): o
// cadastro único, com os critérios de cada campanha na prova. Os IDs ficam fixos aqui, e
// não lidos do caatinga.artifacts.json, porque as credenciais de demonstração são folhas
// do cadastro deste aid; um deploy novo não muda o site. Como o cadastro só cresce, elas
// valem em qualquer campanha deste aid aberta depois delas: este aid é só de demonstração.
import { EXPLORER } from "../../scripts/lib/shared/stellar.ts";

export const CONTRACTS = {
  aid: "CANNMRP6YNTNG4T5DDKJHMRAILRH2V7ZGGOOUTZCDCLADHTLY6EAY7UP",
  verifier: "CARTMNTQQZ4LL2C26QIENVUHXEP3A53MOFATM3GNWXGQNIRSW2RQRA5A",
  token: "CBGFYIYQ7LU7WPURJYLIZ7MGSA46DZEB4VDJNXFQPCF4B5IHAS7RW4GP",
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
export const REPO_URL = "https://github.com/otavioturatti/mandacaru";
export const VIDEO_URL = "https://youtu.be/VRml7zuX2MY";
export const CAATINGA_PR_URL = "https://github.com/Dione-b/caatinga/pull/383";

export const contractLink = (id: string) => `${EXPLORER}/contract/${id}`;
export const accountLink = (id: string) => `${EXPLORER}/account/${id}`;
export const repoFile = (path: string) => `${REPO_URL}/blob/main/${path}`;

export type TxRef = { label: "open" | "mint" | "fund"; hash: string };

/** Os lotes do cadastro único (enroll), com o total de folhas depois de cada um. */
export const REGISTRY_TXS: { hash: string; size: number }[] = [
  { hash: "4a37cf01103e32c58a656fe0db78854bc62c7525af182f34963bfbca62d4e010", size: 32 },
  { hash: "c711f4eda581208d2343ee2865f53359c26b0b3af24b305d35a0e71d0f08f2d7", size: 42 },
  { hash: "5759ad09087c21793818d75a7fb67e2383b025398f2406174e9da65fed51f5b1", size: 74 },
  { hash: "97c9218c94ab4070e3c324bf25a1932b002e4117f0fe6190e27f44686fd46d9b", size: 106 },
  { hash: "e4c9e09c512f7ec14f61145e3b3f872ffd32a48182fbe9b9d17333bff6dbd4a3", size: 138 },
  { hash: "6a6d6ba08f89556795d3da48ea367f349dbf560d7e26947dc0e53269d7d4d570", size: 142 },
];

/** Abertura e doações de cada campanha da v3, as mesmas do docs/DEMO_TXS.md. */
export const CAMPAIGN_TXS: Record<number, TxRef[]> = {
  1: [
    { label: "open", hash: "05f214194fca291a50c581f9f2dbe3b004573c90a6149ca76a94f8f907f4ebcd" },
    { label: "mint", hash: "9faad8ee236f0cc813b7bd7eb541ac09aaaff8bd6d21ed2c6b54ff560c358ed1" },
    { label: "fund", hash: "c72da966fffa5f23905748ede565d5c9fbbaa8d2673bf5d6ba1aeec6fa0fb450" },
  ],
  2: [
    { label: "open", hash: "4ef8b47c6f9781be20b418153f20c2f96af9cf9e3dbe444cc0649256e9a5f071" },
    { label: "mint", hash: "1c3ba32abe445b635a7f0dda34d9e31270dd3de599a67f06dfec605335d72196" },
    { label: "fund", hash: "fa144aeaf077cd8917e6b57352708e20536a3d7d90cd1a99c76fcfd379c688da" },
  ],
  3: [
    { label: "open", hash: "113b5391cd9a1ab4369985168e570258a8bf39dec5743fefb88e87881d49d728" },
    { label: "mint", hash: "e4d6ab71fb3721f19e9bcf7966b5eab07b3fbf940d291567173db779622d0b7f" },
    { label: "fund", hash: "213095ac944ade74de5f991579ab2922854312103b53ca579c0ea06658c22813" },
  ],
  4: [
    { label: "open", hash: "041569b8d9d8ad114fcc257837df14d5a35a2e875af1611e0c3e8a4810d6a0cf" },
    { label: "mint", hash: "44aec63e17c010414e48a7cbafa8e4311417fd2a0a54713d66aeaa87ad769d71" },
    { label: "fund", hash: "80e6c254dd5a9928df35012fb8c7055c13488f3eee3f1effaa81ec97738a9099" },
    { label: "mint", hash: "35cded2bc7eff9544530d4b7a879e98f1154f1cc565a5bab74cc5e93f0d1fe29" },
    { label: "fund", hash: "4a41fbdd6fe808100e366df454d96c550e326ddd00b124ae4672fd999bfd2e1d" },
  ],
};

/**
 * Fraudes enviadas sem simulação para o aid v3: a rede aceitou a transação, o contrato
 * recusou durante a execução com InvalidProof (#8), e ela ficou gravada como FAILED, com
 * o nullifier livre (docs/DEMO_TXS.md, "Ataques").
 */
export const FAILED_TXS: { hash: string; origin: "crossCampaign" | "forged" | "demo" }[] = [
  { hash: "52458d357f2f69f116531b350fb2ffb1fcc5dcd8ef093b2a146f17b60996ebd3", origin: "crossCampaign" },
  { hash: "c12643e37d6babcd9789c0d13d9004b9cf9869e381902c5de0b43c97973c8345", origin: "forged" },
  { hash: "75128ddb9a5701ac50caee342603f4d3f7ab3c8032a1d447fd309cf1be822053", origin: "demo" },
];

/** A transação FAILED da prova de uma campanha enviada a outra (campanha 1 para a 3). */
export const CROSS_CAMPAIGN_FAILED_TX = FAILED_TXS[0].hash;

import { defineConfig } from "@caatinga/core";

// Grafo do Mandacaru: o token BRLt e o verifier (com a VK do circuito claim
// embutida) sobem primeiro; o aid recebe os dois endereços no construtor.
// `ctg deploy --source orgao` preenche ${source.address} com o órgão, que vira
// admin do token e do aid. O verifier não tem admin nem upgrade (v2): o código
// implantado é o definitivo.
// Prova real do snarkjs para o circuito claim v3: a mesma de
// contracts/verifier/src/test_fixtures.rs (gerada por scripts/export-fixtures.ts),
// conferida por tests/smoke-config.test.ts.
// O smoke só pede ao verifier implantado que a verifique (simulação, nada é
// gravado nem pago): com os sinais certos tem de dar true, e com o hash do
// destinatário trocado tem de dar false.
const SMOKE_PROOF = {
  a:
    "08827eccc8b210f6a462ff2a6993ebc0a5d4c22dd55d4b168d9dea01e7ff53f67ca0cfa81dbebdf876989090b08ab960" +
    "11e0bd6097f30ea0e125034310c1817208021ff607487234577568aa393dae8a7f772eed9aa4755bcc090a651ebd84b6",
  b:
    "183baf28d6de011b6a01dcaad17cfff146ae4dfb20deb06776b5970b1d3edc5915f396c2c7f7e8fd2b8d788b29e0e8cb" +
    "06615514d4f1055fc607ab08a9bd3f4d134825264b90838c04d755a73ec16ec027189b17062fa73c8accf95fa6518fb6" +
    "03a54a7a922f1bdc5b07a4fe3b7c5444a3f4a6c661635ab273b02df706440b2f39dfc7efb0015bf9192fb812361945bc" +
    "09f5ae9f0e8468527cb4bc2cd4ff8ef7230d557ecf8bae42401527c59c988a05fa73a194a2efc9250fa29f8a580f09d2",
  c:
    "042fc8ea16d2bc99cbb14ebbbaddfae3649f1693efb46fa0c9673514ed20645b5f2243033418c4cb5cf8e635553ce90a" +
    "195c4ce78d6627327faa0eb4c5f4c30f8952bc1cc70700435588cde6973e4c1b8e4b88b8364740b5092f7f2664c8c0d5"
};
// Ordem do circuito v3: nullifierHash, root, scope, recipientHash, criteriaHash.
const SMOKE_SIGNALS = [
  "47425491777765845986908235971628284795908990482066852620449785037401890514459",
  "50967875476273441622988524827369908173646874367834472828412704129316933905000",
  "100205556048801187035876571325090813286890007421839316760380847662642646199",
  "441935959511202335802262021971652703984648072216574444400101706097310836514",
  "5346483269885625537878225476769081028654385162753058310731735484158995291186"
];
const SMOKE_SIGNALS_OTHER_RECIPIENT = [
  ...SMOKE_SIGNALS.slice(0, 3),
  (BigInt(SMOKE_SIGNALS[3]) + 1n).toString(),
  ...SMOKE_SIGNALS.slice(4)
];

export default defineConfig({
  project: "mandacaru",
  defaultNetwork: "testnet",
  contracts: {
    token: {
      path: "./contracts/token",
      wasm: "./contracts/token/target/wasm32v1-none/release/token.wasm",
      deployArgs: { admin: "${source.address}" }
    },
    verifier: {
      path: "./contracts/verifier",
      wasm: "./contracts/verifier/target/wasm32v1-none/release/verifier.wasm"
    },
    aid: {
      path: "./contracts/aid",
      wasm: "./contracts/aid/target/wasm32v1-none/release/aid.wasm",
      dependsOn: ["verifier", "token"],
      deployArgs: {
        admin: "${source.address}",
        verifier: "${contracts.verifier.contractId}",
        token: "${contracts.token.contractId}"
      }
    }
  },
  // Leituras sem argumentos: conferem que o token e o aid respondem depois do deploy
  // (o verifier, sem funções sem argumentos, é conferido pelo smoke com a prova).
  postDeployRead: [
    { contract: "token", method: "symbol", kind: "read", expect: { matcher: "contains", value: "BRLt" } },
    { contract: "aid", method: "admin", kind: "read", expect: { matcher: "reachable" } }
  ],
  smoke: {
    useFreshSymbol: false,
    reads: [
      { contract: "token", method: "symbol", expect: { matcher: "contains", value: "BRLt" } },
      { contract: "token", method: "decimals", expect: { matcher: "contains", value: "7" } },
      { contract: "aid", method: "admin", expect: { matcher: "reachable" } },
      {
        contract: "verifier",
        method: "verify_proof_embedded",
        args: { proof: JSON.stringify(SMOKE_PROOF), pub_signals: JSON.stringify(SMOKE_SIGNALS) },
        expect: { matcher: "equals", value: "true" }
      },
      {
        contract: "verifier",
        method: "verify_proof_embedded",
        args: { proof: JSON.stringify(SMOKE_PROOF), pub_signals: JSON.stringify(SMOKE_SIGNALS_OTHER_RECIPIENT) },
        expect: { matcher: "equals", value: "false" }
      }
    ]
  },
  networks: {
    testnet: {
      rpcUrl: "https://soroban-testnet.stellar.org",
      networkPassphrase: "Test SDF Network ; September 2015"
    },
    mainnet: {
      rpcUrl: "https://mainnet.sorobanrpc.com",
      networkPassphrase: "Public Global Stellar Network ; September 2015"
    }
  },
  zk: {
    circuits: {
      claim: {
        path: "./circuits/claim",
        protocol: "groth16",
        curve: "bls12381",
        verifierContract: "verifier"
      }
    }
  }
});

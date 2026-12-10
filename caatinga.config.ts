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
    "0f18bc1732bfd5297288d610345d694d00aad238b1e2de82d638fa3ca0fd57ab037a55ec75d341aefcee3898180135c2" +
    "10f35af7a459153d8761b95c9ab64f0f4d529972d99513f3fa1c029e024f34467b5401d599f45cb7367cb37c8e33bb15",
  b:
    "172b17a7c0614d5cf68eeaac4ad48526f5e95cee2c41ef60e79203f1f34373e27e3ac11a5fa394197bcce89b58e9a186" +
    "183eda22803b1393045490a050ad02a432908d6207fe075ceb13cdca183c2d95fd79563e516f8e754cd612e297709881" +
    "1470aad2de3716cd1d55f690efb9794826a8b7103c24f4063c8fbc052af10c7f1e0e570c43877b11d9b2872775c76007" +
    "026846e0be0a2dd8adfebc87ae8d79fdf7e3729cda784df7efccc6afb163110aea05c79c5655a223bcbee6f3be93c67e",
  c:
    "12b49173a140681d9f98d2ce9715a5fd583e3fcaface50323e500a8612b1a763a618e942a4275f17e19027cf51be1f55" +
    "147ba35a749a1a75c6152b0ccd68e45a6552a00f92923312a2fae98e34dbb4758874d3c2259ea3da1a8a4d854f835b64"
};
// Ordem do circuito v3: nullifierHash, root, scope, recipientHash, criteriaHash.
const SMOKE_SIGNALS = [
  "34162296269197369138692463888929531060235704287794870432353995870785101950084",
  "16483550783171797845792570454328538627983794650314063763004757351291707326270",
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

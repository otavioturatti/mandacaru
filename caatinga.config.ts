import { defineConfig } from "@caatinga/core";

// Grafo do Mandacaru: o token BRLt e o verifier (com a VK do circuito claim
// embutida) sobem primeiro; o aid recebe os dois endereços no construtor.
// `ctg deploy --source orgao` preenche ${source.address} com o órgão, que vira
// admin dos três contratos.
// Prova real do snarkjs para o circuito claim: a mesma de
// contracts/aid/src/test_fixtures.rs, conferida por tests/smoke-config.test.ts.
// O smoke só pede ao verifier implantado que a verifique (simulação, nada é
// gravado nem pago): com os sinais certos tem de dar true, e com o hash do
// destinatário trocado tem de dar false.
const SMOKE_PROOF = {
  a:
    "13b6ce2ee21a52b065f8563406217d49c15209813292e8ba9b7309d783c751ef75fd43f37d739747449ce1771a444b4d" +
    "08cf3553b297d873d23fa55ffbda3405f47fe876792b4b52e717bcefa2bf224d284e940b62ce7765111b9daf6f9484e0",
  b:
    "0c7b7ef0aac78335f67ef778d3fd2f3030d0aed4937732b0516c67556bc384e1fcfb3414a384fce51eb87f8a8c074c93" +
    "0f49a0e89191557cdcc4c85b737a7e5eb55c4522a67df56052e78165ccb36f27635c01189a0b29e1a64c4e0de76b226e" +
    "08d9a41b388eb236e292be20d170ac071b6f0c306073e873e4847927a8c308ce810db29efff3239b751da2244bef779c" +
    "01104bf7c165d5d6e6ecd16aa649c627439eeeb8c7061fe5b79b0ee6fa771f8d27e3011136f5f3f100498050a1e1c83e",
  c:
    "0425e43f630248b2ed209ea1913b5a428f4af80d6ea537b0146f7f8d01164ff8cdc30701c74e331e7738a066b4900203" +
    "0cafcf18ea05187a93f3a486d3b165262f2e03bcf754638077049d0a5166a2f6c57d07be68006a074048ecc22b50ae20"
};
// Ordem do circuito: nullifierHash, root, scope, recipientHash.
const SMOKE_SIGNALS = [
  "35556734854979494743566727826630909133087351618307429406536888028981533626163",
  "2411930960722463357489966287389288156174928061446492633213864836188552790704",
  "100205556048801187035876571325090813286890007421839316760380847662642646199",
  "441935959511202335802262021971652703984648072216574444400101706097310836514"
];
const SMOKE_SIGNALS_OTHER_RECIPIENT = [...SMOKE_SIGNALS.slice(0, 3), (BigInt(SMOKE_SIGNALS[3]) + 1n).toString()];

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
      wasm: "./contracts/verifier/target/wasm32v1-none/release/verifier.wasm",
      // O admin do verifier é quem pode chamar upgrade() quando a VK mudar.
      deployArgs: { admin: "${source.address}" }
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
  // Leituras sem argumentos: conferem que os três contratos respondem depois do deploy.
  postDeployRead: [
    { contract: "token", method: "symbol", kind: "read", expect: { matcher: "contains", value: "BRLt" } },
    { contract: "verifier", method: "admin", kind: "read", expect: { matcher: "reachable" } },
    { contract: "aid", method: "admin", kind: "read", expect: { matcher: "reachable" } }
  ],
  smoke: {
    useFreshSymbol: false,
    reads: [
      { contract: "token", method: "symbol", expect: { matcher: "contains", value: "BRLt" } },
      { contract: "token", method: "decimals", expect: { matcher: "contains", value: "7" } },
      { contract: "verifier", method: "admin", expect: { matcher: "reachable" } },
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

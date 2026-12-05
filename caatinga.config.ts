import { defineConfig } from "@caatinga/core";

// Grafo do Mandacaru: o token BRLt e o verifier (com a VK do circuito claim
// embutida) sobem primeiro; o aid recebe os dois endereços no construtor.
// `ctg deploy --source orgao` preenche ${source.address} com o órgão, que vira
// admin dos três contratos.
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
      { contract: "aid", method: "admin", expect: { matcher: "reachable" } }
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

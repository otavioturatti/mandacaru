import { defineConfig } from "vitest/config";

// Limites de tempo dos testes. O padrão do vitest (5 s por teste, 10 s por hook) é curto
// para o que este repositório roda: gerar e verificar provas Groth16, exportar a chave de
// verificação, compilar o circuito do hash e subir processos com tsx. Sem carga, os mais
// pesados levam de 1 a 5 s; numa máquina carregada (CI compartilhado, um clone limpo
// rodando outras coisas ao mesmo tempo) passam fácil dos 5 s e o teste falharia sem
// nada estar errado. Com 120 s o resultado depende só do código, não da carga da máquina.
// Testes com limite explícito maior (zkey verify, 300 s) mantêm o seu.
export default defineConfig({
  test: {
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
});

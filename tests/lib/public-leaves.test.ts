// As campanhas que existem são achadas de 1 até a primeira que não existe: o contrato não
// tem contador de campanhas, e os números são sequenciais (o orgao:setup recusa abrir a N
// sem a N - 1). O site:credentials:v3 e o verify-root dependem disto para conferir todas.
import { describe, expect, it } from "vitest";
import { existingCampaigns } from "../../scripts/lib/public-leaves.ts";

/** statsOf simulado: devolve um valor para os números de `ids` e registra o que foi perguntado. */
function fake(ids: number[]) {
  const asked: number[] = [];
  const statsOf = async (id: number) => {
    asked.push(id);
    return ids.includes(id) ? id * 10 : undefined;
  };
  return { asked, statsOf };
}

describe("existingCampaigns (de 1 até a primeira campanha que não existe)", () => {
  it("acha 1 a 4 e para ao perguntar pela 5, que não existe", async () => {
    const { asked, statsOf } = fake([1, 2, 3, 4]);
    expect(await existingCampaigns(statsOf)).toEqual([[1, 10], [2, 20], [3, 30], [4, 40]]);
    expect(asked).toEqual([1, 2, 3, 4, 5]);
  });

  it("não pula buraco: depois da primeira inexistente, não pergunta por mais nenhuma", async () => {
    const { asked, statsOf } = fake([1, 2, 4, 9]);
    expect(await existingCampaigns(statsOf)).toEqual([[1, 10], [2, 20]]);
    expect(asked).toEqual([1, 2, 3]);
  });

  it("sem nenhuma campanha, a lista é vazia e só a 1 é perguntada", async () => {
    const { asked, statsOf } = fake([]);
    expect(await existingCampaigns(statsOf)).toEqual([]);
    expect(asked).toEqual([1]);
  });

  it("um erro da leitura (que não seja campanha inexistente) sobe, em vez de virar fim da lista", async () => {
    const statsOf = async (id: number) => {
      if (id === 2) throw new Error("RPC fora do ar");
      return id;
    };
    await expect(existingCampaigns(statsOf)).rejects.toThrow("RPC fora do ar");
  });
});

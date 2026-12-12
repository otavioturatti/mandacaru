// Erro com código estável, para o site traduzir. A mensagem continua em português: é o que
// os scripts mostram no terminal e o que os testes conferem. O site troca a mensagem pelo
// texto do idioma escolhido, pela chave `error.<code>` de web/src/i18n.ts, com os mesmos
// parâmetros (web/src/lib/errors.ts). Sem dependência do Node: roda nos dois lados.
export class CodedError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly params: Record<string, string | number> = {},
  ) {
    super(message);
    this.name = "CodedError";
  }
}

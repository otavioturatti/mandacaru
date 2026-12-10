// Textos do site em português (padrão) e inglês. Interpolação: {nome}.
export type Lang = "pt" | "en";

const pt = {
  "meta.title": "Mandacaru: auxílio emergencial com prova de conhecimento zero",
  "skip": "Pular para o conteúdo",
  "lang.label": "Idioma",
  "header.tagline": "Auxílio emergencial pago na blockchain sem expor quem recebeu.",
  "header.intro1":
    "Cada família cadastrada saca uma vez, para uma carteira nova, com uma prova de conhecimento zero que diz \"estou na lista\" sem dizer qual família é.",
  "header.intro2":
    "O contrato na rede Stellar confere a prova, paga e recusa o segundo saque; ninguém, nem o órgão que cadastrou, liga o pagamento à família.",
  "header.network": "Testnet da Stellar, com dinheiro de teste (BRLt)",
  "nav.label": "Seções",
  "nav.panel": "1. Painel público",
  "nav.claim": "2. Sacar como família de teste",
  "nav.attacks": "3. Tentar fraudar",

  "panel.title": "1. Painel público",
  "panel.lead":
    "Os números vêm direto do contrato. Seu navegador baixa a lista de compromissos publicada, recalcula a raiz da árvore de Poseidon e compara com a raiz que o contrato gravou.",
  "panel.contracts": "Contratos na testnet",
  "panel.contract.aid": "aid: campanhas, lista de famílias e pagamentos",
  "panel.contract.verifier": "verifier: confere a prova Groth16 (sem admin e sem upgrade)",
  "panel.contract.token": "token BRLt: real de teste",
  "panel.refresh": "Atualizar",
  "panel.loading": "Lendo o contrato na testnet…",
  "panel.error": "Não foi possível ler a rede: {message}",
  "panel.none": "Nenhuma campanha encontrada.",
  "panel.campaign": "Campanha {id}",
  "panel.demoBadge": "demonstração do site",
  "panel.enrolled": "Famílias cadastradas",
  "panel.claimed": "Saques",
  "panel.paid": "Total pago",
  "panel.balance": "Saldo da campanha",
  "panel.amount": "Valor por família",
  "panel.deadline": "Prazo de saque",
  "panel.state": "Situação",
  "state.open": "aberta",
  "state.expired": "encerrada pelo prazo",
  "state.closed": "fechada pelo órgão",
  "state.closedExpired": "fechada pelo órgão, prazo vencido",
  "panel.root.onChain": "Raiz gravada no contrato",
  "panel.root.computed": "Raiz recalculada no seu navegador",
  "panel.root.pending": "Conferindo a raiz no seu navegador…",
  "panel.root.ok": "Raiz conferida no seu navegador: {count} compromissos, {ms} ms",
  "panel.root.bad": "A raiz recalculada não confere com a do contrato",
  "panel.root.error": "Não foi possível conferir a raiz: {message}",
  "panel.audit.ok": "Sem compromisso repetido; saques e total pago batem com os cadastros",
  "panel.txs": "Transações",
  "tx.enroll": "cadastro",
  "tx.open": "abertura",
  "tx.mint": "emissão",
  "tx.fund": "doação",
  "panel.allTxs": "todas as transações do aid",

  "claim.title": "2. Sacar como uma família de teste",
  "claim.lead":
    "Você faz o papel de uma das {total} famílias da campanha {campaign}. As credenciais dessa campanha são públicas de propósito: valem só para esta demonstração, com dinheiro de teste. Numa campanha de verdade, os segredos ficam só no celular da família.",
  "claim.credential.label": "Credencial de demonstração (1 a {total})",
  "claim.credential.random": "Sortear uma ainda não usada",
  "claim.credential.loading": "Carregando as credenciais de demonstração…",
  "claim.credential.picking": "Procurando uma credencial que ainda não sacou…",
  "claim.credential.info": "Família nº {family}, compromisso {commitment}…",
  "claim.credential.free": "ainda não sacou nesta campanha",
  "claim.credential.spent": "já sacou nesta campanha: escolha outra",
  "claim.credential.none": "Todas as credenciais já sacaram.",
  "claim.credential.note":
    "Para dizer se a credencial já foi usada, o site pergunta ao contrato pelo nullifier dela. Uma família de verdade não faz essa consulta: quem opera a RPC veria o nullifier antes do saque.",
  "claim.start": "Gerar a prova e sacar",
  "claim.again": "Sacar com outra credencial",
  "claim.running": "Sacando…",
  "step.wallet": "Criar uma carteira nova para receber",
  "step.tree": "Baixar a lista publicada e montar o caminho na árvore",
  "step.circuit": "Baixar o circuito (main.wasm e chave de prova)",
  "step.prove": "Gerar a prova Groth16 no seu navegador",
  "step.relayer": "Criar uma conta descartável que faz o papel do relayer (friendbot)",
  "step.submit": "Simular e enviar o saque (claim)",
  "step.balance": "Conferir o saldo da carteira nova",
  "step.status.waiting": "aguardando",
  "step.status.running": "em andamento",
  "step.status.done": "feito",
  "step.status.error": "falhou",
  "step.detail.wallet": "{address}",
  "step.detail.tree": "folha {position} de {enrolled}; a raiz confere com a do contrato",
  "step.detail.circuit": "{mb} MB, conferidos pelo sha256",
  "step.detail.prove": "prova gerada em {seconds} s",
  "step.detail.relayer": "{address}",
  "step.detail.submit": "transação {hash}",
  "step.detail.balance": "{amount}",
  "claim.leaves.title": "O que sai do seu navegador",
  "claim.leaves.campaign": "Campanha",
  "claim.leaves.recipient": "Destinatário (a carteira nova)",
  "claim.leaves.nullifier": "Nullifier desta campanha",
  "claim.leaves.proof": "Prova (pontos a, b e c)",
  "claim.leaves.sender": "Quem assina e paga a taxa: a conta descartável do relayer",
  "claim.leaves.empty": "Aparece aqui depois da prova.",
  "claim.stays.title": "O que nunca sai",
  "claim.stays.secrets": "Os dois segredos da credencial (nullifierKey e secret)",
  "claim.stays.which": "Qual família é, e a posição dela na lista",
  "claim.stays.path": "O caminho na árvore usado na prova",
  "claim.stays.wallet": "A chave secreta da carteira nova (fica só nesta aba)",
  "claim.done":
    "Pronto: a carteira nova recebeu {amount} sem assinar nada. A transação mostra o relayer, a carteira, o nullifier e a prova; não mostra qual das {total} famílias sacou.",
  "claim.viewTx": "Ver a transação no stellar.expert",
  "claim.error": "O saque falhou: {message}",

  "attacks.title": "3. Tentar fraudar",
  "attacks.lead":
    "Três fraudes contra o contrato. Aqui elas são só simuladas: a rede executa o contrato de verdade e devolve a resposta, mas nada é enviado nem cobrado.",
  "attacks.try": "Tentar",
  "attacks.running": "Simulando…",
  "attacks.replay.title": "(a) Sacar de novo com a mesma credencial",
  "attacks.replay.what": "Reenvia um saque que já aconteceu: a mesma prova, o mesmo nullifier.",
  "attacks.replay.source.mine": "Usa o seu saque da seção 2.",
  "attacks.replay.source.demo": "Usa um saque já feito na campanha {campaign} (transação {hash}). Se você sacar na seção 2, passa a usar o seu.",
  "attacks.replay.why":
    "O contrato guarda cada nullifier usado. A mesma credencial gera sempre o mesmo nullifier nesta campanha, então o segundo saque é recusado, mesmo com uma prova válida.",
  "attacks.valid.title": "Para (b) e (c), uma prova válida que ainda não foi usada",
  "attacks.valid.what":
    "O site gera agora uma prova válida de outra credencial de demonstração, para uma carteira nova, e não envia. As duas fraudes partem dela.",
  "attacks.valid.make": "Gerar a prova válida",
  "attacks.valid.making": "Gerando a prova…",
  "attacks.valid.ready": "Prova válida pronta (família nº {family}, {seconds} s). Ela não foi enviada.",
  "attacks.swap.title": "(b) Trocar o destinatário de uma prova válida",
  "attacks.swap.what": "Um relayer desonesto mantém a prova da família e troca a carteira de destino pela dele.",
  "attacks.swap.why":
    "O contrato recalcula o hash do destinatário a partir do endereço da chamada. A prova foi feita para outra carteira, então ela não confere.",
  "attacks.forged.title": "(c) Adulterar a prova",
  "attacks.forged.what":
    "Troca o ponto C da prova pelo ponto A: continuam pontos válidos da curva, mas a equação do Groth16 não fecha.",
  "attacks.forged.why": "O verifier confere a prova com a chave embutida e devolve falso; o aid recusa e nada é pago.",
  "attacks.needValid": "Gere a prova válida acima primeiro.",
  "attacks.control.ok": "Controle: o pacote original, sem fraude, seria aceito.",
  "attacks.control.bad": "Controle: o pacote original seria recusado ({name}, #{code}).",
  "attacks.rejected": "Recusado pelo contrato: {name} (#{code})",
  "attacks.accepted": "O contrato aceitaria esta chamada. Isso não deveria acontecer.",
  "attacks.unchanged": "Nada mudou: nullifier gasto antes {before}, depois {after}; saldo de quem receberia {balance}.",
  "attacks.thief": "Carteira do ladrão: {address}",
  "attacks.error": "A simulação falhou: {message}",
  "attacks.yes": "sim",
  "attacks.no": "não",
  "attacks.failed.title": "Fraudes enviadas de verdade para a rede",
  "attacks.failed.text":
    "Uma prova forjada também foi enviada sem simulação. A rede aceitou a transação, o contrato recusou durante a execução com InvalidProof (#8), e ela ficou gravada como FAILED, com o nullifier livre: a família continua podendo sacar.",
  "attacks.failed.demo": "demonstração (npm run demo)",
  "attacks.failed.video": "demonstração gravada para o vídeo",
  "attacks.failed.failedTx": "npm run attack:failed-tx",
  "attacks.failed.more": "Todas as transações estão em docs/DEMO_TXS.md",

  "error.7": "Esta credencial já sacou nesta campanha.",
  "error.8": "O contrato recusou a prova.",
  "error.15": "O prazo de saque da campanha acabou.",
  "error.16": "Todas as famílias da campanha já sacaram.",
  "error.17": "A campanha está sem saldo.",
  "error.2": "A campanha está fechada.",

  "files.title": "Arquivos do circuito que o seu navegador usa",
  "files.text":
    "Os mesmos do repositório, conferidos pelo sha256 depois do download. A chave de prova vem da cerimônia de desenvolvimento descrita no modelo de ameaças.",

  "hero.caatinga": "No caminho, mandamos uma correção para o próprio Caatinga, e o mantenedor aceitou:",
  "hero.caatingaLink": "PR #383 (ctg smoke)",
  "footer.repo": "Código no GitHub",
  "footer.video": "Vídeo da demonstração",
  "footer.threat": "Modelo de ameaças",
  "footer.txs": "Transações da demo",
  "footer.note":
    "Feito com o Caatinga para a trilha Zero-Knowledge & Privacy do Latam Caatinga Bounties. Tudo roda na testnet: o BRLt é um token de teste, sem valor.",
} as const;

export type Key = keyof typeof pt;

const en: Record<Key, string> = {
  "meta.title": "Mandacaru: emergency aid with zero-knowledge proofs",
  "skip": "Skip to content",
  "lang.label": "Language",
  "header.tagline": "Emergency aid paid on a blockchain without exposing who received it.",
  "header.intro1":
    "Each enrolled family claims once, to a fresh wallet, with a zero-knowledge proof that says \"I am on the list\" without saying which family it is.",
  "header.intro2":
    "The contract on Stellar checks the proof, pays and refuses a second claim; nobody, not even the agency that enrolled the families, links the payment to the family.",
  "header.network": "Stellar testnet, with test money (BRLt)",
  "nav.label": "Sections",
  "nav.panel": "1. Public dashboard",
  "nav.claim": "2. Claim as a test family",
  "nav.attacks": "3. Try to cheat",

  "panel.title": "1. Public dashboard",
  "panel.lead":
    "The numbers come straight from the contract. Your browser downloads the published list of commitments, recomputes the root of the Poseidon tree and compares it with the root the contract stored.",
  "panel.contracts": "Contracts on testnet",
  "panel.contract.aid": "aid: campaigns, list of families and payments",
  "panel.contract.verifier": "verifier: checks the Groth16 proof (no admin, no upgrade)",
  "panel.contract.token": "BRLt token: test real",
  "panel.refresh": "Refresh",
  "panel.loading": "Reading the contract on testnet…",
  "panel.error": "Could not read the network: {message}",
  "panel.none": "No campaign found.",
  "panel.campaign": "Campaign {id}",
  "panel.demoBadge": "site demo",
  "panel.enrolled": "Enrolled families",
  "panel.claimed": "Claims",
  "panel.paid": "Total paid",
  "panel.balance": "Campaign balance",
  "panel.amount": "Amount per family",
  "panel.deadline": "Claim deadline",
  "panel.state": "Status",
  "state.open": "open",
  "state.expired": "ended by deadline",
  "state.closed": "closed by the agency",
  "state.closedExpired": "closed by the agency, deadline passed",
  "panel.root.onChain": "Root stored in the contract",
  "panel.root.computed": "Root recomputed in your browser",
  "panel.root.pending": "Checking the root in your browser…",
  "panel.root.ok": "Root checked in your browser: {count} commitments, {ms} ms",
  "panel.root.bad": "The recomputed root does not match the contract's",
  "panel.root.error": "Could not check the root: {message}",
  "panel.audit.ok": "No repeated commitment; claims and total paid match the enrollments",
  "panel.txs": "Transactions",
  "tx.enroll": "enrollment",
  "tx.open": "opening",
  "tx.mint": "mint",
  "tx.fund": "donation",
  "panel.allTxs": "all aid transactions",

  "claim.title": "2. Claim as a test family",
  "claim.lead":
    "You play one of the {total} families of campaign {campaign}. The credentials of this campaign are public on purpose: they only work for this demo, with test money. In a real campaign, the secrets stay on the family's phone.",
  "claim.credential.label": "Demo credential (1 to {total})",
  "claim.credential.random": "Pick an unused one",
  "claim.credential.loading": "Loading the demo credentials…",
  "claim.credential.picking": "Looking for a credential that has not claimed yet…",
  "claim.credential.info": "Family #{family}, commitment {commitment}…",
  "claim.credential.free": "has not claimed in this campaign yet",
  "claim.credential.spent": "already claimed in this campaign: pick another",
  "claim.credential.none": "Every credential has already claimed.",
  "claim.credential.note":
    "To tell whether a credential was used, the site asks the contract about its nullifier. A real family does not make this query: whoever runs the RPC would see the nullifier before the claim.",
  "claim.start": "Generate the proof and claim",
  "claim.again": "Claim with another credential",
  "claim.running": "Claiming…",
  "step.wallet": "Create a fresh wallet to receive",
  "step.tree": "Download the published list and build the path in the tree",
  "step.circuit": "Download the circuit (main.wasm and proving key)",
  "step.prove": "Generate the Groth16 proof in your browser",
  "step.relayer": "Create a throwaway account that plays the relayer (friendbot)",
  "step.submit": "Simulate and send the claim",
  "step.balance": "Check the balance of the fresh wallet",
  "step.status.waiting": "waiting",
  "step.status.running": "running",
  "step.status.done": "done",
  "step.status.error": "failed",
  "step.detail.wallet": "{address}",
  "step.detail.tree": "leaf {position} of {enrolled}; the root matches the contract's",
  "step.detail.circuit": "{mb} MB, checked by sha256",
  "step.detail.prove": "proof generated in {seconds} s",
  "step.detail.relayer": "{address}",
  "step.detail.submit": "transaction {hash}",
  "step.detail.balance": "{amount}",
  "claim.leaves.title": "What leaves your browser",
  "claim.leaves.campaign": "Campaign",
  "claim.leaves.recipient": "Recipient (the fresh wallet)",
  "claim.leaves.nullifier": "Nullifier for this campaign",
  "claim.leaves.proof": "Proof (points a, b and c)",
  "claim.leaves.sender": "Who signs and pays the fee: the relayer's throwaway account",
  "claim.leaves.empty": "Shows up here after the proof.",
  "claim.stays.title": "What never leaves",
  "claim.stays.secrets": "The two secrets of the credential (nullifierKey and secret)",
  "claim.stays.which": "Which family it is, and its position in the list",
  "claim.stays.path": "The tree path used in the proof",
  "claim.stays.wallet": "The secret key of the fresh wallet (stays in this tab only)",
  "claim.done":
    "Done: the fresh wallet received {amount} without signing anything. The transaction shows the relayer, the wallet, the nullifier and the proof; it does not show which of the {total} families claimed.",
  "claim.viewTx": "See the transaction on stellar.expert",
  "claim.error": "The claim failed: {message}",

  "attacks.title": "3. Try to cheat",
  "attacks.lead":
    "Three attacks on the contract. Here they are only simulated: the network runs the real contract and returns its answer, but nothing is sent or charged.",
  "attacks.try": "Try",
  "attacks.running": "Simulating…",
  "attacks.replay.title": "(a) Claim again with the same credential",
  "attacks.replay.what": "Resends a claim that already happened: same proof, same nullifier.",
  "attacks.replay.source.mine": "Uses your claim from section 2.",
  "attacks.replay.source.demo": "Uses a claim already made in campaign {campaign} (transaction {hash}). If you claim in section 2, it uses yours.",
  "attacks.replay.why":
    "The contract stores every used nullifier. A credential always yields the same nullifier in this campaign, so the second claim is refused, even with a valid proof.",
  "attacks.valid.title": "For (b) and (c), a valid proof that has not been used",
  "attacks.valid.what":
    "The site now generates a valid proof for another demo credential, to a fresh wallet, and does not send it. Both attacks start from it.",
  "attacks.valid.make": "Generate the valid proof",
  "attacks.valid.making": "Generating the proof…",
  "attacks.valid.ready": "Valid proof ready (family #{family}, {seconds} s). It was not sent.",
  "attacks.swap.title": "(b) Swap the recipient of a valid proof",
  "attacks.swap.what": "A dishonest relayer keeps the family's proof and swaps the destination wallet for its own.",
  "attacks.swap.why":
    "The contract recomputes the recipient hash from the address in the call. The proof was made for another wallet, so it does not check out.",
  "attacks.forged.title": "(c) Tamper with the proof",
  "attacks.forged.what":
    "Replaces point C of the proof with point A: they are still valid curve points, but the Groth16 equation does not hold.",
  "attacks.forged.why": "The verifier checks the proof with the embedded key and returns false; the aid refuses and nothing is paid.",
  "attacks.needValid": "Generate the valid proof above first.",
  "attacks.control.ok": "Control: the original package, without the attack, would be accepted.",
  "attacks.control.bad": "Control: the original package would be refused ({name}, #{code}).",
  "attacks.rejected": "Refused by the contract: {name} (#{code})",
  "attacks.accepted": "The contract would accept this call. This should not happen.",
  "attacks.unchanged": "Nothing changed: nullifier spent before {before}, after {after}; balance of the would-be recipient {balance}.",
  "attacks.thief": "Thief's wallet: {address}",
  "attacks.error": "The simulation failed: {message}",
  "attacks.yes": "yes",
  "attacks.no": "no",
  "attacks.failed.title": "Attacks actually sent to the network",
  "attacks.failed.text":
    "A forged proof was also sent without simulation. The network accepted the transaction, the contract refused it during execution with InvalidProof (#8), and it was recorded as FAILED, with the nullifier still free: the family can still claim.",
  "attacks.failed.demo": "demo (npm run demo)",
  "attacks.failed.video": "demo recorded for the video",
  "attacks.failed.failedTx": "npm run attack:failed-tx",
  "attacks.failed.more": "Every transaction is in docs/DEMO_TXS.md",

  "error.7": "This credential has already claimed in this campaign.",
  "error.8": "The contract refused the proof.",
  "error.15": "The claim deadline of the campaign has passed.",
  "error.16": "Every family in the campaign has already claimed.",
  "error.17": "The campaign has no balance left.",
  "error.2": "The campaign is closed.",

  "files.title": "Circuit files your browser uses",
  "files.text":
    "The same as in the repository, checked by sha256 after download. The proving key comes from the development ceremony described in the threat model.",

  "hero.caatinga": "Along the way we sent a fix to Caatinga itself, and the maintainer merged it:",
  "hero.caatingaLink": "PR #383 (ctg smoke)",
  "footer.repo": "Code on GitHub",
  "footer.video": "Demo video",
  "footer.threat": "Threat model",
  "footer.txs": "Demo transactions",
  "footer.note":
    "Built with Caatinga for the Zero-Knowledge & Privacy track of the Latam Caatinga Bounties. Everything runs on testnet: BRLt is a test token with no value.",
};

const dictionaries: Record<Lang, Record<Key, string>> = { pt, en };

let current: Lang = "pt";

export function setLang(lang: Lang): void {
  current = lang;
}

export function lang(): Lang {
  return current;
}

export function t(key: Key, params: Record<string, string | number> = {}): string {
  const text = dictionaries[current][key] ?? pt[key];
  return text.replace(/\{(\w+)\}/g, (_, name: string) => (name in params ? String(params[name]) : `{${name}}`));
}

/** As chaves de um idioma, para o teste conferir que os dois têm as mesmas. */
export function keysOf(l: Lang): string[] {
  return Object.keys(dictionaries[l]);
}

export function hasKey(key: string): key is Key {
  return key in pt;
}

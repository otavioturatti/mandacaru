// Textos do site em português (padrão) e inglês. Interpolação: {nome}.
export type Lang = "pt" | "en";

const pt = {
  "meta.title": "Mandacaru: auxílio emergencial sem expor quem recebeu",
  "skip": "Pular para o conteúdo",
  "lang.label": "Idioma",
  "nav.label": "Seções",
  "nav.claim": "Sacar",
  "nav.attacks": "Tentar enganar",
  "nav.audit": "Conferir",

  "hero.title": "Algumas destas famílias já receberam o auxílio. Nem a rede sabe quais.",
  "hero.rules.title": "Regras da campanha {campaign}",
  "hero.rules.where": "Para quem mora em",
  "hero.rules.income": "Renda por pessoa",
  "hero.rules.incomeValue": "até {max} por mês",
  "hero.rules.amount": "Valor",
  "hero.rules.amountValue": "{amount} por família, uma vez só",
  "hero.rules.deadline": "Prazo",
  "hero.rules.deadlineValue": "até {deadline}",
  "hero.text":
    "Cada flor é uma família do cadastro único publicado na rede Stellar. Para sacar, a família prova que a flor dela está no campo e que cumpre as regras, sem dizer qual flor é, onde mora nem quanto ganha. O dinheiro vai para uma carteira nova.",
  "hero.stats": "Na testnet, até agora: {claimed} de no máximo {max} saques, e {balance} de saldo.",
  "hero.stats.loading": "Lendo as regras da campanha {campaign} no contrato…",
  "hero.cta": "Sacar como uma das famílias",
  "hero.audit": "Conferir as contas",
  "field.label": "Campo com as {total} famílias do cadastro único. Use as setas para ver a folha de cada uma.",
  "field.caption":
    "Passe o mouse, toque ou use as setas para ver a folha de cada flor: o hash do segredo da família com o município e a renda. Quem já sacou não está marcado.",
  "field.privacy":
    "As {demo} famílias de demonstração têm os segredos públicos, por isso este site consegue ver quais delas já sacaram. A rede, sozinha, não liga um saque a uma flor. Numa campanha real, só a própria família sabe.",
  "field.readout": "Folha nº {n} do cadastro",
  "field.loading": "Lendo o cadastro publicado na rede…",
  "field.error": "Não foi possível ler o cadastro: {message}",
  "field.retry": "Tentar de novo",

  "claim.title": "Sacar como uma das famílias",
  "claim.lead":
    "Você faz o papel de uma das {total} famílias de demonstração do cadastro: {fit} se encaixam nas regras da campanha {campaign} e {out} não. As credenciais delas são públicas de propósito, com dinheiro de teste. Como o cadastro só cresce, elas valem em qualquer campanha deste aid aberta depois delas; por isso, este aid da testnet é só de demonstração. Numa campanha de verdade, os segredos ficam no celular da família.",
  "claim.credential.label": "Credencial (1 a {total})",
  "claim.credential.random": "Sortear uma que se encaixa e ainda não sacou",
  "claim.credential.loading": "Carregando as credenciais de demonstração…",
  "claim.credential.picking": "Procurando uma credencial que se encaixa e ainda não sacou…",
  "claim.credential.checking": "Conferindo a credencial nº {family}…",
  "claim.credential.free": "A credencial nº {family} se encaixa nas regras e ainda não sacou.",
  "claim.credential.onlyOne":
    "A credencial nº {family} é a única que se encaixa e ainda não sacou: ela continua escolhida, e o saque dela segue possível.",
  "claim.credential.spent": "A credencial nº {family} já sacou. Escolha outra.",
  "claim.credential.outside": "A credencial nº {family} não se encaixa: {reason}. O circuito não deixa gerar a prova.",
  "claim.credential.outsideLink": "Ver essa tentativa",
  "reason.municipio": "o município não está na lista",
  "reason.renda": "a renda passa do limite",
  "claim.credential.none":
    "As {fit} credenciais de demonstração que se encaixam já sacaram, e cada uma saca uma vez só: não há mais saque de demonstração na campanha {campaign}.",
  "claim.credential.note":
    "Para dizer se a credencial já sacou, o site pergunta ao contrato pelo nullifier dela. Uma família de verdade não faria essa consulta, porque quem opera a RPC veria o nullifier antes do saque.",
  "claim.start": "Gerar a prova e sacar",
  "claim.again": "Sacar com outra credencial",
  "claim.running": "Sacando…",
  "claim.steps": "Etapas do saque",
  "step.wallet": "Criar uma carteira nova",
  "step.tree": "Montar o caminho até a raiz",
  "step.circuit": "Baixar o circuito",
  "step.prove": "Gerar a prova",
  "step.relayer": "Criar o relayer descartável",
  "step.submit": "Enviar o saque",
  "step.balance": "Conferir o saldo",
  "step.status.waiting": "aguardando",
  "step.status.running": "em andamento",
  "step.status.done": "feito",
  "step.status.error": "falhou",
  "step.detail.tree": "folha {position} de {enrolled}, raiz e regras conferidas",
  "step.detail.circuit": "{mb} MB, sha256 igual ao gravado no build",
  "step.detail.prove": "{seconds} s no seu navegador",
  "step.detail.relayer": "conta nova, paga pelo friendbot",
  "step.detail.submit": "aceito pelo contrato",
  "step.detail.balance": "{amount} na carteira nova",

  "browser.title": "Só no seu navegador",
  "browser.flower.mine": "A flor em destaque é a da credencial nº {family}. Numa campanha real, só a família saberia qual é; aqui a credencial é pública.",
  "browser.flower.back": "A prova saiu, e a sua flor voltou para o meio das outras. A prova não diz qual é.",
  "browser.flower.none": "Escolha uma credencial para ver a flor dela.",
  "browser.secrets": "Os dois segredos da credencial",
  "browser.data": "O que o órgão cadastrou",
  "browser.municipio": "município",
  "browser.renda": "renda por pessoa",
  "browser.check.title": "A conferência, feita aqui",
  "browser.check.municipio.ok": "O seu município está na lista da campanha.",
  "browser.check.municipio.bad": "O seu município não está na lista da campanha.",
  "browser.check.renda.ok": "A sua renda está abaixo do limite de {max}.",
  "browser.check.renda.equal": "A sua renda é igual ao limite de {max}, que ainda vale.",
  "browser.check.renda.bad": "A sua renda passa do limite de {max}.",
  "browser.check.waiting": "Lendo as regras da campanha no contrato…",
  "browser.check.note":
    "As regras vêm do contrato; o município e a renda não saem desta aba. A prova leva só o resultado.",
  "browser.wallet": "Carteira nova",
  "browser.wallet.note": "A chave secreta dela fica só nesta aba.",
  "browser.wallet.waiting": "criada no primeiro passo",
  "browser.climb.title": "O caminho da sua folha até a raiz",
  "browser.climb.text":
    "Seu navegador sobe os 16 níveis da árvore do cadastro, da sua folha até a raiz que a campanha gravou na abertura. A prova afirma esse caminho sem mostrá-lo.",
  "browser.climb.leaf": "folha",
  "browser.climb.root": "raiz",
  "browser.climb.level": "nível {n}",
  "browser.climb.waiting": "aguardando",
  "browser.climb.ok": "Igual à raiz gravada no contrato.",

  "network.title": "O que a rede vê",
  "network.text":
    "Aqui aparece o que vai na transação do saque. Sozinho, nada disto diz qual família sacou; como as credenciais de demonstração são públicas, quem tem o arquivo delas liga este nullifier à credencial. Antes do saque, o navegador também consulta o RPC sobre os nullifiers das credenciais públicas (is_spent), para saber quais já sacaram. Numa campanha real, a família não consultaria nem o seu: quem opera o RPC veria o nullifier antes do saque (ver o modelo de ameaças).",
  "network.campaign": "Campanha",
  "network.root": "Raiz do cadastro",
  "network.criteria": "Regras (criteriaHash)",
  "network.nullifier": "Nullifier",
  "network.recipient": "Destinatário",
  "network.proof": "Prova",
  "network.relayer": "Enviado por",
  "network.tx": "Transação",
  "network.balance": "Saldo da carteira nova",
  "network.waiting": "ainda não",
  "network.relayer.note": "conta descartável, criada agora",
  "network.criteria.note":
    "A rede confere as regras da campanha, não os seus dados: este hash resume os municípios e a renda máxima, e é o mesmo para todas as famílias.",
  "claim.done": "A carteira nova recebeu {amount} sem assinar nada.",
  "claim.viewTx": "Ver a transação no stellar.expert",
  "claim.error": "O saque não terminou: {message}",
  "claim.dissolved": "A prova saiu. Sua flor voltou para o meio das outras.",

  "attacks.title": "Tente enganar o contrato",
  "attacks.lead":
    "Cada tentativa roda de verdade: o circuito no seu navegador, ou o contrato na testnet, só em simulação. A rede responde, mas nada é enviado nem cobrado.",
  "attacks.running": "Simulando…",
  "attacks.replay.title": "Sacar duas vezes com a mesma credencial",
  "attacks.replay.button": "Simular o saque repetido",
  "attacks.replay.what": "Reenvia um saque que já aconteceu, com a mesma prova e o mesmo nullifier.",
  "attacks.replay.source.mine": "Usa o saque que você acabou de fazer:",
  "attacks.replay.source.demo": "Usa um saque já feito na campanha {campaign}. Se você sacar acima, passa a usar o seu:",
  "attacks.replay.why":
    "O contrato guarda cada nullifier usado. A mesma credencial gera sempre o mesmo nullifier nesta campanha, então o segundo saque é recusado (AlreadyClaimed), mesmo com uma prova válida.",
  "attacks.swap.title": "Desviar o dinheiro para outra carteira",
  "attacks.swap.button": "Simular a troca de carteira",
  "attacks.swap.what": "Um relayer desonesto mantém a prova da família e troca a carteira de destino pela dele.",
  "attacks.swap.why":
    "O contrato recalcula o hash do destinatário a partir do endereço da chamada. A prova foi feita para outra carteira, então não confere (InvalidProof).",
  "attacks.forged.title": "Adulterar a prova",
  "attacks.forged.button": "Simular a prova adulterada",
  "attacks.forged.what":
    "Troca o ponto C da prova pelo ponto A. Os dois continuam sendo pontos válidos da curva, mas a conta do Groth16 não fecha.",
  "attacks.forged.why": "O verifier confere a prova com a chave embutida e devolve falso; o aid recusa (InvalidProof) e nada é pago.",
  "attacks.outside.title": "Família de fora da regra tenta sacar",
  "attacks.outside.button": "Tentar com uma credencial de fora",
  "attacks.outside.what":
    "Uma das {out} credenciais que não se encaixam pede a prova com os dados verdadeiros dela. A folha está no cadastro, mas o município ou a renda não cumprem as regras.",
  "attacks.outside.who": "Credencial nº {family}: {municipio}, renda de {renda} por pessoa.",
  "attacks.outside.running": "Calculando o witness…",
  "attacks.outside.facts":
    "O circuito parou em {template} ({file}, linha {line}) depois de {seconds} s. Sem prova, não há o que enviar: nenhuma transação.",
  "attacks.outside.why":
    "A prova só existe se o município estiver na lista e a renda não passar do limite. Mentir também não adianta: com outro município ou outra renda, a folha muda e deixa de estar no cadastro.",
  "attacks.cross.title": "Usar a prova numa campanha com outras regras",
  "attacks.cross.button": "Simular a prova na campanha {other}",
  "attacks.cross.what":
    "Leva uma prova válida da campanha {campaign} para a campanha {other} ({name}), que tem outros municípios e outro limite de renda.",
  "attacks.cross.rules": "Regras da campanha {other}: {rules}.",
  "attacks.cross.why":
    "A prova traz o escopo, a raiz e o hash das regras da campanha {campaign}. O contrato monta os sinais públicos com os da campanha {other}, e a conta do Groth16 não fecha (InvalidProof).",
  "attacks.cross.failed":
    "Isso já foi enviado de verdade, sem simulação, da campanha 1 para a 3: a transação ficou gravada como FAILED.",
  "attacks.valid.needed": "Antes, o site gera uma prova válida de outra família que se encaixa, e não a envia.",
  "attacks.valid.making": "Gerando uma prova válida de outra família…",
  "attacks.valid.ready": "Parte de uma prova válida da credencial nº {family}, gerada em {seconds} s e não enviada.",
  "attacks.valid.none":
    "Não há credencial livre para a prova de controle: as {fit} credenciais de demonstração que se encaixam já sacaram. Sem uma prova válida ainda não usada, esta fraude não tem de onde partir.",
  "attacks.valid.onlySelected":
    "A única credencial livre que se encaixa é a nº {family}, a escolhida para o seu saque. A prova de controle precisa ser de outra credencial, e não sobrou nenhuma.",
  "attacks.why.controlSpent":
    "O contrato recusou pelo nullifier já gasto (AlreadyClaimed), antes de olhar a prova: a credencial da prova de controle foi sacada enquanto isso. O site descartou essa prova de controle; na próxima tentativa, gera outra.",
  "attacks.why.closed": "A campanha {target} foi fechada pelo órgão (CampaignClosed): o contrato recusa antes de olhar a prova.",
  "attacks.why.windowOver": "A campanha {target} passou do prazo de saque (ClaimWindowOver): o contrato recusa antes de olhar a prova.",
  "attacks.why.allClaimed": "A campanha {target} chegou ao teto de saques (AllClaimed): o contrato recusa antes de olhar a prova.",
  "attacks.why.funds":
    "A campanha {target} não tem saldo para pagar mais um saque (InsufficientFunds): o contrato recusa antes de olhar a prova.",
  "attacks.why.other":
    "O contrato recusou com {name} (erro {code}), e não com o erro que esta fraude espera; a explicação desta fraude não vale para essa recusa.",
  "attacks.thief": "Carteira do ladrão:",
  "attacks.control.ok": "Sem a fraude, o mesmo pacote seria aceito.",
  "attacks.control.bad": "Sem a fraude, o pacote seria recusado ({name}, erro {code}).",
  "stamp.7": "Recusado: saque repetido (erro 7)",
  "stamp.8": "Recusado: prova inválida (erro 8)",
  "stamp.other": "Recusado: {name} (erro {code})",
  "stamp.noProof.municipio": "Sem prova: município fora da lista",
  "stamp.noProof.renda": "Sem prova: renda acima do limite",
  "attacks.accepted": "Aceito. Isso não deveria acontecer.",
  "attacks.unchanged": "Nada mudou na rede. Nullifier gasto: {before} antes, {after} depois. Saldo de quem receberia: {balance}.",
  "attacks.error": "A simulação não terminou: {message}",
  "attacks.yes": "sim",
  "attacks.no": "não",
  "attacks.failed":
    "Também enviamos provas inválidas de verdade, sem simulação. A rede aceitou as transações, o contrato as recusou durante a execução, e elas ficaram gravadas como FAILED, com o nullifier livre:",
  "attacks.failed.demo": "prova forjada no npm run demo",
  "attacks.failed.crossCampaign": "prova da campanha 1 enviada à 3",
  "attacks.failed.forged": "prova forjada na campanha 1",
  "attacks.failed.more": "Todas as transações da demo",

  "audit.title": "Confira você mesmo",
  "audit.lead":
    "Os números vêm direto do contrato. Seu navegador baixa o cadastro publicado, recalcula a raiz e compara com a que o contrato guarda. Depois, para cada campanha, recalcula a raiz das folhas que já existiam quando ela abriu e o hash das regras dela, e compara com os que ela gravou.",
  "audit.refresh": "Ler o contrato de novo",
  "audit.loading": "Lendo o contrato na testnet…",
  "audit.error": "Não foi possível ler a rede: {message}",
  "audit.none": "Nenhuma campanha encontrada.",
  "audit.registry.title": "Cadastro único",
  "audit.registry.count": "{count} folhas publicadas; o contrato registra {enrolled}.",
  "audit.registry.pending": "Recalculando a raiz do cadastro…",
  "audit.registry.ok": "A raiz recalculada no seu navegador é igual à do registry_stats() ({ms} ms).",
  "audit.registry.bad": "A raiz recalculada no seu navegador é diferente da do registry_stats().",
  "audit.caption": "Campanhas do contrato aid",
  "audit.col.campaign": "Campanha",
  "audit.col.rules": "Regras",
  "audit.rules": "{municipios}; renda até {max}",
  "audit.col.enrolled": "Cadastro na abertura",
  "audit.col.claimed": "Saques e teto",
  "audit.claimed": "{claimed} de {max}",
  "audit.each": "{amount} por família",
  "audit.col.paid": "Pago",
  "audit.col.balance": "Saldo",
  "audit.col.deadline": "Prazo",
  "audit.col.root": "Raiz e regras no seu navegador",
  "audit.demo": "a do site",
  "audit.root.pending": "conferindo…",
  "audit.root.ok": "iguais às do contrato",
  "audit.root.okDetail": "{count} folhas, {ms} ms",
  "audit.root.bad": "diferentes das do contrato",
  "audit.root.error": "não conferida: {message}",
  "audit.problems": "Problemas na campanha {id}:",
  "audit.roots": "Raízes e hashes completos",
  "audit.roots.onChain": "no contrato",
  "audit.roots.computed": "no seu navegador",
  "audit.roots.criteria": "hash das regras",
  "audit.contracts": "Contratos",
  "audit.contract.aid": "aid: cadastro, campanhas e pagamentos",
  "audit.contract.verifier": "verifier: confere a prova Groth16, sem admin e sem upgrade",
  "audit.contract.token": "BRLt: o real de teste",
  "audit.txs": "Transações do cadastro e das campanhas",
  "audit.txs.registry": "Cadastro",
  "audit.txs.batch": "+{added} folhas (total {size})",
  "audit.files": "Arquivos do circuito que o seu navegador usa",
  "audit.files.text":
    "O claim.wasm e o claim.zkey são os de .artifacts/zk/claim/, versionados no repositório; o hash2.wasm não é versionado: o build do site o compila de circuits/hash2 (npm run circuit:hash2, com o circom 2.1.9 que o Caatinga fixa). Depois do download, o navegador compara o sha256 de cada um com o que o build gravou neste mesmo site. Isso pega um download corrompido ou um deploy com arquivos de outra versão, mas não um servidor comprometido, que trocaria os arquivos e os hashes juntos. A âncora é o build reproduzível: os três sha256 também estão no README, para conferir fora do site. A chave de prova vem da cerimônia de desenvolvimento descrita no modelo de ameaças.",
  "audit.files.checked": "igual ao do build",
  "state.open": "aberta",
  "state.expired": "encerrada pelo prazo",
  "state.closed": "fechada pelo órgão",
  "state.closedExpired": "fechada pelo órgão, prazo vencido",
  "tx.open": "abertura",
  "tx.mint": "emissão",
  "tx.fund": "doação",

  "error.7": "Esta credencial já sacou nesta campanha.",
  "error.8": "O contrato recusou a prova.",
  "error.15": "O prazo de saque da campanha acabou.",
  "error.16": "Todas as famílias da campanha já sacaram.",
  "error.17": "A campanha está sem saldo.",
  "error.2": "A campanha está fechada.",

  "footer.made": "Feito com o Caatinga para a trilha Zero-Knowledge & Privacy do Latam Caatinga Bounties.",
  "footer.pr": "No caminho, uma correção nossa foi aceita no próprio Caatinga:",
  "footer.prLink": "PR #383 (ctg smoke)",
  "footer.repo": "Código no GitHub",
  "footer.video": "Vídeo da demonstração",
  "footer.threat": "Modelo de ameaças",
  "footer.txs": "Transações da demo",
  "footer.licenses": "Licenças de terceiros (GPL-3.0 e outras)",
  "link.newTab": "(abre em nova aba)",
  "footer.note": "Tudo roda na testnet da Stellar. O BRLt é um token de teste, sem valor.",
} as const;

export type Key = keyof typeof pt;

const en: Record<Key, string> = {
  "meta.title": "Mandacaru: emergency aid without exposing who received it",
  "skip": "Skip to content",
  "lang.label": "Language",
  "nav.label": "Sections",
  "nav.claim": "Claim",
  "nav.attacks": "Try to cheat",
  "nav.audit": "Check",

  "hero.title": "Some of these families have already received the aid. Not even the network knows which.",
  "hero.rules.title": "Rules of campaign {campaign}",
  "hero.rules.where": "For people living in",
  "hero.rules.income": "Income per person",
  "hero.rules.incomeValue": "up to {max} a month",
  "hero.rules.amount": "Amount",
  "hero.rules.amountValue": "{amount} per family, once",
  "hero.rules.deadline": "Deadline",
  "hero.rules.deadlineValue": "until {deadline}",
  "hero.text":
    "Each flower is a family in the single registry published on the Stellar network. To claim, a family proves its flower is in the field and that it meets the rules, without saying which flower it is, where it lives or how much it earns. The money goes to a fresh wallet.",
  "hero.stats": "On testnet so far: {claimed} of at most {max} claims, and {balance} left.",
  "hero.stats.loading": "Reading the rules of campaign {campaign} from the contract…",
  "hero.cta": "Claim as one of the families",
  "hero.audit": "Check the numbers",
  "field.label": "Field with the {total} families in the single registry. Use the arrow keys to see each leaf.",
  "field.caption":
    "Hover, tap or use the arrow keys to see each flower's leaf: the hash of the family's secret with its municipality and income. Families that have claimed are not marked.",
  "field.privacy":
    "The {demo} demo families have public secrets, so this site can tell which of them have claimed. The network alone does not link a claim to a flower. In a real campaign, only the family itself knows.",
  "field.readout": "Leaf #{n} in the registry",
  "field.loading": "Reading the published registry from the network…",
  "field.error": "Could not read the registry: {message}",
  "field.retry": "Try again",

  "claim.title": "Claim as one of the families",
  "claim.lead":
    "You play one of the {total} demo families in the registry: {fit} meet the rules of campaign {campaign} and {out} do not. Their credentials are public on purpose, with test money. Since the registry only grows, they work in any campaign of this aid opened after them; that is why this testnet aid is for demonstration only. In a real campaign, the secrets stay on the family's phone.",
  "claim.credential.label": "Credential (1 to {total})",
  "claim.credential.random": "Pick one that fits and has not claimed",
  "claim.credential.loading": "Loading the demo credentials…",
  "claim.credential.picking": "Looking for a credential that fits and has not claimed yet…",
  "claim.credential.checking": "Checking credential #{family}…",
  "claim.credential.free": "Credential #{family} meets the rules and has not claimed yet.",
  "claim.credential.onlyOne":
    "Credential #{family} is the only one that fits and has not claimed yet: it stays selected, and it can still claim.",
  "claim.credential.spent": "Credential #{family} has already claimed. Pick another one.",
  "claim.credential.outside":
    "Credential #{family} does not fit: {reason}. The circuit does not let it generate the proof.",
  "claim.credential.outsideLink": "See that attempt",
  "reason.municipio": "the municipality is not on the list",
  "reason.renda": "the income is above the limit",
  "claim.credential.none":
    "All {fit} demo credentials that fit have already claimed, and each claims only once: there are no demo claims left in campaign {campaign}.",
  "claim.credential.note":
    "To tell whether a credential has claimed, the site asks the contract about its nullifier. A real family would not make this query, because whoever runs the RPC would see the nullifier before the claim.",
  "claim.start": "Generate the proof and claim",
  "claim.again": "Claim with another credential",
  "claim.running": "Claiming…",
  "claim.steps": "Claim steps",
  "step.wallet": "Create a fresh wallet",
  "step.tree": "Build the path to the root",
  "step.circuit": "Download the circuit",
  "step.prove": "Generate the proof",
  "step.relayer": "Create the throwaway relayer",
  "step.submit": "Send the claim",
  "step.balance": "Check the balance",
  "step.status.waiting": "waiting",
  "step.status.running": "running",
  "step.status.done": "done",
  "step.status.error": "failed",
  "step.detail.tree": "leaf {position} of {enrolled}, root and rules checked",
  "step.detail.circuit": "{mb} MB, sha256 matches the build",
  "step.detail.prove": "{seconds} s in your browser",
  "step.detail.relayer": "new account, funded by friendbot",
  "step.detail.submit": "accepted by the contract",
  "step.detail.balance": "{amount} in the fresh wallet",

  "browser.title": "Only in your browser",
  "browser.flower.mine": "The highlighted flower belongs to credential #{family}. In a real campaign only the family would know which one it is; here the credential is public.",
  "browser.flower.back": "The proof is out, and your flower went back among the others. The proof does not say which one it is.",
  "browser.flower.none": "Pick a credential to see its flower.",
  "browser.secrets": "The two secrets of the credential",
  "browser.data": "What the agency registered",
  "browser.municipio": "municipality",
  "browser.renda": "income per person",
  "browser.check.title": "The check, done here",
  "browser.check.municipio.ok": "Your municipality is on the campaign's list.",
  "browser.check.municipio.bad": "Your municipality is not on the campaign's list.",
  "browser.check.renda.ok": "Your income is below the limit of {max}.",
  "browser.check.renda.equal": "Your income equals the limit of {max}, which still counts.",
  "browser.check.renda.bad": "Your income is above the limit of {max}.",
  "browser.check.waiting": "Reading the campaign rules from the contract…",
  "browser.check.note":
    "The rules come from the contract; the municipality and income never leave this tab. The proof carries only the result.",
  "browser.wallet": "Fresh wallet",
  "browser.wallet.note": "Its secret key stays in this tab only.",
  "browser.wallet.waiting": "created in the first step",
  "browser.climb.title": "The path from your leaf to the root",
  "browser.climb.text":
    "Your browser climbs the 16 levels of the registry tree, from your leaf to the root the campaign stored when it opened. The proof states this path without showing it.",
  "browser.climb.leaf": "leaf",
  "browser.climb.root": "root",
  "browser.climb.level": "level {n}",
  "browser.climb.waiting": "waiting",
  "browser.climb.ok": "Same as the root stored in the contract.",

  "network.title": "What the network sees",
  "network.text":
    "What goes into the claim transaction shows up here. On its own, none of it says which family claimed; since the demo credentials are public, anyone with their file can link this nullifier to the credential. Before the claim, the browser also asks the RPC about the nullifiers of the public credentials (is_spent), to learn which have already claimed. In a real campaign, the family would not ask even about its own: whoever runs the RPC would see the nullifier before the claim (see the threat model).",
  "network.campaign": "Campaign",
  "network.root": "Registry root",
  "network.criteria": "Rules (criteriaHash)",
  "network.nullifier": "Nullifier",
  "network.recipient": "Recipient",
  "network.proof": "Proof",
  "network.relayer": "Sent by",
  "network.tx": "Transaction",
  "network.balance": "Fresh wallet balance",
  "network.waiting": "not yet",
  "network.relayer.note": "throwaway account, created just now",
  "network.criteria.note":
    "The network checks the campaign's rules, not your data: this hash sums up the municipalities and the income cap, and it is the same for every family.",
  "claim.done": "The fresh wallet received {amount} without signing anything.",
  "claim.viewTx": "See the transaction on stellar.expert",
  "claim.error": "The claim did not finish: {message}",
  "claim.dissolved": "The proof is out. Your flower went back among the others.",

  "attacks.title": "Try to fool the contract",
  "attacks.lead":
    "Each attempt runs for real: the circuit in your browser, or the contract on testnet, in simulation only. The network answers, but nothing is sent or charged.",
  "attacks.running": "Simulating…",
  "attacks.replay.title": "Claim twice with the same credential",
  "attacks.replay.button": "Simulate the repeated claim",
  "attacks.replay.what": "Resends a claim that already happened, with the same proof and the same nullifier.",
  "attacks.replay.source.mine": "Uses the claim you just made:",
  "attacks.replay.source.demo": "Uses a claim already made in campaign {campaign}. If you claim above, it uses yours:",
  "attacks.replay.why":
    "The contract stores every used nullifier. A credential always yields the same nullifier in this campaign, so the second claim is refused (AlreadyClaimed), even with a valid proof.",
  "attacks.swap.title": "Divert the money to another wallet",
  "attacks.swap.button": "Simulate the wallet swap",
  "attacks.swap.what": "A dishonest relayer keeps the family's proof and swaps the destination wallet for its own.",
  "attacks.swap.why":
    "The contract recomputes the recipient hash from the address in the call. The proof was made for another wallet, so it does not check out (InvalidProof).",
  "attacks.forged.title": "Tamper with the proof",
  "attacks.forged.button": "Simulate the tampered proof",
  "attacks.forged.what":
    "Replaces point C of the proof with point A. Both are still valid curve points, but the Groth16 equation does not hold.",
  "attacks.forged.why": "The verifier checks the proof with its embedded key and returns false; the aid refuses (InvalidProof) and nothing is paid.",
  "attacks.outside.title": "A family outside the rules tries to claim",
  "attacks.outside.button": "Try with a credential that does not fit",
  "attacks.outside.what":
    "One of the {out} credentials that do not fit asks for the proof with its true data. Its leaf is in the registry, but the municipality or the income breaks the rules.",
  "attacks.outside.who": "Credential #{family}: {municipio}, income of {renda} per person.",
  "attacks.outside.running": "Computing the witness…",
  "attacks.outside.facts":
    "The circuit stopped at {template} ({file}, line {line}) after {seconds} s. Without a proof there is nothing to send: no transaction.",
  "attacks.outside.why":
    "The proof only exists if the municipality is on the list and the income is within the limit. Lying does not help either: with another municipality or income, the leaf changes and is no longer in the registry.",
  "attacks.cross.title": "Use the proof in a campaign with other rules",
  "attacks.cross.button": "Simulate the proof in campaign {other}",
  "attacks.cross.what":
    "Takes a valid proof from campaign {campaign} to campaign {other} ({name}), which has other municipalities and another income limit.",
  "attacks.cross.rules": "Rules of campaign {other}: {rules}.",
  "attacks.cross.why":
    "The proof carries the scope, root and rules hash of campaign {campaign}. The contract builds the public signals from those of campaign {other}, and the Groth16 equation does not hold (InvalidProof).",
  "attacks.cross.failed":
    "This was already sent for real, without simulation, from campaign 1 to campaign 3: the transaction was recorded as FAILED.",
  "attacks.valid.needed": "First, the site generates a valid proof for another family that fits, and does not send it.",
  "attacks.valid.making": "Generating a valid proof for another family…",
  "attacks.valid.ready": "Starts from a valid proof for credential #{family}, generated in {seconds} s and not sent.",
  "attacks.valid.none":
    "There is no free credential for the control proof: all {fit} demo credentials that fit have already claimed. Without a valid, unused proof, this attack has nothing to start from.",
  "attacks.valid.onlySelected":
    "The only free credential that fits is #{family}, the one chosen for your claim. The control proof must come from another credential, and none is left.",
  "attacks.why.controlSpent":
    "The contract refused on the already spent nullifier (AlreadyClaimed), before looking at the proof: the control proof's credential was claimed in the meantime. The site dropped that control proof; the next try generates another one.",
  "attacks.why.closed": "Campaign {target} was closed by the agency (CampaignClosed): the contract refuses before looking at the proof.",
  "attacks.why.windowOver": "Campaign {target} is past its claim deadline (ClaimWindowOver): the contract refuses before looking at the proof.",
  "attacks.why.allClaimed": "Campaign {target} reached its claim cap (AllClaimed): the contract refuses before looking at the proof.",
  "attacks.why.funds":
    "Campaign {target} has no balance to pay one more claim (InsufficientFunds): the contract refuses before looking at the proof.",
  "attacks.why.other":
    "The contract refused with {name} (error {code}), not with the error this attack expects; this attack's explanation does not apply to that refusal.",
  "attacks.thief": "Thief's wallet:",
  "attacks.control.ok": "Without the attack, the same package would be accepted.",
  "attacks.control.bad": "Without the attack, the package would be refused ({name}, error {code}).",
  "stamp.7": "Refused: repeated claim (error 7)",
  "stamp.8": "Refused: invalid proof (error 8)",
  "stamp.other": "Refused: {name} (error {code})",
  "stamp.noProof.municipio": "No proof: municipality not on the list",
  "stamp.noProof.renda": "No proof: income above the limit",
  "attacks.accepted": "Accepted. This should not happen.",
  "attacks.unchanged": "Nothing changed on the network. Nullifier spent: {before} before, {after} after. Balance of the would-be recipient: {balance}.",
  "attacks.error": "The simulation did not finish: {message}",
  "attacks.yes": "yes",
  "attacks.no": "no",
  "attacks.failed":
    "We also sent invalid proofs for real, without simulation. The network accepted the transactions, the contract refused them during execution, and they were recorded as FAILED, with the nullifier still free:",
  "attacks.failed.demo": "forged proof in npm run demo",
  "attacks.failed.crossCampaign": "campaign 1 proof sent to campaign 3",
  "attacks.failed.forged": "forged proof in campaign 1",
  "attacks.failed.more": "Every demo transaction",

  "audit.title": "Check it yourself",
  "audit.lead":
    "The numbers come straight from the contract. Your browser downloads the published registry, recomputes its root and compares it with the one the contract keeps. Then, for each campaign, it recomputes the root of the leaves that existed when it opened and the hash of its rules, and compares them with the ones it stored.",
  "audit.refresh": "Read the contract again",
  "audit.loading": "Reading the contract on testnet…",
  "audit.error": "Could not read the network: {message}",
  "audit.none": "No campaign found.",
  "audit.registry.title": "Single registry",
  "audit.registry.count": "{count} leaves published; the contract records {enrolled}.",
  "audit.registry.pending": "Recomputing the registry root…",
  "audit.registry.ok": "The root recomputed in your browser equals the one in registry_stats() ({ms} ms).",
  "audit.registry.bad": "The root recomputed in your browser differs from the one in registry_stats().",
  "audit.caption": "Campaigns in the aid contract",
  "audit.col.campaign": "Campaign",
  "audit.col.rules": "Rules",
  "audit.rules": "{municipios}; income up to {max}",
  "audit.col.enrolled": "Registry at opening",
  "audit.col.claimed": "Claims and cap",
  "audit.claimed": "{claimed} of {max}",
  "audit.each": "{amount} per family",
  "audit.col.paid": "Paid",
  "audit.col.balance": "Balance",
  "audit.col.deadline": "Deadline",
  "audit.col.root": "Root and rules in your browser",
  "audit.demo": "the site's",
  "audit.root.pending": "checking…",
  "audit.root.ok": "same as the contract's",
  "audit.root.okDetail": "{count} leaves, {ms} ms",
  "audit.root.bad": "different from the contract's",
  "audit.root.error": "not checked: {message}",
  "audit.problems": "Problems in campaign {id}:",
  "audit.roots": "Full roots and hashes",
  "audit.roots.onChain": "in the contract",
  "audit.roots.computed": "in your browser",
  "audit.roots.criteria": "rules hash",
  "audit.contracts": "Contracts",
  "audit.contract.aid": "aid: registry, campaigns and payments",
  "audit.contract.verifier": "verifier: checks the Groth16 proof, no admin and no upgrade",
  "audit.contract.token": "BRLt: the test real",
  "audit.txs": "Registry and campaign transactions",
  "audit.txs.registry": "Registry",
  "audit.txs.batch": "+{added} leaves (total {size})",
  "audit.files": "Circuit files your browser uses",
  "audit.files.text":
    "claim.wasm and claim.zkey are the ones in .artifacts/zk/claim/, versioned in the repository; hash2.wasm is not versioned: the site build compiles it from circuits/hash2 (npm run circuit:hash2, with the circom 2.1.9 that Caatinga pins). After download, the browser compares each file's sha256 with the one the build recorded in this same site. That catches a corrupted download or a deploy with files from another version, but not a compromised server, which would swap the files and the hashes together. The anchor is the reproducible build: the three sha256 values are also in the README, to check outside the site. The proving key comes from the development ceremony described in the threat model.",
  "audit.files.checked": "matches the build",
  "state.open": "open",
  "state.expired": "ended by deadline",
  "state.closed": "closed by the agency",
  "state.closedExpired": "closed by the agency, deadline passed",
  "tx.open": "opening",
  "tx.mint": "mint",
  "tx.fund": "donation",

  "error.7": "This credential has already claimed in this campaign.",
  "error.8": "The contract refused the proof.",
  "error.15": "The claim deadline of the campaign has passed.",
  "error.16": "Every family in the campaign has already claimed.",
  "error.17": "The campaign has no balance left.",
  "error.2": "The campaign is closed.",

  "footer.made": "Built with Caatinga for the Zero-Knowledge & Privacy track of the Latam Caatinga Bounties.",
  "footer.pr": "Along the way, a fix of ours was merged into Caatinga itself:",
  "footer.prLink": "PR #383 (ctg smoke)",
  "footer.repo": "Code on GitHub",
  "footer.video": "Demo video",
  "footer.threat": "Threat model",
  "footer.txs": "Demo transactions",
  "footer.licenses": "Third-party licenses (GPL-3.0 and others)",
  "link.newTab": "(opens in a new tab)",
  "footer.note": "Everything runs on the Stellar testnet. BRLt is a test token with no value.",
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

const SMALL: Record<Lang, string[]> = {
  pt: ["Nenhuma", "Uma", "Duas", "Três", "Quatro", "Cinco", "Seis", "Sete", "Oito", "Nove", "Dez"],
  en: ["None", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"],
};

/** Contagem de famílias no começo de uma frase: por extenso até dez, em algarismos depois. */
export function countWord(n: number, l: Lang = current): string {
  return SMALL[l][n] ?? n.toLocaleString(l === "pt" ? "pt-BR" : "en-US");
}

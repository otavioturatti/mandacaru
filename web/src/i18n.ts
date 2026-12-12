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
  "claim.credential.randomSpent": "Sortear uma que se encaixa e já sacou",
  "claim.credential.loading": "Carregando as credenciais de demonstração…",
  "claim.credential.picking": "Procurando uma credencial que se encaixa e ainda não sacou…",
  "claim.credential.pickingSpent": "Procurando uma credencial que se encaixa e já sacou…",
  "claim.credential.checking": "Conferindo a credencial nº {family}…",
  "claim.credential.free": "A credencial nº {family} se encaixa nas regras e ainda não sacou.",
  "claim.credential.onlyOne":
    "A credencial nº {family} é a única que se encaixa e ainda não sacou: ela continua escolhida, e o saque dela segue possível.",
  "claim.credential.spent": "A credencial nº {family} já sacou. Escolha outra, ou demonstre com ela no modo de reserva, sem gastar nada.",
  "claim.credential.reserveSpent":
    "A credencial nº {family} já sacou. No modo de reserva, ela mostra a prova aceita pelo verifier e a recusa do aid, sem gastar nada.",
  "claim.credential.reserveFree": "A credencial nº {family} ainda não sacou. No modo de reserva nada é enviado, e ela continua livre.",
  "claim.credential.autoReserve": "O modo de reserva ligou sozinho e escolheu a credencial nº {family}, que já sacou.",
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
  "claim.reserve.start": "Gerar a prova e simular",
  "claim.reserve.again": "Simular com outra credencial",
  "claim.reserve.running": "Simulando…",
  "claim.reserve.error": "A simulação não terminou: {message}",
  "claim.steps.reserve": "Etapas da simulação",
  "step.wallet": "Criar uma carteira nova",
  "step.tree": "Montar o caminho até a raiz",
  "step.circuit": "Baixar o circuito",
  "step.prove": "Gerar a prova",
  "step.relayer": "Criar o relayer descartável",
  "step.submit": "Enviar o saque",
  "step.balance": "Conferir o saldo",
  "step.verify": "Simular a verificação no verifier",
  "step.aidSim": "Simular o saque no aid",
  "step.status.waiting": "aguardando",
  "step.status.running": "em andamento",
  "step.status.done": "feito",
  "step.status.error": "falhou",
  "step.detail.tree": "folha {position} de {enrolled}, raiz e regras conferidas",
  "step.detail.tree.second": "a raiz e o hash das regras batem também na RPC {name}, de outro provedor",
  "step.detail.tree.secondDown": "a segunda RPC ({name}) não respondeu: raiz e regras conferidas só na RPC principal",
  "step.detail.circuit": "{mb} MB, sha256 igual ao gravado no build",
  "step.detail.prove": "{seconds} s no seu navegador",
  "step.detail.relayer":
    "conta nova, paga pelo friendbot. No site, quem faz o papel do relayer é o seu próprio navegador: o friendbot e a RPC veem o seu IP",
  "step.detail.submit": "aceito pelo contrato",
  "step.detail.balance": "{amount} na carteira nova",
  "step.detail.verify.true": "true: a prova confere",
  "step.detail.verify.false": "false: a prova não confere",
  "step.detail.aidSim.refused": "recusado: {name} (erro {code})",
  "step.detail.aidSim.accepted": "aceitaria; nada foi enviado",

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
  "browser.wallet.reserveNote": "No modo de reserva, ela só serve de destinatário na prova: nada é enviado a ela.",
  "browser.wallet.show": "Mostrar a chave desta carteira de teste",
  "browser.wallet.hide": "Esconder a chave",
  "browser.wallet.warning":
    "Só vale na testnet. Quem tiver esta chave controla a carteira e o que estiver nela; não a use para nada de verdade.",
  "browser.wallet.secret": "Chave secreta",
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
  "network.reserve":
    "No modo de reserva, nada disto é enviado: a chamada é só simulada no RPC, que vê a prova e o nullifier como numa tentativa de saque.",
  "network.verifier": "Verifier (simulação)",
  "network.aid": "Aid (simulação)",
  "network.aid.accepted": "aceitaria o saque",
  "network.aid.refused": "recusa: {name} (erro {code})",
  "network.waiting": "ainda não",
  "network.relayer.note": "conta descartável, criada agora",
  "network.criteria.note":
    "A rede confere as regras da campanha, não os seus dados: este hash resume os municípios e a renda máxima, e é o mesmo para todas as famílias.",
  "claim.done": "A carteira nova recebeu {amount} sem assinar nada.",
  "claim.viewTx": "Ver a transação no stellar.expert",
  "claim.error": "O saque não terminou: {message}",
  "claim.dissolved": "A prova saiu. Sua flor voltou para o meio das outras.",

  "reserve.toggle": "Demonstrar sem gastar credencial",
  "reserve.toggle.hint": "Só simulação: nada é enviado à rede, nada é cobrado, e nenhuma credencial é gasta.",
  "reserve.title": "Modo de reserva",
  "reserve.reason.chosen": "Ligado por você.",
  "reserve.reason.url": "Ligado pelo endereço da página (?reserva=1).",
  "reserve.reason.exhausted": "Por isso o modo de reserva ligou sozinho.",
  "reserve.what":
    "O site usa uma credencial que já sacou, gera a prova de verdade no seu navegador e pede ao verifier, em simulação, que a confira com os 5 sinais públicos que o aid montaria. Depois simula o saque no aid.",
  "reserve.proves":
    "O que isto prova: o verifier implantado aceita a prova gerada aqui (true) para a raiz e as regras gravadas na campanha {campaign}, e o aid recusa a credencial que já sacou (AlreadyClaimed, erro 7), antes de olhar a prova.",
  "reserve.notProves":
    "O que não prova: que um saque novo seria pago. Isso só uma credencial livre mostraria, e aqui nenhum dinheiro se move.",
  "reserve.announce.on": "Modo de reserva ligado: o saque e três fraudes passam a ser só simulados, e nada é enviado.",
  "reserve.announce.off": "Modo de reserva desligado: o saque volta a ser enviado de verdade, na testnet.",
  "reserve.done.refused7":
    "A prova gerada no seu navegador é válida: o verifier devolveu true. O aid recusa esta credencial porque ela já sacou (AlreadyClaimed, erro 7). É a trava de saque repetido: o contrato guarda cada nullifier usado e confere isso antes de olhar a prova.",
  "reserve.done.accepted":
    "A prova é válida (o verifier devolveu true), e o aid aceitaria este saque. Como foi só simulação, nada foi pago, e a credencial continua livre.",
  "reserve.done.other": "A prova é válida (o verifier devolveu true), mas o aid recusaria por outro motivo: {reason}",
  "reserve.done.invalid": "O verifier devolveu false para a prova gerada aqui. Isso não deveria acontecer.",
  "reserve.done.nothing": "Nada foi enviado nem cobrado: o saldo da campanha e os nullifiers gastos continuam como estavam.",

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
  "attacks.valid.neededReserve": "Antes, o site gera uma prova válida de uma família que já sacou, e não a envia.",
  "attacks.valid.making": "Gerando uma prova válida de outra família…",
  "attacks.valid.ready": "Parte de uma prova válida da credencial nº {family}, gerada em {seconds} s e não enviada.",
  "attacks.valid.readySpent": "Parte de uma prova válida da credencial nº {family}, que já sacou, gerada em {seconds} s e não enviada.",
  "attacks.valid.none":
    "Não há credencial livre para a prova de controle: as {fit} credenciais de demonstração que se encaixam já sacaram.",
  "attacks.valid.onlySelected":
    "A única credencial livre que se encaixa é a nº {family}, a escolhida para o seu saque, e a prova de controle precisa ser de outra. Por isso esta fraude partiu da prova de uma credencial que já sacou e foi direto ao verifier, em simulação.",
  "attacks.reserve.note":
    "A troca de carteira, a prova adulterada e a prova de outra campanha vão direto ao verifier, em simulação. O site monta os 5 sinais públicos como o aid montaria e troca só o que a fraude troca. Isso prova que a conta do Groth16 recusa a fraude, mesmo com a prova de uma credencial que já sacou. Não passa pelo aid: as travas que ele confere antes da prova (campanha fechada, prazo, teto, saldo e nullifier gasto) ficam de fora. No aid, um false do verifier vira InvalidProof (erro 8).",
  "attacks.verifier.control.ok": "Sem a fraude, o verifier aceita a mesma prova com os sinais que o aid montaria (true).",
  "attacks.verifier.control.bad":
    "Sem a fraude, o verifier devolveu false: a prova de partida não confere, e esta tentativa não prova nada.",
  "attacks.verifier.changed": "Sinais públicos que a fraude trocou: {names}.",
  "attacks.verifier.sameSignals": "Os 5 sinais públicos são os mesmos do controle; o que muda é a prova.",
  "attacks.verifier.unchanged": "Nada foi enviado: o verifier não guarda estado, e a simulação só faz a conta.",
  "attacks.verifier.accepted": "O verifier devolveu true. Isso não deveria acontecer.",
  "attacks.swap.whyVerifier":
    "O aid calcularia o recipientHash a partir da carteira do ladrão. A prova foi feita para outra carteira, então, com esse sinal, a conta do Groth16 não fecha.",
  "attacks.forged.whyVerifier":
    "Com os mesmos sinais que ele aceitou no controle, o verifier recusa a prova com C no lugar de A: a conta do Groth16 não fecha.",
  "attacks.cross.whyVerifier":
    "Na campanha {other}, o aid montaria o escopo dela e usaria a raiz e o hash das regras que ela gravou. A prova traz os da campanha {campaign}, e a conta do Groth16 não fecha.",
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
  "stamp.false": "Recusado pelo verifier: false",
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
    "O claim.wasm e o claim.zkey são os de .artifacts/zk/claim/, versionados no repositório; o hash2.wasm não é versionado: o build do site o compila de circuits/hash2 (npm run circuit:hash2, com o circom 2.1.9 que o Caatinga fixa). Depois do download, o navegador compara o sha256 de cada um com o que o build gravou neste mesmo site. Isso pega um download corrompido ou um deploy com arquivos de outra versão, mas não um servidor comprometido, que trocaria os arquivos e os hashes juntos. A âncora é o build reproduzível: os três sha256 também estão no README, para conferir fora do site. A chave de prova vem da cerimônia MPC descrita no modelo de ameaças.",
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
  "error.friendbot":
    "O friendbot da testnet, que cria e paga a conta descartável do relayer, não respondeu ({detail}). É uma falha do serviço de teste da Stellar, não da prova. Tente de novo em alguns minutos ou marque “Demonstrar sem gastar credencial” (modo de reserva): a prova é gerada no seu navegador e conferida pelo verifier e pelo aid implantados, em simulação, sem friendbot e sem enviar transação.",
  "error.relayerMissing":
    "A conta do relayer, paga pelo friendbot, não apareceu na rede a tempo. A testnet pode estar lenta: tente de novo em alguns minutos ou marque “Demonstrar sem gastar credencial” (modo de reserva), que não depende do friendbot.",
  "error.rpc":
    "A RPC pública da testnet não respondeu ({detail}). É uma falha da rede de teste, não da prova: tente de novo em instantes. Se só o envio falhar, “Demonstrar sem gastar credencial” (modo de reserva) não cria conta nem envia transação.",
  "error.noMethod": "O contrato não tem o método {method}.",
  "error.simulation": "A simulação de {method} falhou: {detail}",
  "error.noCode": "O contrato recusou {method} sem código de erro.",
  "error.txStatus": "A transação {hash} de {method} terminou com status {status}.",
  "error.leavesShort": "A campanha registra {enrolled} famílias na abertura, mas só {published} estão publicadas.",
  "error.lateCredential": "Esta credencial foi cadastrada depois da abertura da campanha {campaign}: não está na raiz dela.",
  "error.notEnrolled": "Esta credencial não está no cadastro publicado.",
  "error.rootMismatch": "A raiz gravada na campanha não é a das folhas publicadas até a abertura. Nada foi provado.",
  "error.criteriaMismatch":
    "O hash dos critérios gravado na campanha não é o dos municípios e da renda máxima publicados. Nada foi provado.",
  "error.campaignMissing": "A campanha {campaign} não existe neste contrato.",
  "error.credentialFits": "Esta credencial se encaixa nas regras da campanha.",
  "error.ineligibleProved": "O circuito gerou uma prova para uma família de fora da regra. Isso seria um erro grave: avise o projeto.",
  "error.credentialsOther": "O arquivo de credenciais não é o da campanha de demonstração deste contrato.",
  "error.credentialsEmpty": "O arquivo de credenciais está vazio.",
  "error.credentialIncomplete": "Credencial incompleta na posição {position} do arquivo.",
  "error.signalCount": "A prova tem {count} sinais públicos; a v3 tem {expected}.",
  "error.signalMismatch": "O sinal público {name} da prova não é o esperado.",
  "error.download": "Não foi possível baixar {file} (HTTP {status}).",
  "error.sha256": "O arquivo {file} baixado não tem o sha256 gravado no build do site.",
  "error.secondRpcMismatch":
    "A RPC {name}, de outro provedor, devolveu outra raiz ou outro hash das regras para a campanha {campaign}. Nada foi provado: uma das duas RPCs está errada ou adulterada.",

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
  "claim.credential.randomSpent": "Pick one that fits and has already claimed",
  "claim.credential.loading": "Loading the demo credentials…",
  "claim.credential.picking": "Looking for a credential that fits and has not claimed yet…",
  "claim.credential.pickingSpent": "Looking for a credential that fits and has already claimed…",
  "claim.credential.checking": "Checking credential #{family}…",
  "claim.credential.free": "Credential #{family} meets the rules and has not claimed yet.",
  "claim.credential.onlyOne":
    "Credential #{family} is the only one that fits and has not claimed yet: it stays selected, and it can still claim.",
  "claim.credential.spent": "Credential #{family} has already claimed. Pick another one, or demonstrate with it in reserve mode, without spending anything.",
  "claim.credential.reserveSpent":
    "Credential #{family} has already claimed. In reserve mode, it shows the proof accepted by the verifier and the aid's refusal, without spending anything.",
  "claim.credential.reserveFree": "Credential #{family} has not claimed yet. In reserve mode nothing is sent, and it stays free.",
  "claim.credential.autoReserve": "Reserve mode turned on by itself and picked credential #{family}, which has already claimed.",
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
  "claim.reserve.start": "Generate the proof and simulate",
  "claim.reserve.again": "Simulate with another credential",
  "claim.reserve.running": "Simulating…",
  "claim.reserve.error": "The simulation did not finish: {message}",
  "claim.steps.reserve": "Simulation steps",
  "step.wallet": "Create a fresh wallet",
  "step.tree": "Build the path to the root",
  "step.circuit": "Download the circuit",
  "step.prove": "Generate the proof",
  "step.relayer": "Create the throwaway relayer",
  "step.submit": "Send the claim",
  "step.balance": "Check the balance",
  "step.verify": "Simulate the verifier check",
  "step.aidSim": "Simulate the claim in the aid",
  "step.status.waiting": "waiting",
  "step.status.running": "running",
  "step.status.done": "done",
  "step.status.error": "failed",
  "step.detail.tree": "leaf {position} of {enrolled}, root and rules checked",
  "step.detail.tree.second": "the root and the rules hash also match on the {name} RPC, another provider",
  "step.detail.tree.secondDown": "the second RPC ({name}) did not respond: root and rules checked on the main RPC only",
  "step.detail.circuit": "{mb} MB, sha256 matches the build",
  "step.detail.prove": "{seconds} s in your browser",
  "step.detail.relayer":
    "new account, funded by friendbot. On this site the relayer is your own browser: the friendbot and the RPC see your IP",
  "step.detail.submit": "accepted by the contract",
  "step.detail.balance": "{amount} in the fresh wallet",
  "step.detail.verify.true": "true: the proof checks out",
  "step.detail.verify.false": "false: the proof does not check out",
  "step.detail.aidSim.refused": "refused: {name} (error {code})",
  "step.detail.aidSim.accepted": "would accept; nothing was sent",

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
  "browser.wallet.reserveNote": "In reserve mode, it is only the recipient in the proof: nothing is sent to it.",
  "browser.wallet.show": "Show this test wallet's key",
  "browser.wallet.hide": "Hide the key",
  "browser.wallet.warning":
    "Testnet only. Whoever has this key controls the wallet and whatever is in it; do not use it for anything real.",
  "browser.wallet.secret": "Secret key",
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
  "network.reserve":
    "In reserve mode, none of this is sent: the call is only simulated on the RPC, which sees the proof and the nullifier as in a claim attempt.",
  "network.verifier": "Verifier (simulation)",
  "network.aid": "Aid (simulation)",
  "network.aid.accepted": "would accept the claim",
  "network.aid.refused": "refuses: {name} (error {code})",
  "network.waiting": "not yet",
  "network.relayer.note": "throwaway account, created just now",
  "network.criteria.note":
    "The network checks the campaign's rules, not your data: this hash sums up the municipalities and the income cap, and it is the same for every family.",
  "claim.done": "The fresh wallet received {amount} without signing anything.",
  "claim.viewTx": "See the transaction on stellar.expert",
  "claim.error": "The claim did not finish: {message}",
  "claim.dissolved": "The proof is out. Your flower went back among the others.",

  "reserve.toggle": "Demonstrate without spending a credential",
  "reserve.toggle.hint": "Simulation only: nothing is sent to the network, nothing is charged, and no credential is spent.",
  "reserve.title": "Reserve mode",
  "reserve.reason.chosen": "Turned on by you.",
  "reserve.reason.url": "Turned on by the page address (?reserva=1).",
  "reserve.reason.exhausted": "So reserve mode turned on by itself.",
  "reserve.what":
    "The site uses a credential that has already claimed, generates the real proof in your browser and asks the verifier, in simulation, to check it against the 5 public signals the aid would build. Then it simulates the claim in the aid.",
  "reserve.proves":
    "What this proves: the deployed verifier accepts the proof generated here (true) for the root and rules stored in campaign {campaign}, and the aid refuses the credential that has already claimed (AlreadyClaimed, error 7), before looking at the proof.",
  "reserve.notProves":
    "What it does not prove: that a new claim would be paid. Only a free credential would show that, and no money moves here.",
  "reserve.announce.on": "Reserve mode on: the claim and three attacks are now only simulated, and nothing is sent.",
  "reserve.announce.off": "Reserve mode off: the claim is sent for real again, on testnet.",
  "reserve.done.refused7":
    "The proof generated in your browser is valid: the verifier returned true. The aid refuses this credential because it has already claimed (AlreadyClaimed, error 7). That is the repeated-claim lock: the contract stores every used nullifier and checks it before looking at the proof.",
  "reserve.done.accepted":
    "The proof is valid (the verifier returned true), and the aid would accept this claim. Since it was only a simulation, nothing was paid, and the credential stays free.",
  "reserve.done.other": "The proof is valid (the verifier returned true), but the aid would refuse for another reason: {reason}",
  "reserve.done.invalid": "The verifier returned false for the proof generated here. This should not happen.",
  "reserve.done.nothing": "Nothing was sent or charged: the campaign balance and the spent nullifiers are as they were.",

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
  "attacks.valid.neededReserve": "First, the site generates a valid proof for a family that has already claimed, and does not send it.",
  "attacks.valid.making": "Generating a valid proof for another family…",
  "attacks.valid.ready": "Starts from a valid proof for credential #{family}, generated in {seconds} s and not sent.",
  "attacks.valid.readySpent": "Starts from a valid proof for credential #{family}, which has already claimed, generated in {seconds} s and not sent.",
  "attacks.valid.none": "There is no free credential for the control proof: all {fit} demo credentials that fit have already claimed.",
  "attacks.valid.onlySelected":
    "The only free credential that fits is #{family}, the one chosen for your claim, and the control proof must come from another one. So this attack started from the proof of a credential that has already claimed and went straight to the verifier, in simulation.",
  "attacks.reserve.note":
    "The wallet swap, the tampered proof and the other campaign's proof go straight to the verifier, in simulation. The site builds the 5 public signals as the aid would and changes only what the attack changes. This proves the Groth16 equation rejects the attack, even with the proof of a credential that has already claimed. It does not go through the aid: the checks it makes before the proof (closed campaign, deadline, cap, balance and spent nullifier) are left out. In the aid, a false from the verifier becomes InvalidProof (error 8).",
  "attacks.verifier.control.ok": "Without the attack, the verifier accepts the same proof with the signals the aid would build (true).",
  "attacks.verifier.control.bad":
    "Without the attack, the verifier returned false: the starting proof does not check out, and this attempt proves nothing.",
  "attacks.verifier.changed": "Public signals the attack changed: {names}.",
  "attacks.verifier.sameSignals": "The 5 public signals are the same as in the control; what changes is the proof.",
  "attacks.verifier.unchanged": "Nothing was sent: the verifier keeps no state, and the simulation only does the math.",
  "attacks.verifier.accepted": "The verifier returned true. This should not happen.",
  "attacks.swap.whyVerifier":
    "The aid would compute the recipientHash from the thief's wallet. The proof was made for another wallet, so with that signal the Groth16 equation does not hold.",
  "attacks.forged.whyVerifier":
    "With the same signals it accepted in the control, the verifier refuses the proof with C in place of A: the Groth16 equation does not hold.",
  "attacks.cross.whyVerifier":
    "In campaign {other}, the aid would build its scope and use the root and rules hash it stored. The proof carries those of campaign {campaign}, and the Groth16 equation does not hold.",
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
  "stamp.false": "Refused by the verifier: false",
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
    "claim.wasm and claim.zkey are the ones in .artifacts/zk/claim/, versioned in the repository; hash2.wasm is not versioned: the site build compiles it from circuits/hash2 (npm run circuit:hash2, with the circom 2.1.9 that Caatinga pins). After download, the browser compares each file's sha256 with the one the build recorded in this same site. That catches a corrupted download or a deploy with files from another version, but not a compromised server, which would swap the files and the hashes together. The anchor is the reproducible build: the three sha256 values are also in the README, to check outside the site. The proving key comes from the MPC ceremony described in the threat model.",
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
  "error.friendbot":
    "The testnet friendbot, which creates and funds the relayer's throwaway account, did not respond ({detail}). This is a failure of Stellar's test service, not of the proof. Try again in a few minutes, or tick “Demonstrate without spending a credential” (reserve mode): the proof is generated in your browser and checked by the deployed verifier and aid, in simulation, with no friendbot and no transaction sent.",
  "error.relayerMissing":
    "The relayer account funded by the friendbot did not show up on the network in time. The testnet may be slow: try again in a few minutes, or tick “Demonstrate without spending a credential” (reserve mode), which does not depend on the friendbot.",
  "error.rpc":
    "The public testnet RPC did not respond ({detail}). This is a failure of the test network, not of the proof: try again in a moment. If only the submission fails, “Demonstrate without spending a credential” (reserve mode) creates no account and sends no transaction.",
  "error.noMethod": "The contract has no method {method}.",
  "error.simulation": "The simulation of {method} failed: {detail}",
  "error.noCode": "The contract refused {method} without an error code.",
  "error.txStatus": "Transaction {hash} for {method} ended with status {status}.",
  "error.leavesShort": "The campaign records {enrolled} families at opening, but only {published} are published.",
  "error.lateCredential": "This credential was registered after campaign {campaign} opened: it is not in that campaign's root.",
  "error.notEnrolled": "This credential is not in the published registry.",
  "error.rootMismatch": "The root stored in the campaign is not the root of the leaves published up to its opening. Nothing was proved.",
  "error.criteriaMismatch":
    "The criteria hash stored in the campaign does not match the published municipalities and maximum income. Nothing was proved.",
  "error.campaignMissing": "Campaign {campaign} does not exist in this contract.",
  "error.credentialFits": "This credential fits the campaign rules.",
  "error.ineligibleProved": "The circuit produced a proof for a family outside the rule. That would be a serious bug: please tell the project.",
  "error.credentialsOther": "The credentials file is not the one for this contract's demo campaign.",
  "error.credentialsEmpty": "The credentials file is empty.",
  "error.credentialIncomplete": "Incomplete credential at position {position} of the file.",
  "error.signalCount": "The proof has {count} public signals; v3 has {expected}.",
  "error.signalMismatch": "The proof's public signal {name} is not the expected one.",
  "error.download": "Could not download {file} (HTTP {status}).",
  "error.sha256": "The downloaded file {file} does not have the sha256 recorded in the site build.",
  "error.secondRpcMismatch":
    "The {name} RPC, another provider, returned a different root or rules hash for campaign {campaign}. Nothing was proved: one of the two RPCs is wrong or tampered with.",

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

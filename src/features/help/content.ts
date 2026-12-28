/**
 * Conteúdo da Ajuda. Estrutura e texto ficam separados de propósito: a ordem,
 * os temas e os ids (`HELP_STRUCTURE`) não mudam com o idioma, e só os
 * dicionários `HELP_TEXT_PT` e `HELP_TOPIC_LABELS_PT` precisam ser traduzidos
 * quando a spec de i18n sair do rascunho. O id é também o que vai no link
 * (`#ajuda=<id>`): renomear um id quebra os links já compartilhados.
 *
 * O texto descreve o que o app faz hoje. Recurso que ainda não existe não entra
 * aqui, nem como "em breve".
 */

export const HELP_TOPICS = [
  "start",
  "recurrence",
  "states",
  "budgets",
  "cards",
  "dashboard",
  "reserves",
  "accounts",
  "import",
  "sync",
  "privacy",
] as const;
export type HelpTopic = (typeof HELP_TOPICS)[number];

export const HELP_TOPIC_LABELS_PT: Record<HelpTopic, string> = {
  start: "Primeiros passos",
  recurrence: "Lançamentos que se repetem",
  states: "Estados de um lançamento",
  budgets: "Limites por categoria",
  cards: "Cartões e faturas",
  dashboard: "Resumo",
  reserves: "Reservas",
  accounts: "Conta comercial",
  import: "Importar fatura ou extrato",
  sync: "Sincronizar com o hub",
  privacy: "Privacidade",
};

export interface HelpEntryShape {
  id: string;
  topic: HelpTopic;
}

export const HELP_STRUCTURE: readonly HelpEntryShape[] = [
  { id: "start-first-entry", topic: "start" },
  { id: "start-tabs", topic: "start" },
  { id: "start-moved", topic: "start" },
  { id: "start-search-all", topic: "start" },
  { id: "start-available", topic: "start" },
  { id: "start-categories", topic: "start" },
  { id: "start-category-suggestion", topic: "start" },
  { id: "start-apply-similar", topic: "start" },
  { id: "start-app-icon", topic: "start" },
  { id: "recurrence-create", topic: "recurrence" },
  { id: "recurrence-installments", topic: "recurrence" },
  { id: "recurrence-variable", topic: "recurrence" },
  { id: "recurrence-adjust", topic: "recurrence" },
  { id: "states-estimated", topic: "states" },
  { id: "states-transfer", topic: "states" },
  { id: "states-hidden", topic: "states" },
  { id: "states-uncategorized", topic: "states" },
  { id: "budgets-set", topic: "budgets" },
  { id: "budgets-levels", topic: "budgets" },
  { id: "cards-register", topic: "cards" },
  { id: "cards-invoices", topic: "cards" },
  { id: "cards-home-bar", topic: "cards" },
  { id: "cards-migration", topic: "cards" },
  { id: "cards-pay-invoice", topic: "cards" },
  { id: "dashboard-heatmap", topic: "dashboard" },
  { id: "dashboard-pace", topic: "dashboard" },
  { id: "reserves-kinds", topic: "reserves" },
  { id: "reserves-move", topic: "reserves" },
  { id: "reserves-monthly", topic: "reserves" },
  { id: "accounts-what", topic: "accounts" },
  { id: "accounts-create", topic: "accounts" },
  { id: "accounts-switch", topic: "accounts" },
  { id: "accounts-separate", topic: "accounts" },
  { id: "accounts-assets", topic: "accounts" },
  { id: "accounts-debts", topic: "accounts" },
  { id: "accounts-capital", topic: "accounts" },
  { id: "accounts-panel", topic: "accounts" },
  { id: "accounts-not-spending", topic: "accounts" },
  { id: "accounts-update-first", topic: "accounts" },
  { id: "accounts-pro-labore", topic: "accounts" },
  { id: "import-how", topic: "import" },
  { id: "import-installments", topic: "import" },
  { id: "import-password", topic: "import" },
  { id: "import-summary", topic: "import" },
  { id: "import-offline", topic: "import" },
  { id: "sync-what", topic: "sync" },
  { id: "sync-pair", topic: "sync" },
  { id: "sync-hub-off", topic: "sync" },
  { id: "privacy-local", topic: "privacy" },
  { id: "privacy-hide", topic: "privacy" },
  { id: "privacy-export", topic: "privacy" },
  { id: "privacy-import", topic: "privacy" },
  { id: "privacy-reset", topic: "privacy" },
];

export interface HelpStep {
  title: string;
  detail?: string;
  /** Endereço ou comando para ler à mão, em fonte monoespaçada. */
  code?: string;
}

export type HelpPlatform = "android" | "iphone";

/**
 * Para onde o botão "Abrir …" do fim do artigo leva. Os valores são as telas do app (as abas,
 * os segmentos de Planejar e as sub-telas); quem monta o app traduz para a navegação de verdade. O conteúdo
 * é estático e vai no mesmo bundle do app, então não existe artigo novo com app velho: a
 * garantia de que todo alvo é tratado vem do tipo (o `switch` de `openHelpTarget`) e do teste
 * de `content.test.ts` que confere cada `link.target` contra esta lista.
 */
export type HelpTarget =
  | "inicio"
  | "extrato"
  | "bills"
  | "dashboard"
  | "reserves"
  | "config"
  | "category"
  | "paymentMethod"
  | "budget"
  | "invoices"
  | "hub";

/** Todos os alvos possíveis; `Record` obriga a lista a acompanhar o tipo. */
export const HELP_TARGETS: Record<HelpTarget, true> = {
  inicio: true,
  extrato: true,
  bills: true,
  dashboard: true,
  reserves: true,
  config: true,
  category: true,
  paymentMethod: true,
  budget: true,
  invoices: true,
  hub: true,
};

export interface HelpLink {
  /** O texto do botão, já com o nome da tela: "Abrir Categorias". */
  label: string;
  target: HelpTarget;
}

/**
 * Textos corridos (`answer`, `title` e `detail` dos passos) aceitam `**negrito**` para o nome
 * de um botão, aba ou tela da interface. Só isso: sem links, listas nem outros marcadores. Quem
 * precisa do texto puro (busca, prévia da lista, tempo de leitura) usa `plainText`.
 */
export interface HelpText {
  question: string;
  /** Um item por parágrafo. */
  answer: readonly string[];
  /** Botão "Abrir …" no fim do artigo, para a tela de que ele fala. */
  link?: HelpLink;
  /** Passo a passo numerado, só nos artigos que descrevem um procedimento. */
  steps?: readonly HelpStep[];
  /** Passos por plataforma; quando existe, o artigo mostra "Android | iPhone" no lugar de `steps`. */
  variants?: Record<HelpPlatform, readonly HelpStep[]>;
}

/**
 * Etiquetas do topo da Ajuda: um por seção, com o mesmo nome dela. O toque leva à seção.
 * (Antes eram quatro com rótulos próprios, e sete temas ficavam sem atalho.)
 */
export interface HelpChip {
  label: string;
  topic: HelpTopic;
}

export const HELP_CHIPS: readonly HelpChip[] = HELP_TOPICS.map((topic) => ({
  label: HELP_TOPIC_LABELS_PT[topic],
  topic,
}));

/** Termos sugeridos na busca vazia; cada um precisa achar ao menos um artigo (há teste). */
export const HELP_EMPTY_HINTS = ["repetição", "reserva"] as const;

/** Artigos de "Talvez ajude" na busca sem resultado: ids fixos que existem em `HELP_STRUCTURE`. */
export const HELP_SUGGESTIONS: readonly string[] = ["recurrence-create", "start-first-entry"];

export const HELP_TEXT_PT: Record<string, HelpText> = {
  "start-first-entry": {
    question: "Como lanço minha primeira despesa ou receita?",
    link: { label: "Abrir Início", target: "inicio" },
    answer: [
      "Toque no botão **+**, no meio da barra de baixo. Ele está em todas as telas. No Início ainda vazio, também dá para tocar em **Primeiro lançamento**. Escolha **Despesa** ou **Receita** e digite o valor no teclado do app. Escolha a categoria e toque em **Salvar despesa** (ou **Salvar receita**). A descrição é opcional quando há categoria: vazia, o lançamento leva o nome dela. Pagamento, data, parcelas e repetição já vêm respondidos em linhas; toque numa para mudar.",
      "Ao escolher a categoria, uma frase diz para onde vai o gasto: quanto resta do limite dela no mês ou, sem limite, quanto ela soma com esta compra. Depois de salvar, **Desfazer** aparece por alguns segundos; para corrigir mais tarde, toque no lançamento no **Extrato**.",
    ],
  },
  "start-tabs": {
    question: "Para que serve cada aba?",
    answer: [
      "**Início** mostra quanto vocês **podem gastar** (já sem as compras no cartão), quanto gastaram no mês, o que precisa de atenção, os últimos lançamentos e as próximas contas. **Extrato** tem todos os lançamentos, mês a mês, com busca e filtros. **Planejar** reúne **Contas** (cartões e o que vence), **Limites** e **Reservas**. **Resumo** mostra como foi o mês e para onde o dinheiro foi.",
      "O botão **+**, no meio da barra, lança uma despesa ou receita de qualquer tela. Seu perfil (nome, foto e cor), cadastros, tema, backup, sincronização e esta ajuda ficam em **Ajustes**: toque na sua foto ou inicial, no alto do Início. Você pode arrastar para o lado para trocar de aba.",
      "Para filtrar a lista do Extrato, use os botões abaixo da busca: **Categoria**, **Quem lançou** (com mais de um perfil), **Pagamento** e **Tipo**. A escolha vale na hora e o botão passa a mostrá-la; o × ao lado a remove. **Limpar** tira todos os filtros e mantém a busca.",
    ],
  },
  "start-moved": {
    question: "Onde ficou cada coisa que mudou de lugar?",
    answer: [
      "O que é de todo dia está na barra de baixo, o que é de todo mês está em **Planejar** e o resto está em **Ajustes**. Nada foi apagado.",
      "**Botão Lançamento:** agora é o +, no meio da barra.",
      "**Lista, busca e filtros:** na aba Extrato.",
      "**Importar PDF:** no alto do Extrato.",
      "**A confirmar e os outros avisos:** no Início, em Precisa de atenção.",
      "**Ajustar saldo:** no Início, toque no valor do Podemos gastar.",
      "**Próximas saídas e o que ainda vem:** em Planejar, Contas, nas listas Próximos 30 dias e Mais adiante.",
      "**Faturas:** em Planejar, Contas, toque no cartão.",
      "**Orçamento por categoria:** em Planejar, Limites.",
      "**Aba Reservas:** em Planejar, Reservas.",
      "**Aba Ajustes:** toque na sua foto ou inicial, no alto do Início.",
      "**Editar perfil, foto e cor:** em Ajustes, toque na linha do seu nome.",
      "**Tema claro ou escuro:** em Ajustes, no meio da tela.",
      "**Exportar, restaurar e apagar tudo:** em Ajustes, Backup e dados.",
      "**Versão do app:** no fim desta Ajuda.",
      "**Aba Negócio:** na conta comercial, abra o Resumo e toque em Ver bens e dívidas.",
    ],
  },
  "start-search-all": {
    question: "Como acho um lançamento de outro mês?",
    link: { label: "Abrir Extrato", target: "extrato" },
    answer: [
      "No **Extrato**, digite na busca ou escolha um filtro. A lista mostra só o mês escolhido no alto. Se houver mais resultados em outros meses, aparece **Buscar em todos os meses**, com o total encontrado: toque para ver todos juntos.",
      "Para voltar, toque no mesmo lugar, que passa a dizer **Só** e o nome do mês. Trocar de mês também volta a mostrar um mês só.",
    ],
  },
  "start-available": {
    question: "De onde vem o valor do Podemos gastar?",
    link: { label: "Abrir Início", target: "inicio" },
    answer: [
      "No **Início**, toque no valor. Abre **De onde vem este valor**, que mostra a soma: tudo que entrou, menos tudo que saiu (com o cartão) e menos o que está guardado nas reservas. Se você já ajustou o saldo, a diferença aparece em **Ajustes de saldo**.",
      "Entra tudo desde o primeiro lançamento, e não só o mês. Se o total não bater com o que você tem, toque em **Ajustar saldo**, ali mesmo. Na conta comercial, o valor se chama **Disponível**.",
    ],
  },
  "start-categories": {
    question: "Posso criar e editar categorias e formas de pagamento?",
    link: { label: "Abrir Categorias", target: "category" },
    answer: [
      "Sim. Em **Ajustes** (sua foto, no alto do Início), abra **Categorias** ou **Formas de pagamento**. O app já vem com alguns padrões, e você pode renomear, trocar cor e ícone ou criar os seus.",
      "Apagar uma categoria não apaga os lançamentos dela: eles passam a aparecer como **Sem categoria**.",
    ],
  },
  "start-app-icon": {
    question: "O ícone do app continua o antigo?",
    link: { label: "Abrir Ajustes", target: "config" },
    answer: [
      "A logo do app mudou, mas o ícone da tela inicial é gravado quando o app é instalado, e só o sistema do celular o troca. No Android o Chrome faz isso sozinho depois de algum tempo; no iPhone só reinstalando.",
      "Cuidado: **remover o atalho pode apagar os dados do app** neste aparelho. Antes de qualquer remoção, use **Exportar uma cópia** e guarde o arquivo. Sem a cópia, não remova.",
    ],
    variants: {
      android: [
        {
          title: "Abra o app algumas vezes",
          detail:
            "O Chrome confere o ícone de tempos em tempos, ao abrir o app, e troca sozinho. Ele pode pedir uma confirmação: aceite.",
        },
        {
          title: "Se continuar o antigo, exporte seus dados",
          detail:
            "Em **Ajustes**, abra **Backup e dados**, toque em **Exportar uma cópia** e guarde o arquivo onde só você acessa. Sem esta cópia, não siga adiante.",
        },
        {
          title: "Remova o atalho e instale de novo pela página",
          detail:
            "Com a página do app aberta no Chrome, use o menu e **Instalar app**. Depois, em **Ajustes**, abra **Backup e dados**, toque em **Restaurar backup** e escolha o arquivo.",
        },
      ],
      iphone: [
        {
          title: "Entenda: o ícone só troca reinstalando",
          detail:
            "O iPhone grava o ícone na hora em que o app é adicionado à tela de início e nunca o atualiza sozinho.",
        },
        {
          title: "Exporte seus dados antes",
          detail:
            "No iPhone, remover o atalho apaga os dados do app. Em **Ajustes**, abra **Backup e dados**, toque em **Exportar uma cópia** e guarde o arquivo em um lugar seguro, como o app Arquivos.",
        },
        {
          title: "Remova o atalho e adicione de novo",
          detail:
            "No Safari, abra a página do app e use Compartilhar, depois **Adicionar à Tela de Início**.",
        },
        {
          title: "Restaure a cópia",
          detail:
            "Em **Ajustes**, abra **Backup e dados**, toque em **Restaurar backup** e escolha o arquivo guardado.",
        },
      ],
    },
  },
  "recurrence-create": {
    question: "Como faço um lançamento se repetir todo mês?",
    link: { label: "Abrir Início", target: "inicio" },
    answer: [
      "Ao lançar, toque na linha **Repetir** e escolha **Todo mês**: vale o dia do lançamento. Para outra escolha, toque em **Outra frequência**: semanal, quinzenal, mensal ou anual. Em mensal e anual, escolha o dia: um dia fixo do mês ou um dia útil, como o 5º. Dia útil considera segunda a sexta, sem feriados. Ali também dá para definir uma data final.",
      "O app gera as ocorrências sozinho a cada mês, inclusive as que ficaram para trás se você passou um tempo sem abrir.",
    ],
  },
  "recurrence-installments": {
    question: "Como lanço uma compra parcelada no cartão?",
    link: { label: "Abrir Início", target: "inicio" },
    answer: [
      "Lance a compra com o valor total e escolha um cartão de crédito: a linha **Parcelas** aparece logo abaixo de **Pagamento**. A data da compra é a da primeira parcela. O app cria uma repetição mensal que termina na última parcela.",
      "Quando a divisão não fecha nos centavos, a sobra fica na primeira parcela, como fazem os bancos: R$ 100,00 em 3x vira R$ 33,34 + R$ 33,33 + R$ 33,33.",
    ],
    steps: [
      {
        title: "Digite o valor total",
        detail: "Toque no **+** e use o teclado do app. É o total da compra, não a parcela.",
      },
      {
        title: "Escolha o cartão",
        detail:
          "Toque na linha **Pagamento** e marque o cartão de crédito. Só ele parcela: com as outras formas a linha **Parcelas** não aparece.",
      },
      {
        title: "Ajuste as parcelas",
        detail:
          "Toque na linha **Parcelas** e use o − e o +, de à vista até 48 vezes. O app mostra o valor de cada uma.",
      },
      {
        title: "Confira a data e lance",
        detail:
          "A linha **Quando** é a data da 1ª parcela. Depois toque no botão do fim, que diz em quantas vezes, como **Lançar 3x**.",
      },
    ],
  },
  "recurrence-variable": {
    question: "E despesas que mudam de valor, como luz e água?",
    link: { label: "Abrir Início", target: "inicio" },
    answer: [
      "Ao lançar, toque em **Repetir**, em **Outra frequência** e ligue **Valor varia todo mês**. Cada mês nasce uma ocorrência estimada, com a média das que você já confirmou (no primeiro mês, o valor que você digitou).",
      "A estimativa aparece em **Precisa de atenção**, no **Início**, e leva um til (~) na lista. Quando a cobrança chegar, toque em **Confirmar** e informe o valor real e a data. O mês passa a contar com o valor confirmado, que também entra na média das próximas estimativas.",
    ],
  },
  "recurrence-adjust": {
    question: "O aluguel subiu. Como reajusto uma repetição?",
    link: { label: "Abrir Extrato", target: "extrato" },
    answer: [
      "Abra uma ocorrência da repetição e toque em **Ajustar repetição**. Lá você muda o valor, o vencimento e a forma de pagamento, e vê uma prévia antes de salvar. Para aplicar um percentual, escolha **Reajustar** na etapa Valor e depois **Percentual**. Compra parcelada abre como **Ajustar parcelas**, sem percentual, e **Encerrar** tem etapa própria.",
      "Os lançamentos já feitos a partir do mês escolhido acompanham o reajuste, menos os que você editou à mão. A prévia mostra quantos são atualizados. Os anteriores não mudam, e excluir um reajuste não altera o que já foi gerado. Repetição de valor variável não tem reajuste, porque o valor dela é a média.",
      "Também dá para mudar o valor, a categoria, a forma de pagamento ou a descrição direto num lançamento da repetição: ao salvar, o app pergunta **Só este** ou **Este e os próximos**. Os anteriores nunca mudam.",
    ],
    steps: [
      {
        title: "Abra uma ocorrência da repetição",
        detail:
          "Toque nela no **Extrato**. Se ela está em **Precisa de atenção**, no Início, toque em **Confirmar** e depois em **Ajustar a repetição**: abre a mesma janela.",
      },
      {
        title: "Toque em **Ajustar repetição**",
        detail: "Fica no lançamento aberto. Ele abre em etapas, com prévia no fim.",
      },
      {
        title: "Escolha o alcance",
        detail:
          "**Só este mês** muda apenas a ocorrência. **Este e os próximos** leva a mudança para a repetição.",
      },
      {
        title: "Para um percentual, escolha **Reajustar**",
        detail:
          "Na etapa **Valor**, sem sair da janela. Informe a partir de qual mês vale e o percentual (toque em **Percentual**), ou o valor novo.",
      },
    ],
  },
  "states-estimated": {
    question: "O que significa um valor com til (~) ou estimado?",
    link: { label: "Abrir Início", target: "inicio" },
    answer: [
      "É a ocorrência de uma repetição de valor variável que ainda não foi confirmada. Ela entra no saldo do mês com o valor estimado, e o **Início** avisa quanto do gasto do mês é estimativa.",
      "Em **Precisa de atenção**, no Início, toque em **Confirmar** e informe o valor real para trocar a estimativa pelo número verdadeiro.",
    ],
  },
  "states-transfer": {
    question: "O que é uma transferência?",
    link: { label: "Abrir Início", target: "inicio" },
    answer: [
      "É um movimento entre contas suas, como passar dinheiro da conta para a carteira. Ao lançar, toque na linha **Entra nos totais** e escolha **Transferência**, em vez de **Sim**.",
      "A transferência continua na lista, mas não é receita nem despesa: fica fora do saldo, dos gráficos, dos limites e das faturas dos cartões. Sem isso, o mesmo dinheiro contaria duas vezes.",
    ],
  },
  "states-hidden": {
    question: "Como deixo um lançamento fora dos totais?",
    link: { label: "Abrir Extrato", target: "extrato" },
    answer: [
      "Ao lançar, toque na linha **Entra nos totais** e escolha **Não mostrar**. Num lançamento que já existe, toque nele no **Extrato**, toque duas vezes na seta ao lado de **1 de 3**, abra **Mais opções** e escolha **Não mostrar**. Ele passa a aparecer como **Oculto** e continua na lista, mas fica fora de saldo, gráficos e relatórios.",
      "Para voltar a contar, edite o lançamento e escolha **Sim**.",
    ],
  },
  "states-uncategorized": {
    question: "Como classifico vários lançamentos sem categoria de uma vez?",
    link: { label: "Abrir Início", target: "inicio" },
    answer: [
      "No **Início**, quando há lançamentos sem categoria, eles aparecem em **Precisa de atenção**. Toque em **Classificar** para abrir a lista. Marque os que quiser, escolha a categoria e confira a prévia antes de aplicar.",
    ],
  },
  "start-category-suggestion": {
    question: "O app sugere a categoria quando eu lanço algo?",
    link: { label: "Abrir Início", target: "inicio" },
    answer: [
      "Sim, enquanto você não escolheu categoria. Ao digitar a descrição, o app procura no seu histórico um lançamento do mesmo tipo (despesa ou receita) com a mesma descrição, sem contar acento, maiúsculas, pontuação e números. Se não achar, tenta pela primeira palavra, desde que tenha ao menos três letras. Quando a descrição inteira já foi usada, a categoria vem marcada. Quando só a primeira palavra coincide, ela vem em primeiro na lista, sem marcar: Mercado Livre não é o mesmo que Mercado.",
      "Para trocar, toque em outra categoria ou em **Todas**. Lançamento que já existe nunca muda sozinho: na edição, a sugestão só vale com o seu toque em **Usar**.",
    ],
  },
  "start-apply-similar": {
    question: "Troquei a categoria de um lançamento. Dá para trocar nos outros iguais?",
    link: { label: "Abrir Extrato", target: "extrato" },
    answer: [
      "Sim. Ao editar um lançamento e salvar com outra categoria, se houver outros do mesmo tipo, em categoria diferente, e com as duas primeiras palavras da descrição iguais, abre **Aplicar às semelhantes**. Acento, caixa, pontuação e números não contam: Uber Trip 123 e UBER TRIP 456 são o mesmo lugar, e Uber viagem centro e Uber viagem casa também. Só a primeira palavra igual não basta: Uber Eats não é Uber viagem. Descrição de uma palavra só casa com outra igual.",
      "Primeiro você vê a contagem e a lista, com todos marcados (dá para desmarcar um a um). Na segunda etapa, a prévia mostra a data e a categoria de destino de cada um. Só o botão **Aplicar categoria** grava, tudo de uma vez: se algo falhar, nada muda. Em **Cancelar**, nenhum outro lançamento é alterado.",
    ],
  },
  "budgets-set": {
    question: "Como defino quanto posso gastar por categoria?",
    link: { label: "Abrir Limites", target: "budget" },
    answer: [
      "Em **Planejar**, abra **Limites** (o antigo Orçamento por categoria). Em **Sem limite** estão as categorias de despesa que ainda não têm um, menos Transferência e Investimentos: toque na categoria, digite o valor mensal e toque em **Salvar limite**. A tela mostra o gasto, o limite e o que ainda resta em cada categoria, no mês que você escolher.",
      "Para mudar o valor, toque no lápis ao lado da categoria. Ali também fica **Remover limite**.",
      "Transferências e lançamentos ocultos não contam no gasto do limite.",
    ],
  },
  "budgets-levels": {
    question: "Quando o app avisa que um limite está perto ou passou?",
    link: { label: "Abrir Limites", target: "budget" },
    answer: [
      "O app diz **perto do limite** quando o gasto chega a 80% do limite, e **passou do limite** quando o ultrapassa. O aviso aparece em **Precisa de atenção**, no Início, em **Planejar**, **Limites**, e na lista de categorias do **Resumo**. É só um aviso: o app nunca impede um gasto.",
    ],
  },
  "cards-register": {
    question: "Como cadastro um cartão de crédito?",
    link: { label: "Abrir Formas de pagamento", target: "paymentMethod" },
    answer: [
      "O caminho mais rápido é o botão **Novo cartão de crédito**. Ele aparece em **Ajustes** (sua foto, no alto do Início), em **Formas de pagamento**, e também onde você escolhe a forma de pagamento de um lançamento e ao importar uma fatura em PDF. Uma janela curta pede **Banco**, **Fecha no dia** e **Vence no dia**, depois o nome (em branco, vale o banco) e a cor, e mostra uma prévia antes de **Salvar cartão**. Se você veio de um lançamento ou da importação, o cartão novo já fica selecionado.",
      "Também dá para começar pelo **+** no alto de **Formas de pagamento**: ao escolher o tipo **Crédito**, abre o mesmo cadastro rápido **Novo cartão de crédito**, já com o nome que você digitou. Só ao editar uma forma de pagamento que já existe você passa pela etapa **Cartão** do assistente. **Fechamento** e vencimento são dias do mês, de 1 a 31, e banco, fechamento e vencimento são obrigatórios para cartão de crédito.",
      "Esses dados definem a fatura: compra feita até o dia do fechamento (inclusive) entra na fatura que fecha naquele mês, e depois dele, na do mês seguinte. Em mês curto, vale o último dia. Cartão de crédito não tem ícone: ele é reconhecido só pela cor, que você escolhe no cadastro e que aparece nas listas e nas faturas.",
    ],
  },
  "cards-invoices": {
    question: "Onde vejo a fatura do cartão?",
    link: { label: "Abrir Faturas", target: "invoices" },
    answer: [
      "Em **Planejar**, abra **Contas** e toque no cartão, em **Cartões**. Abre a tela **Faturas**, com um botão para cada mês: a fatura aberta e as anteriores, com as datas de fechamento e vencimento e as compras de cada uma. No Início, a linha **Já descontados** também leva a **Contas**, quando há cartão a pagar.",
      "A fatura aberta, que ainda não fechou, é só uma estimativa: leva um til (~) e o aviso **Estimativa, pode mudar até o fechamento**, porque cada compra nova a altera e ela ainda não é o valor que o banco fecha. Faturas anteriores só aparecem se tiveram compra. A fatura é calculada dos seus lançamentos; transferências e lançamentos ocultos ficam fora.",
    ],
  },
  "cards-home-bar": {
    question: "Por que o Podemos gastar é diferente do saldo do banco?",
    link: { label: "Abrir Início", target: "inicio" },
    answer: [
      "Porque a compra no cartão sai do **Podemos gastar** no dia em que você a faz, e o banco só cobra na fatura. A linha **Já descontados** diz quanto é essa diferença: a fatura aberta e a fechada que ainda não venceu, menos o que você já marcou como pago. Pagar a fatura não muda o **Podemos gastar**. O que está nas reservas também não entra nele.",
      "Lançamento com data futura só conta no dia dele: até lá aparece como **Ainda vem** no Extrato e fica em **Planejar**, **Contas**. Se o número não bater, toque nele, no Início, depois em **Ajustar saldo**, e digite o que há na conta; com cartão a pagar, deixe ligado **Descontar o cartão a pagar**.",
    ],
  },
  "cards-migration": {
    question: "O app pediu para Migrar cartões. O que é isso?",
    link: { label: "Abrir Faturas", target: "invoices" },
    answer: [
      "Antes, o cartão de crédito era um cadastro genérico, sem banco, fechamento e vencimento. Agora cada cartão tem esses dados, e as compras entram na fatura dele. Se você tem lançamentos em um cartão sem os dados, o app abre **Migrar cartões**: para cada cartão antigo, você escolhe um cartão já cadastrado ou cria um novo, e confere uma prévia.",
      "Na primeira etapa dá para tocar em **Exportar uma cópia antes** e baixar um arquivo de segurança. O botão final nomeia a ação (por exemplo, Mover 12 lançamentos): os lançamentos e as repetições passam para o cartão escolhido, o cartão antigo deixa de existir e nada é apagado.",
      "Se não quiser agora, toque em **Depois**: o aviso volta na próxima vez que abrir o app. Também dá para abrir **Migrar cartões** pela tela **Faturas**, enquanto houver cartão por completar. Esse cartão não gera fatura até ser ajustado.",
    ],
  },
  "cards-pay-invoice": {
    question: "Como registro o pagamento da fatura sem contar a despesa duas vezes?",
    link: { label: "Abrir Faturas", target: "invoices" },
    answer: [
      "As compras no cartão já são despesas, uma a uma, na data em que você as fez. Por isso o pagamento da fatura não vira outro lançamento: em **Faturas**, toque em **Marcar como paga** (o botão diz o mês da fatura). O app só marca a fatura, e o saldo e os gráficos não mudam.",
      "A fatura paga mostra **Paga em**, com a data e o valor, e sai das próximas contas. Para desfazer o pagamento, toque em **Desfazer**, ao lado de Paga em.",
      "Se você marcar uma fatura ainda aberta e comprar de novo no cartão, a fatura diz quanto falta, e o que falta volta para **Já descontados** e para as próximas contas até o dia do vencimento. Toque em **Atualizar pagamento** para incluir as compras novas. Compra com data futura aparece como **ainda vem**.",
    ],
    steps: [
      {
        title: "Abra a fatura",
        detail:
          "Em **Planejar**, **Contas**, toque no cartão. A tela abre na fatura a pagar que vence primeiro; as outras ficam nos botões de mês. O botão de pagar aparece quando a fatura tem valor a pagar.",
      },
      {
        title: "Toque em **Marcar como paga**",
        detail:
          "É um toque só: vale a data de hoje e o total das compras até hoje. Compra com data futura fica de fora.",
      },
      {
        title: "Confira **Paga em**",
        detail:
          "A fatura mostra a data e o valor. Para desfazer o pagamento, toque em **Desfazer**.",
      },
    ],
  },
  "dashboard-heatmap": {
    question: "Como leio o calendário Saídas por dia?",
    link: { label: "Abrir o Resumo", target: "dashboard" },
    answer: [
      "No **Resumo**, toque em **Saídas por dia**, em **Ver mais**, no fim da tela, para abrir o calendário do mês, com um quadrado por dia. Quanto mais forte a cor, maior a saída daquele dia, em quatro degraus relativos ao maior dia do mês: um mês barato também mostra onde foi o pico. Dia sem saída fica sem cor. A opção só aparece se o mês tem despesa.",
      "Acima do calendário ficam **Média por dia**, **Maior dia** (com o número do dia) e **Dias sem saída**. No mês em curso, a média e os dias sem saída contam só até hoje: os dias que ainda não chegaram não entram na média nem viram dia sem saída. Em meses passados, vale o mês inteiro.",
      "Toque num dia para ver os lançamentos dele e o total, e toque num lançamento para editá-lo. Fechar a lista do dia volta ao calendário. Transferências e lançamentos ocultos não entram, como no saldo. Com os valores escondidos (o olho), o mapa mostra a distribuição sem os números.",
    ],
  },
  "dashboard-pace": {
    question: "O que mostra o bloco Ritmo de gastos?",
    link: { label: "Abrir o Resumo", target: "dashboard" },
    answer: [
      "No Resumo, o bloco **Ritmo de gastos** compara quanto já saiu neste mês com o que tinha saído no mês anterior até o mesmo dia. No mês em curso, o corte é hoje. Num mês passado, vale o mês inteiro.",
      "A etiqueta diz quantos por cento acima ou abaixo você está, e a linha tracejada cinza é o mês anterior, dia a dia. No mês em curso, a tracejada na cor do app é a previsão até o fim do mês. Se o mês anterior for antes do seu primeiro lançamento, não há comparação e a linha some.",
    ],
  },
  "reserves-kinds": {
    question: "Qual a diferença entre reserva de emergência e caixinha?",
    link: { label: "Abrir Reservas", target: "reserves" },
    answer: [
      "A reserva de emergência tem a meta calculada: 3, 6 ou 12 meses do seu custo essencial (moradia, alimentação, transporte, contas e saúde), pela média do seu histórico. Se ainda não há histórico, você digita o custo essencial.",
      "A caixinha é um objetivo seu, com nome, ícone, cor, valor-alvo e, se quiser, um mês-limite.",
    ],
  },
  "reserves-move": {
    question: "Como guardo e retiro dinheiro de uma reserva?",
    link: { label: "Abrir Reservas", target: "reserves" },
    answer: [
      "Abra a reserva e toque em **Guardar** ou **Retirar**. Os dois abrem em etapas: **Valor**, **Detalhes** e **Prévia**. Guardar sai do saldo do mês. Se passar dele, o app avisa, por exemplo, “Maior que o saldo de dezembro”, mas deixa guardar. Retirar não pode passar do que há na reserva e pede um motivo (saúde, casa, carro, trabalho ou outro).",
      "Em **Detalhes** dá para trocar a reserva (**Guardar em**, **Retirar de**) e informar a **Data**, que não pode ser futura. **Guardar** não é despesa: esses movimentos ficam à parte e não entram nos gastos do mês.",
      "Na retirada, a opção **Lançar também como despesa** cria, junto, um lançamento de despesa com a mesma data e o mesmo valor, na categoria que você escolher. Na lista, o movimento ganha a etiqueta **Virou despesa**, que abre o lançamento. Apagar a retirada não apaga o lançamento: se quiser, apague no Extrato.",
    ],
    steps: [
      { title: "Abra a reserva", detail: "Em **Planejar**, **Reservas**, toque nela." },
      { title: "Toque em Guardar ou Retirar", detail: "Digite o valor na primeira etapa." },
      {
        title: "Preencha os detalhes",
        detail:
          "Troque a reserva se precisar, escolha o motivo (na retirada) e a **Data**. Na retirada, ligue **Lançar também como despesa** se quiser.",
      },
      {
        title: "Confira a prévia e confirme",
        detail:
          "O botão final nomeia a ação, como **Guardar** ou **Retirar**; o valor aparece na prévia.",
      },
    ],
  },
  "reserves-monthly": {
    question: "Dá para guardar um valor fixo todo mês?",
    link: { label: "Abrir Reservas", target: "reserves" },
    answer: [
      "Sim. Em **Planejar**, **Reservas**, abra a reserva e toque em **Guardar**. Na etapa **Detalhes**, ligue **Guardar todo mês**: o valor e o dia deste depósito passam a valer para os próximos meses. Para mudar depois, toque no lápis da reserva. O app registra o guardado sozinho a cada mês, a partir do saldo do mês, depois de gerar as receitas recorrentes, como o salário.",
    ],
  },
  "accounts-what": {
    question: "O que é a conta comercial?",
    answer: [
      "É uma segunda conta, no mesmo aparelho, para o seu negócio. Ela tem lançamentos, categorias, formas de pagamento, limites e reservas próprios. Só o seu perfil (nome e foto) vale nas duas.",
      "A conta pessoal continua como estava, e a comercial começa vazia. Há uma conta comercial por aparelho.",
    ],
  },
  "accounts-create": {
    question: "Como crio a conta comercial?",
    link: { label: "Abrir Início", target: "inicio" },
    answer: [
      "No Início, toque na etiqueta da conta (**Casa**), ao lado da sua foto, e escolha **Criar conta comercial**. O assistente pede o nome do negócio, a cor e o ícone, e mostra uma prévia antes de criar.",
      "Ao criar, o app já traz categorias de comércio (Vendas, Fornecedores, Aluguel e outras) e formas de pagamento (Pix, Dinheiro, cartões e Boleto). Você pode renomear, trocar cor e ícone ou apagar, como em qualquer cadastro.",
    ],
  },
  "accounts-switch": {
    question: "Como troco entre a conta pessoal e a comercial?",
    link: { label: "Abrir Início", target: "inicio" },
    answer: [
      "No Início, na etiqueta ao lado da sua foto. Ela mostra a conta atual, e o toque abre **Trocar de conta**, com **Casa** (pessoal) e o nome do negócio. A conta ativa fica marcada: escolha a outra para voltar à pessoal ou ir à comercial. Em **Ajustes**, a linha com o nome da conta abre a mesma lista.",
      "Na conta comercial, a etiqueta do Início traz o nome do negócio e um fio fino na cor do negócio marca todas as telas. O app abre na conta em que você parou.",
    ],
  },
  "accounts-separate": {
    question: "Os dados das duas contas se misturam?",
    answer: [
      "Não. Lançamentos, categorias, formas de pagamento, limites, reservas e faturas de cada conta aparecem só nela, e o saldo e os totais de uma nunca somam os da outra. Apagar uma categoria de uma conta não mexe na outra.",
      "Ao exportar, o arquivo leva as duas contas, e ao restaurar cada linha volta para a conta de onde saiu.",
    ],
  },
  "accounts-assets": {
    question: "Como cadastro os bens do negócio?",
    answer: [
      "Na conta comercial, abra o **Resumo**, toque em **Ver bens e dívidas** e depois em **Novo bem**. O assistente pede o nome, o tipo (Investimento, Estoque ou Equipamento), o valor atual e a data, e mostra uma prévia antes de salvar.",
      'Cada bem é um valor total, sem itens nem quantidades: "Farinha" em Estoque com o valor parado hoje, por exemplo. Para corrigir o valor, toque no bem e salve de novo. Para excluir, segure a lixeira na edição.',
    ],
  },
  "accounts-debts": {
    question: "Como registro uma dívida do negócio?",
    answer: [
      "Na conta comercial, abra o **Resumo**, toque em **Ver bens e dívidas** e depois em **Nova dívida**. O assistente pede o nome e o credor (opcional), o valor original, o saldo atual e o vencimento (opcional), e mostra uma prévia antes de salvar.",
      "O saldo é o que ainda falta pagar: começa igual ao valor original e não pode ser maior que ele. Para uma dívida que já acabou, ligue **Já quitada**: o saldo fica em zero e ela continua no cadastro. Não há parcelas nem juros calculados: ao pagar, toque na dívida e atualize o saldo.",
    ],
  },
  "accounts-capital": {
    question: "O que são O que o negócio tem, O que deve e Sobra?",
    answer: [
      "**O que o negócio tem** é a soma dos seus bens: investimentos, estoque e equipamentos (o que a contabilidade chama de capital aplicado). Mostra quanto o negócio tem hoje, e não depende do mês escolhido.",
      "**O que deve** é a soma dos saldos que ainda faltam pagar. Na tela Negócio (no Resumo, em **Ver bens e dívidas**), **Sobra (tem − deve)** é o que o negócio tem menos o que deve, e fica negativa quando as dívidas passam do que ele tem. É patrimônio, não resultado. O painel do hub mostra o mesmo número com o nome Sobra (tem − deve).",
    ],
  },
  "accounts-panel": {
    question: "O que mostra o bloco Negócio no Resumo?",
    answer: [
      "Na conta comercial, o **Resumo** ganha o bloco **Negócio** acima dos demais. Ele traz as receitas, as despesas e o resultado do mês escolhido, e também investimentos, estoque, equipamentos, o que o negócio tem e o que deve. O botão **Ver bens e dívidas** abre o cadastro deles.",
      "Com o hub ligado, o painel dele mostra os mesmos números para a conta comercial.",
    ],
  },
  "accounts-not-spending": {
    question: "Bens e dívidas contam como receita ou despesa?",
    answer: [
      "Não. Cadastrar um bem ou uma dívida não lança nada: eles são patrimônio, como as reservas, e nunca entram em receitas, despesas nem no resultado do mês.",
      "Se quiser que a compra de um equipamento ou o pagamento de uma parcela pese no resultado, lance a despesa pelo **+** e depois atualize o valor do bem ou o saldo da dívida em **Ver bens e dívidas**, no Resumo.",
    ],
  },
  "accounts-update-first": {
    question: "Uso o hub ou mais de um aparelho. O que faço antes de criar a conta?",
    answer: [
      "Atualize o app em todos os aparelhos e o hub antes de criar a conta comercial. Uma versão antiga não conhece as contas: ela mostraria os lançamentos comerciais misturados aos pessoais e criaria os novos sempre na conta pessoal.",
      "Depois de atualizar tudo, crie a conta em um aparelho. Os outros a recebem na próxima sincronização e passam a mostrar a conta comercial em Trocar de conta.",
    ],
  },
  "accounts-pro-labore": {
    question: "Como lanço o pró-labore?",
    answer: [
      "O app não move dinheiro entre as contas: o pró-labore é lançado à mão, duas vezes, uma em cada conta. Na comercial ele é uma despesa e, na Casa, uma receita. Como as contas não se somam, cada lado conta uma vez só.",
    ],
    steps: [
      {
        title: "Na conta comercial, lance uma despesa",
        detail:
          "Toque no **+**, escolha Despesa, informe o valor e a descrição (Pró-labore) e, se quiser, uma categoria. O app não traz uma categoria Pró-labore: crie em **Categorias**, nos Ajustes, ou use Outras despesas.",
      },
      {
        title: "Troque para a Casa",
        detail:
          "No Início, toque na etiqueta da conta, ao lado da sua foto, e escolha Casa em Trocar de conta.",
      },
      {
        title: "Na Casa, lance a receita",
        detail: "Toque no **+**, escolha Receita e informe o mesmo valor e a mesma data.",
      },
    ],
  },
  "import-how": {
    question: "Como importar uma fatura de cartão ou um extrato em PDF?",
    link: { label: "Abrir Extrato", target: "extrato" },
    answer: [
      "Você importa o PDF baixado do app ou do site do banco. O botão **Importar PDF** fica no alto do **Extrato**. Enquanto não há nenhum lançamento, o Início também mostra **Importar fatura ou extrato**, que abre a mesma janela. Reimportar o mesmo PDF não duplica lançamentos.",
    ],
    steps: [
      {
        title: "Abra a importação",
        detail: "No alto do **Extrato**, toque em **Importar PDF**.",
      },
      {
        title: "Escolha o tipo, a forma de pagamento e o PDF",
        detail:
          "A fatura exige um cartão de crédito; se não houver, toque em **Novo cartão de crédito**.",
      },
      {
        title: "Revise o que o app reconheceu",
        detail: "Desmarque o que não quer e ajuste as descrições.",
      },
      {
        title: "Importe",
        detail:
          "As categorias vêm sugeridas pelo seu histórico. Ao final, o app mostra um resumo do que entrou.",
      },
    ],
  },
  "import-installments": {
    question: "O que acontece com compras parceladas?",
    answer: [
      "Uma parcela como 03/10 vira uma repetição mensal: as parcelas já vencidas entram agora e as próximas nos meses seguintes. A fatura do mês que vem não as duplica.",
    ],
  },
  "import-password": {
    question: "Meu PDF pede senha. E se o PDF for uma foto?",
    answer: [
      "Se o PDF for protegido, o app pede a senha. Muitos bancos usam parte do CPF. A senha não é guardada.",
      "Se o PDF não tem texto, como uma imagem escaneada, o app não consegue ler. Use o PDF baixado direto do banco.",
    ],
  },
  "import-summary": {
    question: "O que o resumo depois de importar quer dizer?",
    answer: [
      "Ao terminar, o app mostra três contagens: **Importadas** (viraram lançamento agora), **Já existiam** (linhas que já estavam no app, por uma importação anterior, e por isso não entram de novo) e **Não interpretadas**.",
      "**Não interpretadas** são linhas que começam com uma data, mas que o leitor não conseguiu transformar em lançamento. Cada uma aparece com o texto original e o motivo: Data inválida, Sem valor ou Formato desconhecido. Cabeçalhos, totais e rodapés não são listados. Lance à mão o que faltar; o texto fica só no aparelho.",
      "Reimportar o mesmo PDF não duplica nada. Se todas as linhas já existirem, o botão passa a ser **Ver resumo**, para você conferir que estava tudo lá.",
    ],
  },
  "import-offline": {
    question: "A importação funciona sem internet?",
    answer: [
      "O arquivo é lido no próprio aparelho e não sai dele. Só o leitor de PDF é baixado separadamente, na primeira vez que você importa, e fica guardado depois disso. Sem internet e sem ter importado antes, o app avisa que o leitor não foi baixado: importe uma vez com internet.",
    ],
  },
  "sync-what": {
    question: "O que é o hub e preciso dele?",
    link: { label: "Abrir Sincronizar com o hub", target: "hub" },
    answer: [
      "O hub é um programa opcional que roda no seu computador. Ele junta os dados dos seus celulares, para que cada um veja o que o outro lançou, e mostra um painel de leitura no computador.",
      "Não precisa dele: o app funciona completo sem hub, e com o hub desligado cada celular segue normal. Não existe servidor de terceiros nessa história.",
    ],
  },
  "sync-pair": {
    question: "Como pareio o celular com o hub?",
    link: { label: "Abrir Sincronizar com o hub", target: "hub" },
    answer: [
      "O celular lê o QR code que o hub mostra no computador, ou você digita o código à mão. Depois de pareado, o app sincroniza sozinho ao voltar para ele, e o botão **Sincronizar agora** faz isso na hora.",
    ],
    steps: [
      {
        title: "Abra o hub e use o mesmo Wi-Fi",
        detail:
          "O HubFinance fica aberto no computador, e o celular na mesma rede. O navegador pode pedir permissão para acessar a rede local: aceite.",
      },
      {
        title: "Abra **Sincronizar com o hub**",
        detail:
          "Em **Ajustes** (sua foto, no alto do Início). A primeira etapa, **Antes de parear**, também explica o certificado do hub.",
      },
      {
        title: "No computador, gere o código",
        detail:
          "Abra **Conexão** no hub e clique em **Gerar código**. Ele mostra um QR code e vale cinco minutos.",
      },
      {
        title: "No celular, leia o QR code",
        detail:
          "Aponte a câmera. O endereço e o código vêm preenchidos: confira e toque em **Parear**. Sem câmera, toque em **Digitar o código** e informe o endereço (algo como 192.168.0.5:7777) e o código de 6 caracteres.",
      },
    ],
  },
  "sync-hub-off": {
    question: "O que acontece se o hub estiver desligado ou eu estiver fora de casa?",
    link: { label: "Abrir Sincronizar com o hub", target: "hub" },
    answer: [
      "Nada de grave. O app continua funcionando e guardando tudo no aparelho. Na próxima vez que o hub estiver acessível, cada lado recebe o que mudou no outro. Se o mesmo lançamento foi editado em dois aparelhos, vale a edição mais recente.",
    ],
  },
  "privacy-local": {
    question: "Onde ficam meus dados?",
    answer: [
      "Seus dados ficam no aparelho, no armazenamento do navegador. Não há cadastro, login, rastreamento nem servidor do app, e ele abre e funciona sem internet.",
      "Só saem do aparelho se você ligar a sincronização, e então vão apenas para o hub no seu próprio computador, dentro da sua rede, ou se você mesmo exportar um arquivo.",
    ],
  },
  "privacy-hide": {
    question: "Como escondo os valores da tela?",
    answer: [
      "Toque no olho, no alto do **Início**, de **Planejar** ou do **Resumo**. Os valores viram pontos em todas as telas, também no Extrato, até você tocar de novo. É útil para usar o app perto de outras pessoas.",
    ],
  },
  "privacy-export": {
    question: "Como exportar meus dados?",
    link: { label: "Abrir Ajustes", target: "config" },
    answer: [
      "Em **Ajustes** (sua foto, no alto do Início), abra **Backup e dados** e toque em **Exportar uma cópia**. O app avisa sobre o arquivo e, na etapa seguinte, mostra uma prévia do que entra, antes de **Baixar arquivo**. O arquivo se chama homefinance-AAAA-MM-DD.json e vai para a pasta de downloads.",
      "Ele traz tudo o que está guardado (perfis, categorias, formas de pagamento, lançamentos, repetições e reajustes, reservas e movimentos, limites, ajustes de saldo, contas, bens e dívidas do negócio e pagamentos de fatura), incluindo o que você apagou, para que uma restauração não traga de volta o que já saiu. As credenciais do hub não entram. Funciona sem internet: o arquivo é montado no aparelho.",
      "Atenção: o arquivo é texto simples, sem senha nem proteção, com todos os seus valores e descrições. Quem abrir lê tudo, então guarde-o onde só você acessa. Para restaurar um arquivo, veja Como restauro um backup.",
    ],
  },
  "privacy-import": {
    question: "Como restauro um backup?",
    link: { label: "Abrir Ajustes", target: "config" },
    answer: [
      "Em **Ajustes** (sua foto, no alto do Início), abra **Backup e dados**, toque em **Restaurar backup** e escolha o arquivo homefinance-AAAA-MM-DD.json gerado em **Exportar uma cópia**. O app confere o arquivo e, na etapa **Prévia**, lista só o que muda (o que é novo ou mais recente que o do aparelho) e diz quantos itens já estavam aqui. Nada é gravado até você tocar em **Restaurar**. Funciona sem internet.",
      "Restaurar nunca apaga o que já está no aparelho. Uma linha do arquivo só substitui a daqui se for mais recente; se a linha daqui for mais nova, ela fica. Um item que você apagou depois de exportar continua apagado, e restaurar o mesmo arquivo duas vezes não muda nada na segunda.",
      "Se o arquivo estiver quebrado, não for do HomeFinance ou vier de uma versão mais nova do app, ele é recusado inteiro e nada é gravado. Suas credenciais do hub e o perfil que é seu neste aparelho não mudam. Se você usa o hub, o que entrou é enviado na próxima sincronização.",
    ],
  },
  "privacy-reset": {
    question: "Como apagar tudo?",
    link: { label: "Abrir Ajustes", target: "config" },
    answer: [
      "Em **Ajustes** (sua foto, no alto do Início), abra **Backup e dados** e toque em **Apagar tudo deste aparelho**, a última linha. Apaga tudo sem desfazer e pede confirmação. Para guardar uma cópia, use antes **Exportar uma cópia**, na mesma lista. O que você já enviou ao hub continua lá.",
    ],
  },
};

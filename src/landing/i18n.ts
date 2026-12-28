export type Lang = "en" | "pt";

/** Mesmo prefixo `hf:` das outras preferencias do app nesta origem. */
export const LANG_KEY = "hf:lang";

/**
 * O ingles da pagina, para os tipos e para o teste que o compara com o index.html. Nao vai para o
 * navegador: o HTML ja sai em ingles, e `applyLang` guarda o que leu dele. Mandar os dois custaria
 * ~2kb dos 15kb da landing. Por isso so `messages`, que so os testes usam, pode ler este objeto.
 */
const en = {
  "nav.month": "The month",
  "nav.asks": "What it asks",
  "nav.faq": "Questions",

  "hero.title": "Household money that never leaves the house",
  "hero.lead":
    "HomeFinance shows how much you can still spend, with card purchases and savings already taken out. It works offline, and no number ever goes through a server of ours.",

  "cta.install": "Install app",
  "cta.open": "Open app",
  "cta.browser": "Use in the browser",
  "cta.installMeta": "Free, for Android and iPhone. The app is in Portuguese for now.",

  "qr.title": "Point your camera",
  "qr.text":
    "The app lives on your phone: open this page there and add it to the home screen. It's in Portuguese for now.",

  "demo.book": "Household",
  "demo.canSpend": "We can spend",
  "demo.cur": "$",
  "demo.cardBefore": "After",
  "demo.cardAfter": "due on cards",
  "demo.spentLabel": "Spent this month",
  "demo.housing": "Housing",
  "demo.groceries": "Groceries",
  "demo.food": "Food",
  "demo.latest": "Latest entries",
  "demo.seeAll": "View statement",
  "demo.entry": "Food",
  "demo.entryMeta": "Food · Debit",
  "demo.salary": "Salary",
  "demo.salaryMeta": "Salary · Transfer",
  "demo.market": "Supermarket",
  "demo.marketMeta": "Groceries · Credit",
  "demo.rent": "Rent",
  "demo.rentMeta": "Housing · Debit",
  "demo.saved": "in Food",
  "demo.undo": "Undo",
  "demo.tabHome": "Home",
  "demo.tabStatement": "Statement",
  "demo.tabPlan": "Plan",
  "demo.tabSummary": "Summary",
  "demo.newEntry": "New expense",
  "demo.expense": "Expense",
  "demo.income": "Income",
  "demo.category": "Category",
  "demo.bills": "Bills",
  "demo.allCategories": "All",
  "demo.dirBefore": "Food:",
  "demo.dirAfter": "left of this month's limit.",
  "demo.description": "Description",
  "demo.hint": "Groceries, rent, salary...",
  "demo.hintFood": "Optional: Food",
  "demo.payment": "Payment",
  "demo.debit": "Debit",
  "demo.when": "When",
  "demo.today": "Today",
  "demo.repeat": "Repeat",
  "demo.once": "Doesn't repeat",
  "demo.counts": "Include in totals",
  "demo.yes": "Yes",
  "demo.save": "Save expense",

  "month.title": "A month at home, day by day",
  "month.lead":
    "Scroll and follow the balance. The math is the app's: everything that came in, minus what went out, minus what you set aside.",
  "month.note": "Spending by day: the stronger the color, the more went out",

  "s1.title": "The month starts with what was left",
  "s1.text":
    "The balance doesn't reset when the month turns: it carries everything since your first entry.",
  "s1.left": "Left from February",

  "s5.title": "What repeats is already in",
  "s5.text":
    "Salary lands on the 5th business day and rent on the 5th. The power bill changes every time: the app estimates it from the average, and you confirm when it arrives.",
  "s5.salary": "5th business day, every month",
  "s5.rent": "On the 5th, every month",
  "s5.power": "Power",
  "s5.guess": "Estimate:",

  "s8.title": "No signal at the supermarket? Log it anyway",
  "s8.text": "The entry is saved on the phone, with or without internet.",
  "s8.meta": "Saved with no connection",
  "s8.dare": "Try it: turn on airplane mode and reload this page. It still opens.",
  "s8.offline": "You are offline right now, and this page is still here.",

  "s12.title": "The bank's PDF becomes entries",
  "s12.text":
    "Import a statement or a card bill. The file is read on the phone itself, and categories come suggested by your history. Watch the days before it fill in.",
  "s12.file": "statement.pdf",
  "s12.count": "entries imported",

  "s17.title": "A fridge in 10 payments, one each month",
  "s17.text":
    "You type the total and pick the card. The app splits it and logs each payment in its own month.",
  "s17.first": "March",
  "s17.last": "December",

  "s19.title": "The limit speaks up before you cross it",
  "s19.text":
    "Dinner out took food to 80% of its limit, so it shows up on the first page. It's only a warning: the app never blocks a purchase.",

  of: "of",

  "s19.left": "Left:",

  "s21.title": "Bia logged one from another phone",
  "s21.text":
    "The hub is an optional program that runs on your own computer. Phones trade entries through it, over your home network.",
  "s21.you": "You",
  "s21.hub": "Your computer",
  "s21.item": "Pharmacy",
  "s21.meta": "Health, by Bia",

  "s25.title": "Setting money aside isn't spending",
  "s25.text":
    "It leaves the balance, so you don't spend it by accident, but it never counts as an expense. That's why the 25th gets no color on the calendar.",
  "s25.goal": "Beach trip",

  "s29.title": "The card bill is due and the balance doesn't move",
  "s29.text":
    "Each purchase was already taken out on the day you made it. Marking the bill as paid doesn't take it out again.",
  "s29.card": "Card bill",
  "s29.fridge": "Fridge, 1 of 10",
  "s29.dinner": "Dinner out",
  "s29.paid": "Paid on March 29",
  "s29.before": "Before paying",
  "s29.after": "After paying",

  "s31.title": "The month closes and you know where it went",
  "s31.text":
    "The summary adds up each category and counts the days when nothing went out. This month:",
  "s31.out": "Went out",
  "s31.school": "School",
  "s31.transport": "Transport",
  "s31.others": "3 other categories",

  "biz.title": "The business has its own books",
  "biz.text":
    "Same app, separate entries, categories, limits and savings. What the house spends and what the business spends are never added together.",
  "biz.name": "Bia's studio",
  "biz.has": "What it has",
  "biz.gear": "Equipment",
  "biz.stock": "Stock",
  "biz.invested": "Investments",
  "biz.owes": "What it owes",
  "biz.net": "What's left",

  "stmt.accounts": "Accounts created",
  "stmt.emails": "Emails requested",
  "stmt.passwords": "Passwords",
  "stmt.servers": "Servers of ours",
  "stmt.trackers": "Trackers",
  "stmt.ads": "Ads",
  "stmt.cost": "Total per month",
  "stmt.bye": "Come back anytime. Nothing will land in your inbox.",
  "stmt.title": "What HomeFinance asks of you",

  "story.quote":
    "“I got tired of creating an account for everything and watching my inbox turn into a spam dump. So I built a finance app that just",
  "story.punch": "doesn't ask.”",
  "story.by": "the developer",

  "faq.title": "Questions",
  "faq.more": "Another question? Open an issue on",
  "faq.freeQ": "Is it really free?",
  "faq.freeA":
    "Yes. No paid plan, no ads, no “Pro version”. If you'd like to support it, there's a coffee link down below.",
  "faq.bankQ": "Does it connect to my bank?",
  "faq.bankA":
    "No, and it never asks for your bank password. You log entries by hand or import the PDF you download from the bank. Only the first import needs internet, to fetch the reader. A scanned PDF, which is only a picture, can't be read.",
  "faq.lostQ": "What if I lose my phone?",
  "faq.lostA":
    "Your data lives on your phone, so keep a copy somewhere else: in Ajustes (settings), under “Backup e dados”, you export a file and restore it on the new phone. If you use the hub, what was already synced is also on your own computer.",
  "faq.storeQ": "Why isn't it in the app stores?",
  "faq.storeA":
    "It's an installable web app: it opens in the browser and goes to your home screen like any other. No store, no store account, no middleman.",
  "faq.twoQ": "Can I use it on two phones?",
  "faq.twoA":
    "Yes, through the hub. If your computer is off, each phone keeps working on its own and catches up the next time they meet.",
  "faq.hubLink": "Get HubFinance on GitHub",

  "end.title": "Start with your next expense",

  "foot.made": "Made by someone tired of spam",
  "foot.coffee": "Support me on Ko-fi",
  "foot.source": "Source on GitHub",

  "sheet.title": "Before you install…",
  "sheet.body":
    "Like the idea of an app with no account and no spam? It's free and will stay that way. If you'd like to help, a coffee keeps the project going.",
  "sheet.coffee": "Support me on Ko-fi",
  "sheet.install": "Install without donating",
  "sheet.note": "Donating is optional. Installing never depends on it.",
  "sheet.stepsTitle": "Install from the browser menu",

  "steps.android1": "Open this page in Chrome",
  "steps.android2": "Tap the ⋮ menu",
  "steps.android3": "Tap “Install app” (or “Add to Home screen”)",
  "steps.ios1": "Open this page in Safari",
  "steps.ios2": "Tap Share",
  "steps.ios3": "Tap “Add to Home Screen”",

  "sheet.done": "Got it",

  "qr.alt": "QR code for luizfer1.github.io/homefinance",

  "month.hide": "Hide values",

  "sheet.close": "Close",
} as const;

export type MessageKey = keyof typeof en;

const pt: Record<MessageKey, string> = {
  "nav.month": "O mês",
  "nav.asks": "O que pede",
  "nav.faq": "Perguntas",

  "hero.title": "As contas da casa não saem de casa",
  "hero.lead":
    "O HomeFinance mostra quanto ainda dá para gastar, já sem as compras no cartão e o que está guardado. Funciona sem internet, e nenhum número passa por servidor nosso.",

  "cta.install": "Instalar app",
  "cta.open": "Abrir o app",
  "cta.browser": "Usar no navegador",
  "cta.installMeta": "Grátis, para Android e iPhone",

  "qr.title": "Aponte a câmera",
  "qr.text": "O app mora no celular: abra esta página nele e adicione à tela inicial.",

  "demo.book": "Casa",
  "demo.canSpend": "Podemos gastar",
  "demo.cur": "R$",
  "demo.cardBefore": "Já descontados",
  "demo.cardAfter": "do cartão a pagar",
  "demo.spentLabel": "Gastamos este mês",
  "demo.housing": "Moradia",
  "demo.groceries": "Mercado",
  "demo.food": "Alimentação",
  "demo.latest": "Últimos lançamentos",
  "demo.seeAll": "Ver extrato",
  "demo.entry": "Alimentação",
  "demo.entryMeta": "Alimentação · Pix",
  "demo.salary": "Salário",
  "demo.salaryMeta": "Salário · Pix",
  "demo.market": "Supermercado",
  "demo.marketMeta": "Mercado · Crédito",
  "demo.rent": "Aluguel",
  "demo.rentMeta": "Moradia · Pix",
  "demo.saved": "em Alimentação",
  "demo.undo": "Desfazer",
  "demo.tabHome": "Início",
  "demo.tabStatement": "Extrato",
  "demo.tabPlan": "Planejar",
  "demo.tabSummary": "Resumo",
  "demo.newEntry": "Nova despesa",
  "demo.expense": "Despesa",
  "demo.income": "Receita",
  "demo.category": "Categoria",
  "demo.bills": "Contas",
  "demo.allCategories": "Todas",
  "demo.dirBefore": "Alimentação: restam",
  "demo.dirAfter": "do limite do mês.",
  "demo.description": "Descrição",
  "demo.hint": "Mercado, aluguel, salário...",
  "demo.hintFood": "Opcional: Alimentação",
  "demo.payment": "Pagamento",
  "demo.debit": "Pix",
  "demo.when": "Quando",
  "demo.today": "Hoje",
  "demo.repeat": "Repetir",
  "demo.once": "Não repete",
  "demo.counts": "Entra nos totais",
  "demo.yes": "Sim",
  "demo.save": "Salvar despesa",

  "month.title": "Um mês da casa, dia por dia",
  "month.lead":
    "Role a página e acompanhe o saldo. A conta é a do app: tudo que entrou, menos o que saiu, menos o que está guardado.",
  "month.note": "Saídas por dia: quanto mais forte a cor, mais saiu",

  "s1.title": "O mês começa com o que sobrou",
  "s1.text": "O saldo não zera na virada do mês: ele junta tudo desde o seu primeiro lançamento.",
  "s1.left": "Sobrou de fevereiro",

  "s5.title": "O que se repete já está lançado",
  "s5.text":
    "O salário cai no 5º dia útil e o aluguel, todo dia 5. A luz muda de valor: o app estima pela média e você confirma quando a conta chega.",
  "s5.salary": "5º dia útil, todo mês",
  "s5.rent": "Dia 5, todo mês",
  "s5.power": "Luz",
  "s5.guess": "Estimativa:",

  "s8.title": "Sem sinal no mercado? Lança do mesmo jeito",
  "s8.text": "O lançamento é gravado no celular, com ou sem internet.",
  "s8.meta": "Salvo sem conexão",
  "s8.dare": "Faça o teste: ative o modo avião e recarregue esta página. Ela abre.",
  "s8.offline": "Você está sem internet agora, e esta página continua aqui.",

  "s12.title": "O PDF do banco vira lançamentos",
  "s12.text":
    "Importe o extrato ou a fatura. O arquivo é lido no próprio celular, e as categorias vêm sugeridas pelo seu histórico. Repare nos dias anteriores se preenchendo.",
  "s12.file": "extrato.pdf",
  "s12.count": "lançamentos importados",

  "s17.title": "Geladeira em 10x, uma parcela por mês",
  "s17.text":
    "Você digita o total e escolhe o cartão. O app divide e lança cada parcela no mês dela.",
  "s17.first": "março",
  "s17.last": "dezembro",

  "s19.title": "O limite avisa antes de estourar",
  "s19.text":
    "O jantar levou Alimentação a 80% do limite, e o aviso aparece no Início. É só um aviso: o app nunca impede um gasto.",

  of: "de",

  "s19.left": "Restam",

  "s21.title": "A Bia lançou do celular dela",
  "s21.text":
    "O hub é um programa opcional que roda no seu computador. Os celulares trocam os lançamentos por ele, pela rede da sua casa.",
  "s21.you": "Você",
  "s21.hub": "Seu computador",
  "s21.item": "Farmácia",
  "s21.meta": "Saúde, por Bia",

  "s25.title": "Guardar não é gastar",
  "s25.text":
    "O valor sai do saldo, para ninguém gastar sem querer, mas não conta como despesa. Por isso o dia 25 fica sem cor no calendário.",
  "s25.goal": "Viagem à praia",

  "s29.title": "A fatura vence e o saldo não se mexe",
  "s29.text":
    "Cada compra já tinha saído no dia em que foi feita. Marcar a fatura como paga não desconta de novo.",
  "s29.card": "Fatura do cartão",
  "s29.fridge": "Geladeira, 1 de 10",
  "s29.dinner": "Jantar",
  "s29.paid": "Paga em 29 de março",
  "s29.before": "Antes de pagar",
  "s29.after": "Depois de pagar",

  "s31.title": "O mês fecha e você sabe para onde foi",
  "s31.text": "O Resumo soma cada categoria e conta os dias sem nenhuma saída. Neste mês foram",
  "s31.out": "Saiu",
  "s31.school": "Escola",
  "s31.transport": "Transporte",
  "s31.others": "Outras 3 categorias",

  "biz.title": "O negócio tem as próprias contas",
  "biz.text":
    "No mesmo app, com lançamentos, categorias, limites e reservas à parte. O que a casa gasta e o que o negócio gasta nunca se somam.",
  "biz.name": "Ateliê da Bia",
  "biz.has": "O que tem",
  "biz.gear": "Equipamentos",
  "biz.stock": "Estoque",
  "biz.invested": "Investimentos",
  "biz.owes": "O que deve",
  "biz.net": "Sobra",

  "stmt.accounts": "Contas criadas",
  "stmt.emails": "E-mails pedidos",
  "stmt.passwords": "Senhas",
  "stmt.servers": "Servidores nossos",
  "stmt.trackers": "Rastreadores",
  "stmt.ads": "Anúncios",
  "stmt.cost": "Total por mês",
  "stmt.bye": "Volte sempre. Nada vai chegar no seu e-mail.",
  "stmt.title": "O que o HomeFinance pede de você",

  "story.quote":
    "“Cansei de criar conta para tudo e ver minha caixa de e-mail virar depósito de spam. Então fiz um app de finanças que simplesmente",
  "story.punch": "não pede.”",
  "story.by": "o desenvolvedor",

  "faq.title": "Perguntas",
  "faq.more": "Outra dúvida? Abra uma issue no",
  "faq.freeQ": "É grátis mesmo?",
  "faq.freeA":
    "Sim. Sem plano pago, sem anúncio, sem “versão Pro”. Se quiser apoiar, tem o link do café lá embaixo.",
  "faq.bankQ": "Ele se conecta ao meu banco?",
  "faq.bankA":
    "Não, e nunca pede a senha do banco. Você lança à mão ou importa o PDF que baixa do banco. Só a primeira importação precisa de internet, para baixar o leitor. PDF escaneado, que é só uma foto, não dá para ler.",
  "faq.lostQ": "E se eu perder o celular?",
  "faq.lostA":
    "Os dados ficam no seu celular, então guarde uma cópia fora dele: em Ajustes, Backup e dados, você exporta um arquivo e restaura no celular novo. Se você usa o hub, o que já foi sincronizado também está no seu computador.",
  "faq.storeQ": "Por que não está na loja de apps?",
  "faq.storeA":
    "É um app web instalável: abre pelo navegador e vai para a tela inicial como qualquer outro. Sem loja, sem conta de loja, sem intermediário.",
  "faq.twoQ": "Posso usar em dois celulares?",
  "faq.twoA":
    "Sim, pelo hub. Com o computador desligado, cada celular continua funcionando sozinho e recebe o que faltou na próxima vez que se encontrarem.",
  "faq.hubLink": "Baixar o HubFinance no GitHub",

  "end.title": "Comece pelo próximo gasto",

  "foot.made": "Feito por alguém cansado de spam",
  "foot.coffee": "Me apoie no Ko-fi",
  "foot.source": "Código no GitHub",

  "sheet.title": "Antes de instalar…",
  "sheet.body":
    "Gostou da ideia de um app sem conta e sem spam? Ele é gratuito e vai continuar assim. Se quiser ajudar, um café mantém o projeto andando.",
  "sheet.coffee": "Me apoie no Ko-fi",
  "sheet.install": "Instalar sem doar",
  "sheet.note": "Doar é opcional. A instalação nunca depende disso.",
  "sheet.stepsTitle": "Instale pelo menu do navegador",

  "steps.android1": "Abra esta página no Chrome",
  "steps.android2": "Toque no menu ⋮",
  "steps.android3": "Toque em “Instalar app” (ou “Adicionar à tela inicial”)",
  "steps.ios1": "Abra esta página no Safari",
  "steps.ios2": "Toque em Compartilhar",
  "steps.ios3": "Toque em “Adicionar à Tela de Início”",

  "sheet.done": "Entendi",

  "qr.alt": "QR code para luizfer1.github.io/homefinance",

  "month.hide": "Esconder valores",

  "sheet.close": "Fechar",
};

export const messages: Record<Lang, Record<MessageKey, string>> = { en, pt };

export function isMessageKey(key: string): key is MessageKey {
  return key in pt;
}

/**
 * Escolha salva vence; depois o idioma do navegador; ingles e o padrao. So
 * "pt*" vira portugues — um navegador em espanhol le melhor ingles do que
 * portugues de Portugal fingindo ser neutro.
 */
export function pickLang(stored: string | null, browserLang: string | undefined): Lang {
  if (stored === "en" || stored === "pt") return stored;
  return browserLang?.toLowerCase().startsWith("pt") ? "pt" : "en";
}

/** Texto original do HTML, por chave, lido antes da primeira troca. */
const english = new Map<string, string>();

/**
 * Troca o texto de todo elemento marcado. `data-i18n` troca o conteudo,
 * `data-i18n-label` o `aria-label`, `data-i18n-alt` o `alt`. So texto puro —
 * nunca innerHTML, entao nada aqui vira marcacao.
 */
export function applyLang(root: Document, lang: Lang): void {
  root.documentElement.lang = lang === "pt" ? "pt-BR" : "en";

  const swap = (
    attr: string,
    read: (el: Element) => string | null,
    write: (el: Element, text: string) => void,
  ) => {
    for (const el of root.querySelectorAll(`[${attr}]`)) {
      const key = el.getAttribute(attr);
      if (!key || !isMessageKey(key)) continue;
      if (!english.has(key)) english.set(key, read(el) ?? "");
      write(el, lang === "pt" ? pt[key] : (english.get(key) ?? ""));
    }
  };
  swap(
    "data-i18n",
    (el) => el.textContent,
    (el, text) => {
      el.textContent = text;
    },
  );
  for (const [attr, target] of [
    ["data-i18n-label", "aria-label"],
    ["data-i18n-alt", "alt"],
  ] as const) {
    swap(
      attr,
      (el) => el.getAttribute(target),
      (el, text) => el.setAttribute(target, text),
    );
  }
}

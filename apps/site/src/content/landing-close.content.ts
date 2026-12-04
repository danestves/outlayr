import { insert, t } from "intlayer";
import type { Dictionary } from "intlayer";

const landingClose = {
    content: {
        categories: {
            bills: t({ en: "Bills", de: "Rechnungen", es: "Facturas", pt: "Contas", fr: "Factures" }),
            coffee: t({ en: "Coffee", de: "Kaffee", es: "Café", pt: "Café", fr: "Café" }),
            groceries: t({ en: "Groceries", de: "Lebensmittel", es: "Supermercado", pt: "Mercado", fr: "Courses" }),
            other: t({ en: "Other", de: "Sonstiges", es: "Otros", pt: "Outros", fr: "Autre" }),
            restaurants: t({
                en: "Restaurants",
                de: "Restaurants",
                es: "Restaurantes",
                pt: "Restaurantes",
                fr: "Restaurants",
            }),
            subscriptions: t({
                en: "Subscriptions",
                de: "Abos",
                es: "Suscripciones",
                pt: "Assinaturas",
                fr: "Abonnements",
            }),
            transport: t({ en: "Transport", de: "Mobilität", es: "Transporte", pt: "Transporte", fr: "Transport" }),
        },
        chips: {
            amount: t({ en: "AMOUNT", de: "BETRAG", es: "IMPORTE", pt: "VALOR", fr: "MONTANT" }),
            category: t({ en: "CATEGORY", de: "KATEGORIE", es: "CATEGORÍA", pt: "CATEGORIA", fr: "CATÉGORIE" }),
            date: t({ en: "DATE", de: "DATUM", es: "FECHA", pt: "DATA", fr: "DATE" }),
            merchant: t({ en: "MERCHANT", de: "HÄNDLER", es: "COMERCIO", pt: "LOJA", fr: "COMMERÇANT" }),
            repeats: t({ en: "REPEATS", de: "WIEDERHOLT", es: "SE REPITE", pt: "REPETE", fr: "RÉPÉTITION" }),
            split: t({ en: "SPLIT", de: "GETEILT", es: "DIVIDIDO", pt: "DIVIDIDO", fr: "PARTAGÉ" }),
        },
        cookies: "Cookies",
        demos: [
            t({ en: "coffee 3.50", de: "Kaffee 3,50", es: "café 3,50", pt: "café 3,50", fr: "café 3,50" }),
            t({
                en: "lunch with ana 24, split",
                de: "Mittagessen mit Anna 24, teilen",
                es: "comida con ana 24, a medias",
                pt: "almoço com ana 24, dividir",
                fr: "déjeuner avec anna 24, partager",
            }),
            t({
                en: "uber 14 yesterday",
                de: "Uber 14 gestern",
                es: "uber 14 ayer",
                pt: "uber 14 ontem",
                fr: "uber 14 hier",
            }),
            t({
                en: "netflix 12.99 every month",
                de: "Netflix 12,99 jeden Monat",
                es: "netflix 12,99 cada mes",
                pt: "netflix 12,99 todo mês",
                fr: "netflix 12,99 chaque mois",
            }),
            t({
                en: "mercadona 50 groceries",
                de: "Rewe 50 Lebensmittel",
                es: "mercadona 50 compra",
                pt: "pingo doce 50 compras",
                fr: "carrefour 50 courses",
            }),
        ],
        empty: {
            reading: t({
                en: "Reading your sentence…",
                de: "Dein Satz wird gelesen…",
                es: "Leyendo tu frase…",
                pt: "Lendo sua frase…",
                fr: "Lecture de ta phrase…",
            }),
            typeAbove: t({
                en: "Type above to see it",
                de: "Tippe oben, um ihn zu sehen",
                es: "Escribe arriba para verlo",
                pt: "Digite acima para ver",
                fr: "Écris au-dessus pour le voir",
            }),
            yours: t({ en: "Your entry", de: "Dein Eintrag", es: "Tu gasto", pt: "Seu gasto", fr: "Ta dépense" }),
        },
        expense: t({ en: "Expense", de: "Ausgabe", es: "Gasto", pt: "Gasto", fr: "Dépense" }),
        inTwo: t({ en: "In two", de: "Halbe-halbe", es: "A medias", pt: "Meio a meio", fr: "En deux" }),
        label: t({
            en: "Type an expense",
            de: "Tippe eine Ausgabe",
            es: "Escribe un gasto",
            pt: "Digite um gasto",
            fr: "Écris une dépense",
        }),
        line: t({
            en: "Go on, try it. Type an expense the way you'd say it.",
            de: "Probier es aus. Tippe eine Ausgabe so, wie du sie sagen würdest.",
            es: "Venga, pruébalo. Escribe un gasto como lo dirías.",
            pt: "Vai, experimenta. Digite um gasto do jeito que você falaria.",
            fr: "Vas-y, essaie. Écris une dépense comme tu la dirais.",
        }),
        monthly: t({ en: "Monthly", de: "Monatlich", es: "Mensual", pt: "Mensal", fr: "Mensuel" }),
        note: t({
            en: "A quick preview. The app understands a lot more.",
            de: "Nur eine kurze Vorschau. Die App versteht viel mehr.",
            es: "Una vista previa rápida. La app entiende mucho más.",
            pt: "Uma prévia rápida. O app entende muito mais.",
            fr: "Un simple aperçu. L'app en comprend bien plus.",
        }),
        placeholder: t({
            en: "Try: coffee 3.50",
            de: "Probier: Kaffee 3,50",
            es: "Prueba: café 3,50",
            pt: "Experimente: café 3,50",
            fr: "Essaie : café 3,50",
        }),
        today: t({ en: "Today", de: "Heute", es: "Hoy", pt: "Hoje", fr: "Aujourd'hui" }),
        withName: insert(
            t({ en: "with {{name}}", de: "mit {{name}}", es: "con {{name}}", pt: "com {{name}}", fr: "avec {{name}}" })
        ),
        yesterday: t({ en: "Yesterday", de: "Gestern", es: "Ayer", pt: "Ontem", fr: "Hier" }),
        yourHalf: t({ en: "your half", de: "deine Hälfte", es: "tu mitad", pt: "sua metade", fr: "ta moitié" }),
    },
    key: "landing-close",
} satisfies Dictionary;

export default landingClose;

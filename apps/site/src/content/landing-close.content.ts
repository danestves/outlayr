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
        demo: t({
            en: "dinner with Ana 24, split",
            de: "Abendessen mit Ana 24, teilen",
            es: "cena con Ana 24, dividido",
            pt: "jantar com Ana 24, dividir",
            fr: "dîner avec Ana 24, partager",
        }),
        expense: t({ en: "Expense", de: "Ausgabe", es: "Gasto", pt: "Gasto", fr: "Dépense" }),
        inTwo: t({ en: "In two", de: "Halbe-halbe", es: "A medias", pt: "Meio a meio", fr: "En deux" }),
        label: t({
            en: "Type an expense",
            de: "Tippe eine Ausgabe",
            es: "Escribe un gasto",
            pt: "Digite um gasto",
            fr: "Écrivez une dépense",
        }),
        line: t({
            en: "Write it the way you'd say it and watch it reach the ledger.",
            de: "Schreib es, wie du es sagen würdest, und sieh, wie es im Haushaltsbuch landet.",
            es: "Escríbelo como lo dirías y míralo llegar al registro.",
            pt: "Digite do jeito que você falaria e veja chegar aos seus lançamentos.",
            fr: "Écrivez-le comme vous le diriez et regardez-le arriver dans le journal.",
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
            fr: "Essayez : café 3,50",
        }),
        title: t({
            en: "Log it in a sentence.",
            de: "Erfass es in einem Satz.",
            es: "Regístralo en una frase.",
            pt: "Registre em uma frase.",
            fr: "Notez-le en une phrase.",
        }),
        today: t({ en: "Today", de: "Heute", es: "Hoy", pt: "Hoje", fr: "Aujourd'hui" }),
        withName: insert(
            t({ en: "with {{name}}", de: "mit {{name}}", es: "con {{name}}", pt: "com {{name}}", fr: "avec {{name}}" })
        ),
        yesterday: t({ en: "Yesterday", de: "Gestern", es: "Ayer", pt: "Ontem", fr: "Hier" }),
        yourHalf: t({ en: "your half", de: "deine Hälfte", es: "tu mitad", pt: "sua metade", fr: "votre moitié" }),
    },
    key: "landing-close",
} satisfies Dictionary;

export default landingClose;

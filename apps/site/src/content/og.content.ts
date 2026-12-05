import { t } from "intlayer";
import type { Dictionary } from "intlayer";

const og = {
    content: {
        kinds: {
            blog: t({
                en: "Build log",
                de: "Entwicklungstagebuch",
                es: "Bitácora",
                pt: "Diário de bordo",
                fr: "Journal de bord",
            }),
            compare: t({ en: "Compare", de: "Vergleich", es: "Comparación", pt: "Comparação", fr: "Comparatif" }),
            country: t({ en: "By country", de: "Nach Land", es: "Por país", pt: "Por país", fr: "Par pays" }),
            guide: t({ en: "Guide", de: "Ratgeber", es: "Guía", pt: "Guia", fr: "Guide" }),
            help: t({ en: "Help", de: "Hilfe", es: "Ayuda", pt: "Ajuda", fr: "Aide" }),
            home: t({
                en: "Expense tracker",
                de: "Ausgaben-Tracker",
                es: "App de gastos",
                pt: "App de gastos",
                fr: "Suivi des dépenses",
            }),
            legal: t({ en: "Legal", de: "Rechtliches", es: "Legal", pt: "Jurídico", fr: "Mentions légales" }),
            page: t({ en: "", es: "" }),
            pricing: t({ en: "Pricing", de: "Preise", es: "Precios", pt: "Preços", fr: "Tarifs" }),
            tool: t({
                en: "Free tool",
                de: "Kostenloses Tool",
                es: "Herramienta gratis",
                pt: "Ferramenta grátis",
                fr: "Outil gratuit",
            }),
        },
    },
    key: "og",
} satisfies Dictionary;

export default og;

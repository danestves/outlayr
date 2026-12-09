import { t } from "intlayer";
import type { Dictionary } from "intlayer";

const faq = {
    content: {
        lead: t({
            en: "Answers to what people ask most about Outlayr: what it costs, banks, privacy, currencies, offline use and receipt scanning, plus the help articles.",
            de: "Antworten auf die häufigsten Fragen zu Outlayr: Preis, Banken, Datenschutz, Währungen, Offline-Nutzung und Belegscans, dazu die Hilfeartikel.",
            es: "Respuestas a lo que más se pregunta sobre Outlayr: cuánto cuesta, bancos, privacidad, monedas, uso sin conexión y escaneo de recibos, más los artículos de ayuda.",
            pt: "Respostas para o que mais se pergunta sobre o Outlayr: preço, bancos, privacidade, moedas, uso offline e leitura de recibos, além dos artigos de ajuda.",
            fr: "Les réponses aux questions les plus posées sur Outlayr : prix, banques, confidentialité, devises, usage hors ligne et scan des tickets, plus les articles d'aide.",
        }),
        meta: {
            title: t({
                en: "Outlayr expense tracker FAQ: the app, plans and privacy",
                de: "FAQ zur Ausgaben-App Outlayr: App, Pläne und Datenschutz",
                es: "Preguntas frecuentes de Outlayr, la app de gastos",
                pt: "Perguntas frequentes do Outlayr, o app de gastos",
                fr: "FAQ d'Outlayr, l'app de dépenses : offres et confidentialité",
            }),
        },
        title: t({
            en: "Outlayr FAQ",
            de: "Häufige Fragen zu Outlayr",
            es: "Preguntas frecuentes de Outlayr",
            pt: "Perguntas frequentes do Outlayr",
            fr: "FAQ d'Outlayr",
        }),
    },
    key: "faq",
} satisfies Dictionary;

export default faq;

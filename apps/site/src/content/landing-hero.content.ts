import { t } from "intlayer";
import type { Dictionary } from "intlayer";

const landingHero = {
    content: {
        lead: t({
            en: "Type “coffee 3.50” and it's logged. Outlayr shows where your money goes, and tells you early if the month won't add up.",
            de: "Tipp „Kaffee 3,50“ und es ist eingetragen. Outlayr zeigt, wohin dein Geld geht, und sagt dir früh, wenn der Monat nicht aufgeht.",
            es: "Escribe «café 3,50» y queda apuntado. Outlayr te enseña adónde va tu dinero y te avisa pronto si el mes no va a cuadrar.",
            pt: "Digite “café 3,50” e está registrado. O Outlayr mostra para onde vai seu dinheiro e avisa cedo se o mês não vai fechar.",
            fr: "Tapez « café 3,50 » et c'est noté. Outlayr montre où va votre argent et vous prévient tôt si le mois ne tient pas.",
        }),
        people: t({
            en: "{{people}} people in {{countries}} countries",
            de: "{{people}} Personen in {{countries}} Ländern",
            es: "{{people}} personas en {{countries}} países",
            pt: "{{people}} pessoas em {{countries}} países",
            fr: "{{people}} personnes dans {{countries}} pays",
        }),
        source: t({
            en: "Open source on GitHub",
            de: "Open Source auf GitHub",
            es: "Código abierto en GitHub",
            pt: "Código aberto no GitHub",
            fr: "Open source sur GitHub",
        }),
        titleLead: t({
            en: "Track every expense",
            de: "Erfasse jede Ausgabe",
            es: "Registra cada gasto",
            pt: "Registre cada gasto",
            fr: "Notez chaque dépense",
        }),
        titleRest: t({
            en: "in one sentence.",
            de: "in einem Satz.",
            es: "en una frase.",
            pt: "em uma frase.",
            fr: "en une phrase.",
        }),
    },
    key: "landingHero",
} satisfies Dictionary;

export default landingHero;

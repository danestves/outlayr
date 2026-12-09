import { t } from "intlayer";
import type { Dictionary } from "intlayer";

const help = {
    content: {
        hub: {
            lead: t({
                en: "One question per page, answered in the first line, with the steps on iPhone and Android.",
                de: "Eine Frage pro Seite, in der ersten Zeile beantwortet, mit den Schritten für iPhone und Android.",
                es: "Una pregunta por página, respondida en la primera línea, con los pasos en iPhone y Android.",
                pt: "Uma pergunta por página, respondida na primeira linha, com os passos no iPhone e no Android.",
                fr: "Une question par page, avec la réponse dès la première ligne et les étapes sur iPhone et Android.",
            }),
            meta: {
                title: t({
                    en: "Outlayr Help Center",
                    de: "Outlayr Hilfe-Center",
                    es: "Centro de ayuda de Outlayr",
                    pt: "Central de ajuda do Outlayr",
                    fr: "Centre d'aide Outlayr",
                }),
            },
            title: t({ en: "Help", de: "Hilfe", es: "Ayuda", pt: "Ajuda", fr: "Aide" }),
        },
    },
    key: "help",
} satisfies Dictionary;

export default help;

import { insert, t } from "intlayer";
import type { Dictionary } from "intlayer";

const blog = {
    content: {
        lead: t({
            en: "What shipped in Outlayr, why, and what it cost. Written by Daniel Esteves.",
            es: "Lo que salió en Outlayr, por qué y cuánto costó. Escrito por Daniel Esteves.",
            de: "Was in Outlayr erschienen ist, warum und was es gekostet hat. Geschrieben von Daniel Esteves.",
            pt: "O que saiu no Outlayr, por quê e quanto custou. Escrito por Daniel Esteves.",
            fr: "Ce qui est sorti dans Outlayr, pourquoi et ce que ça a coûté. Écrit par Daniel Esteves.",
        }),
        meta: {
            title: t({
                en: "Outlayr build log: how an open source expense app gets made",
                es: "Bitácora de Outlayr: cómo se hace una app de código abierto",
                de: "Outlayr-Entwicklungstagebuch: wie eine Open-Source-Ausgaben-App entsteht",
                pt: "Diário de bordo do Outlayr: como se faz uma app de gastos de código aberto",
                fr: "Journal de bord d'Outlayr : comment se construit une app de dépenses open source",
            }),
        },
        minutes: insert(
            t({
                en: "{{minutes}} min read",
                de: "{{minutes}} Min. Lesezeit",
                es: "{{minutes}} min de lectura",
                pt: "{{minutes}} min de leitura",
                fr: "{{minutes}} min de lecture",
            })
        ),
        next: t({
            en: "Keep reading",
            es: "Sigue leyendo",
            de: "Weiterlesen",
            pt: "Continue lendo",
            fr: "Lire la suite",
        }),
        questions: t({ en: "FAQ", de: "FAQ", es: "Preguntas", pt: "Perguntas", fr: "Questions" }),
        shipped: t({ en: "Shipped in", es: "Salió en" }),
        title: t({
            en: "Build log",
            de: "Entwicklungstagebuch",
            es: "Bitácora",
            pt: "Diário de bordo",
            fr: "Journal de bord",
        }),
    },
    key: "blog",
} satisfies Dictionary;

export default blog;

import { insert, t } from "intlayer";
import type { Dictionary } from "intlayer";

const OUTLAYR_LEAD = {
    en: "Outlayr is an open source expense tracker you fill in by sentence, voice, or receipt, free to start.",
    de: "Outlayr ist ein Open-Source-Ausgaben-Tracker, den du per Satz, Sprache oder Beleg füllst, zum Start kostenlos.",
    es: "Outlayr es una app de código abierto para controlar tus gastos que llenas con una frase, con tu voz o con un recibo, gratis para empezar.",
    pt: "O Outlayr é um app de código aberto para controlar gastos que você preenche por frase, voz ou recibo, grátis para começar.",
    fr: "Outlayr est une application open source de suivi des dépenses que vous remplissez par une phrase, à la voix ou avec un reçu, gratuite pour commencer.",
} as const;

const answers = {
    content: {
        hubs: {
            compare: {
                lead: t({
                    en: `${OUTLAYR_LEAD.en} Each page sets price, how entries get in, and platforms side by side, checked at the other app's own site.`,
                    de: `${OUTLAYR_LEAD.de} Jede Seite stellt Preis, Eingabewege und Plattformen nebeneinander, geprüft auf der Website der anderen App.`,
                    es: `${OUTLAYR_LEAD.es} Cada página pone lado a lado el precio, cómo registras y las plataformas, revisados en el sitio de la otra app.`,
                    pt: `${OUTLAYR_LEAD.pt} Cada página compara preço, forma de registrar e plataformas lado a lado, conferidos no site do outro app.`,
                    fr: `${OUTLAYR_LEAD.fr} Chaque page met côte à côte le prix, la saisie des opérations et les plateformes, vérifiés sur le site de l'autre application.`,
                }),
                meta: {
                    description: t({
                        en: "Outlayr next to YNAB, Monarch, Copilot, Spendee, and eight more apps: price, how you log, and platforms, checked on each site.",
                        de: "Outlayr neben YNAB, Monarch, Copilot, Spendee und acht weiteren Apps: Preis, Eingabe und Plattformen, geprüft auf jeder Website.",
                        es: "Outlayr junto a YNAB, Monarch, Copilot, Spendee y ocho apps más: precio, cómo registras y plataformas, revisados en cada sitio.",
                        pt: "O Outlayr ao lado de YNAB, Monarch, Copilot, Spendee e mais oito apps: preço, registro e plataformas, conferidos em cada site.",
                        fr: "Outlayr face à YNAB, Monarch, Copilot, Spendee et huit autres apps : prix, saisie et plateformes, vérifiés sur chaque site.",
                    }),
                    title: t({
                        en: "Outlayr vs YNAB, Monarch, Copilot, and More: Compared",
                        de: "Outlayr vs. YNAB, Monarch, Copilot und mehr im Vergleich",
                        es: "Outlayr vs YNAB, Monarch, Copilot y más: comparativas",
                        pt: "Outlayr vs YNAB, Monarch, Copilot e outros: comparação",
                        fr: "Outlayr vs YNAB, Monarch, Copilot et plus : comparatif",
                    }),
                },
                title: t({
                    en: "Outlayr next to the apps you know",
                    de: "Outlayr neben den Apps, die du kennst",
                    es: "Outlayr junto a las apps que conoces",
                    pt: "O Outlayr ao lado dos apps que você conhece",
                    fr: "Outlayr à côté des applications que vous connaissez",
                }),
            },
            guides: {
                lead: t({
                    en: "How each part of Outlayr works, step by step, with what the free plan includes.",
                    de: "Wie jeder Teil von Outlayr funktioniert, Schritt für Schritt, mit dem, was der Gratis-Plan enthält.",
                    es: "Cómo funciona cada parte de Outlayr, paso a paso, con lo que incluye el plan gratis.",
                    pt: "Como cada parte do Outlayr funciona, passo a passo, com o que o plano grátis inclui.",
                    fr: "Comment fonctionne chaque partie d'Outlayr, étape par étape, avec ce que comprend la formule gratuite.",
                }),
                meta: {
                    title: t({
                        en: "Expense Tracking Guides · Outlayr",
                        de: "Guides zum Ausgabenverfolgen · Outlayr",
                        es: "Guías para controlar tus gastos · Outlayr",
                        pt: "Guias para controlar seus gastos · Outlayr",
                        fr: "Guides pour suivre vos dépenses · Outlayr",
                    }),
                },
                title: t({
                    en: "Expense tracking guides, step by step",
                    de: "Guides zum Ausgabenverfolgen, Schritt für Schritt",
                    es: "Guías para controlar tus gastos, paso a paso",
                    pt: "Guias para controlar seus gastos, passo a passo",
                    fr: "Guides pour suivre vos dépenses, étape par étape",
                }),
            },
        },
        labels: {
            bestFor: t({ en: "Best for", de: "Ideal für", es: "Ideal para", pt: "Ideal para", fr: "Idéal pour" }),
            feature: t({ en: "Feature", de: "Funktion", es: "Función", pt: "Recurso", fr: "Fonctionnalité" }),
            fit: t({
                en: "Which one fits",
                de: "Welche passt",
                es: "Cuál te conviene",
                pt: "Qual combina com você",
                fr: "Lequel vous convient",
            }),
            fitHeading: insert(
                t({
                    en: "{{name}}, if you",
                    de: "{{name}}, wenn du",
                    es: "{{name}}, si",
                    pt: "{{name}}, se você",
                    fr: "{{name}}, si vous",
                })
            ),
            questions: t({ en: "Questions", de: "Fragen", es: "Preguntas", pt: "Perguntas", fr: "Questions" }),
            checked: insert(
                t({
                    en: ", checked {{date}}.",
                    de: ", geprüft am {{date}}.",
                    es: ", revisados el {{date}}.",
                    pt: ", verificados em {{date}}.",
                    fr: ", vérifiées le {{date}}.",
                })
            ),
            source: insert(
                t({
                    en: "{{name}} details from",
                    de: "Angaben zu {{name}} von",
                    es: "Datos de {{name}} tomados de",
                    pt: "Dados do {{name}} tirados de",
                    fr: "Informations sur {{name}} tirées de",
                })
            ),
            steps: t({
                en: "How it works",
                de: "So funktioniert es",
                es: "Cómo funciona",
                pt: "Como funciona",
                fr: "Comment ça marche",
            }),
            takeaways: t({
                en: "Key takeaways",
                de: "Das Wichtigste",
                es: "Puntos clave",
                pt: "Pontos principais",
                fr: "Points clés",
            }),
            summary: {
                app: t({ en: "App", de: "App", es: "App", pt: "App", fr: "App" }),
                bestIf: t({ en: "Who it fits", de: "Für wen", es: "Para quién es", pt: "Para quem é", fr: "Pour qui" }),
                platforms: t({
                    en: "Runs on",
                    de: "Läuft auf",
                    es: "Funciona en",
                    pt: "Funciona em",
                    fr: "Fonctionne sur",
                }),
                price: t({ en: "Price", de: "Preis", es: "Precio", pt: "Preço", fr: "Prix" }),
            },
            byline: t({
                en: "By Daniel Esteves",
                de: "Von Daniel Esteves",
                es: "Por Daniel Esteves",
                pt: "Por Daniel Esteves",
                fr: "Par Daniel Esteves",
            }),
            updatedOn: insert(
                t({
                    en: "Updated {{date}}",
                    de: "Aktualisiert am {{date}}",
                    es: "Actualizado el {{date}}",
                    pt: "Atualizado em {{date}}",
                    fr: "Mis à jour le {{date}}",
                })
            ),
            checkedOn: insert(
                t({
                    en: "Checked {{date}}",
                    de: "Geprüft am {{date}}",
                    es: "Revisado el {{date}}",
                    pt: "Verificado em {{date}}",
                    fr: "Vérifié le {{date}}",
                })
            ),
            contents: t({
                en: "On this page",
                de: "Auf dieser Seite",
                es: "En esta página",
                pt: "Nesta página",
                fr: "Sur cette page",
            }),
            picked: t({
                en: "How we picked",
                de: "So haben wir ausgewählt",
                es: "Cómo las elegimos",
                pt: "Como escolhemos",
                fr: "Comment nous avons choisi",
            }),
            cta: {
                lead: t({
                    en: "Free to start. No ads on any plan.",
                    de: "Zum Start kostenlos. In keinem Plan gibt es Werbung.",
                    es: "Gratis para empezar. Sin anuncios en ningún plan.",
                    pt: "Grátis para começar. Sem anúncios em nenhum plano.",
                    fr: "Gratuit pour commencer. Aucune publicité, quelle que soit la formule.",
                }),
                title: t({
                    en: "Track every expense in one sentence",
                    de: "Erfasse jede Ausgabe in einem Satz",
                    es: "Registra cada gasto en una frase",
                    pt: "Registre cada gasto em uma frase",
                    fr: "Notez chaque dépense en une phrase",
                }),
            },
            exportsChecked: insert(
                t({
                    en: "Each export detail links to the page it was read on, checked {{date}}.",
                    de: "Jedes Export-Detail verlinkt auf die Seite, auf der es abgelesen wurde, geprüft am {{date}}.",
                    es: "Cada dato de exportación enlaza a la página donde se leyó, revisado el {{date}}.",
                    pt: "Cada dado de exportação tem link para a página onde foi lido, verificado em {{date}}.",
                    fr: "Chaque détail d'export renvoie à la page où il a été relevé, vérifié le {{date}}.",
                })
            ),
            movingFrom: insert(
                t({
                    en: "Moving from {{name}}",
                    de: "Von {{name}} zu Outlayr wechseln",
                    es: "Cómo pasarte desde {{name}}",
                    pt: "Como migrar do {{name}}",
                    fr: "Quitter {{name}} pour Outlayr",
                })
            ),
            related: t({
                en: "Keep reading",
                de: "Weiterlesen",
                es: "Sigue leyendo",
                pt: "Continue lendo",
                fr: "À lire aussi",
            }),
            sideBySide: insert(
                t({
                    en: "Outlayr and {{name}}, side by side",
                    de: "Outlayr und {{name}} im Vergleich",
                    es: "Outlayr y {{name}}, lado a lado",
                    pt: "Outlayr e {{name}} lado a lado",
                    fr: "Outlayr et {{name}} côte à côte",
                })
            ),
        },
    },
    key: "answers",
} satisfies Dictionary;

export default answers;

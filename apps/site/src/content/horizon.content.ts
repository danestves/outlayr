import { t } from "intlayer";
import type { Dictionary } from "intlayer";

const horizon = {
    content: {
        bank: {
            announce: {
                new: t({ en: "New", de: "Neu", es: "Nuevo", pt: "Novo", fr: "Nouveau" }),
            },
            poweredBy: t({
                en: "Powered by",
                de: "Bereitgestellt von",
                es: "Con tecnología de",
                pt: "Com tecnologia de",
                fr: "Propulsé par",
            }),
        },
        close: {
            lead: t({
                en: "Log it with",
                de: "Erfasse es in",
                es: "Regístralo en",
                pt: "Registre em",
                fr: "Notez-la en",
            }),
            line: t({
                en: "Free to start. On iPhone with iOS 18 or later, and on Android.",
                de: "Zum Start kostenlos. Auf dem iPhone ab iOS 18 und auf Android.",
                es: "Gratis para empezar. En iPhone con iOS 18 o posterior, y en Android.",
                pt: "Grátis para começar. No iPhone com iOS 18 ou posterior, e no Android.",
                fr: "Gratuit pour commencer. Sur iPhone avec iOS 18 ou version ultérieure, et sur Android.",
            }),
            rest: t({
                en: "one sentence.",
                de: "einem Satz.",
                es: "una frase.",
                pt: "uma frase.",
                fr: "une phrase.",
            }),
        },
        faq: {
            lead: t({ en: "Questions,", de: "Fragen", es: "Preguntas", pt: "Perguntas", fr: "Questions" }),
            rest: t({ en: "answered", de: "und Antworten", es: "y respuestas", pt: "e respostas", fr: "et réponses" }),
        },
        hero: {
            proofLink: t({
                en: "{{entries}} entries logged in the last 7 days",
                de: "{{entries}} Einträge in den letzten 7 Tagen",
                es: "{{entries}} registros en los últimos 7 días",
                pt: "{{entries}} lançamentos nos últimos 7 dias",
                fr: "{{entries}} opérations saisies ces 7 derniers jours",
            }),
            proofRating: t({
                en: "{{rating}} on the US App Store",
                de: "{{rating}} im US-App-Store",
                es: "{{rating}} en la App Store de EE. UU.",
                pt: "{{rating}} na App Store dos EUA",
                fr: "{{rating}} sur l'App Store américain",
            }),
        },
        pricing: {
            cadence: {
                label: t({
                    en: "Billing for Pro",
                    de: "Abrechnung für Pro",
                    es: "Facturación de Pro",
                    pt: "Cobrança do Pro",
                    fr: "Facturation de Pro",
                }),
                month: t({ en: "Monthly", de: "Monatlich", es: "Mensual", pt: "Mensal", fr: "Mensuel" }),
                year: t({ en: "Yearly", de: "Jährlich", es: "Anual", pt: "Anual", fr: "Annuel" }),
            },
            free: t({ en: "Free", de: "Kostenlos", es: "Gratis", pt: "Grátis", fr: "Gratuit" }),
            freeUnit: t({
                en: "No ads, no card",
                de: "Ohne Werbung, ohne Karte",
                es: "Sin anuncios ni tarjeta",
                pt: "Sem anúncios nem cartão",
                fr: "Sans publicité ni carte",
            }),
            yearUnit: t({
                en: "a year",
                de: "im Jahr",
                es: "al año",
                pt: "por ano",
                fr: "par an",
            }),
        },
        source: {
            caption: t({
                en: "The Share analytics switch, as it ships. Turn it off and this phone stops sending usage analytics and crash reports.",
                de: "Der Schalter Analysedaten teilen, so wie er ausgeliefert wird. Schalte ihn aus, und dieses Telefon sendet keine Nutzungsdaten und Absturzberichte mehr.",
                es: "El interruptor Compartir analíticas, tal como se publica. Apágalo y este teléfono deja de enviar analíticas de uso y reportes de errores.",
                pt: "A chave Compartilhar análises, como ela é publicada. Desligue e este celular para de enviar análises de uso e relatórios de falhas.",
                fr: "L'option Partager les données d'analyse, telle qu'elle est publiée. Désactivez-la et ce téléphone n'envoie plus de statistiques d'utilisation ni de rapports de plantage.",
            }),
            code: t({
                en: "Read the code",
                de: "Code lesen",
                es: "Leer el código",
                pt: "Ler o código",
                fr: "Lire le code",
            }),
            lead: t({
                en: "Don't take our word.",
                de: "Glaub uns nicht einfach.",
                es: "No tienes que creernos.",
                pt: "Não precisa acreditar na gente.",
                fr: "Ne nous croyez pas sur parole.",
            }),
            license: t({ en: "License", de: "Lizenz", es: "Licencia", pt: "Licença", fr: "Licence" }),
            merged: t({
                en: "PRs merged",
                de: "PRs gemergt",
                es: "PRs integrados",
                pt: "PRs integrados",
                fr: "PRs fusionnées",
            }),
            mergedCount: t({
                en: "{{count}} this month",
                de: "{{count}} diesen Monat",
                es: "{{count}} este mes",
                pt: "{{count}} este mês",
                fr: "{{count}} ce mois-ci",
            }),
            numbers: t({
                en: "See the numbers",
                de: "Zu den Zahlen",
                es: "Ver los números",
                pt: "Ver os números",
                fr: "Voir les chiffres",
            }),
            public: t({ en: "Public", de: "Öffentlich", es: "Público", pt: "Público", fr: "Public" }),
            publicParts: t({
                en: "App, server, and site",
                de: "App, Server und Website",
                es: "App, servidor y sitio web",
                pt: "App, servidor e site",
                fr: "App, serveur et site",
            }),
            rest: t({
                en: "Read the code.",
                de: "Lies den Code.",
                es: "Lee el código.",
                pt: "Leia o código.",
                fr: "Lisez le code.",
            }),
            text: t({
                en: "Outlayr is open source. The app, its server, and the numbers on this site are public, so you can check what happens to every entry you log.",
                de: "Outlayr ist Open Source. Die App, ihr Server und die Zahlen auf dieser Website sind öffentlich, damit du prüfen kannst, was mit jedem Eintrag passiert.",
                es: "Outlayr es de código abierto. La app, su servidor y los números de este sitio son públicos, así que puedes revisar qué pasa con cada registro que haces.",
                pt: "O Outlayr é de código aberto. O app, o servidor e os números deste site são públicos, então você pode conferir o que acontece com cada lançamento.",
                fr: "Outlayr est open source. L'app, son serveur et les chiffres de ce site sont publics : vous pouvez vérifier ce qu'il advient de chaque opération saisie.",
            }),
        },
    },
    key: "horizon",
} satisfies Dictionary;

export default horizon;

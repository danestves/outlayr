import { t } from "intlayer";
import type { Dictionary } from "intlayer";

const landingPricing = {
    content: {
        pricing: {
            included: [
                t({
                    en: "Logging by sentence, voice and receipt",
                    de: "Erfassen per Satz, Sprache und Beleg",
                    es: "Registro con frase, voz y recibo",
                    pt: "Registro por frase, voz e recibo",
                    fr: "Saisie par phrase, voix et ticket",
                }),
                t({
                    en: "Budgets and savings goals",
                    de: "Budgets und Sparziele",
                    es: "Presupuestos y metas de ahorro",
                    pt: "Orçamentos e metas de economia",
                    fr: "Budgets et objectifs d'épargne",
                }),
                t({
                    en: "Weekly insights",
                    de: "Wöchentliche Auswertungen",
                    es: "Estadísticas semanales",
                    pt: "Estatísticas semanais",
                    fr: "Analyses hebdomadaires",
                }),
                t({
                    en: "Subscriptions and reminders",
                    de: "Abos und Erinnerungen",
                    es: "Suscripciones y recordatorios",
                    pt: "Assinaturas e lembretes",
                    fr: "Abonnements et rappels",
                }),
                t({
                    en: "Widgets on iPhone and Android",
                    de: "Widgets auf iPhone und Android",
                    es: "Widgets en iPhone y Android",
                    pt: "Widgets no iPhone e no Android",
                    fr: "Widgets sur iPhone et Android",
                }),
                t({
                    en: "No ads, ever",
                    de: "Niemals Werbung",
                    es: "Sin anuncios, nunca",
                    pt: "Sem anúncios, nunca",
                    fr: "Jamais de publicité",
                }),
            ],
            lead: t({
                en: "Free to use.",
                de: "Kostenlos nutzen.",
                es: "Úsala gratis.",
                pt: "Use grátis.",
                fr: "Gratuite à l'usage.",
            }),
            line: t({
                en: "Logging, budgets, goals, insights, subscriptions and widgets are free. Pro raises the limits and keeps your devices in sync.",
                de: "Erfassen, Budgets, Ziele, Auswertungen, Abos und Widgets sind kostenlos. Pro hebt die Limits an und hält deine Geräte synchron.",
                es: "Registrar, presupuestos, metas, estadísticas, suscripciones y widgets son gratis. Pro sube los límites y mantiene tus dispositivos sincronizados.",
                pt: "Registrar, orçamentos, metas, estatísticas, assinaturas e widgets são grátis. O Pro aumenta os limites e mantém seus dispositivos sincronizados.",
                fr: "La saisie, les budgets, les objectifs, les analyses, les abonnements et les widgets sont gratuits. Pro relève les limites et synchronise vos appareils.",
            }),
            rest: t({
                en: "Pro if you want more.",
                de: "Pro, wenn du mehr willst.",
                es: "Pro si quieres más.",
                pt: "Pro se quiser mais.",
                fr: "Pro si vous voulez plus.",
            }),
        },
        source: {
            lead: t({
                en: "Don't take our word for it.",
                de: "Verlass dich nicht auf unser Wort.",
                es: "No te fíes de nuestra palabra.",
                pt: "Não confie só na nossa palavra.",
                fr: "Ne nous croyez pas sur parole.",
            }),
        },
    },
    key: "landingPricing",
} satisfies Dictionary;

export default landingPricing;

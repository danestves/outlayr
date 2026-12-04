import { insert, t } from "intlayer";
import type { Dictionary } from "intlayer";

const same = (text: string) => t({ en: text, de: text, es: text, pt: text, fr: text });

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
            eyebrow: same("Outlayr Pro"),
            title: t({
                en: "Everything, no limits.",
                de: "Alles, ohne Grenzen.",
                es: "Todo, sin límites.",
                pt: "Tudo, sem limites.",
                fr: "Tout, sans limites.",
            }),
            free: t({ en: "Free", de: "Kostenlos", es: "Gratis", pt: "Grátis", fr: "Gratuit" }),
            freeNote: t({
                en: "Free forever, no card. Pro when you need it.",
                de: "Für immer kostenlos, ohne Karte. Pro, wenn du es brauchst.",
                es: "Gratis para siempre, sin tarjeta. Pro cuando lo necesites.",
                pt: "Grátis para sempre, sem cartão. Pro quando precisar.",
                fr: "Gratuit pour toujours, sans carte. Pro quand vous en avez besoin.",
            }),
            annual: t({ en: "Annual", de: "Jährlich", es: "Anual", pt: "Anual", fr: "Annuel" }),
            monthly: t({ en: "Monthly", de: "Monatlich", es: "Mensual", pt: "Mensal", fr: "Mensuel" }),
            saveLine: insert(
                t({
                    en: "Save {{n}}% · {{price}}",
                    de: "{{n}} % sparen · {{price}}",
                    es: "Ahorra {{n}}% · {{price}}",
                    pt: "Economize {{n}}% · {{price}}",
                    fr: "Économisez {{n}} % · {{price}}",
                })
            ),
            perMonthUnit: t({ en: "/ month", de: "/ Monat", es: "/ mes", pt: "/ mês", fr: "/ mois" }),
            perYearUnit: t({ en: "/ year", de: "/ Jahr", es: "/ año", pt: "/ ano", fr: "/ an" }),
            localNote: t({
                en: "Prices in dollars. If your country has a local price, you'll see it here.",
                de: "Preise in Dollar. Hat dein Land einen lokalen Preis, siehst du ihn hier.",
                es: "Precios en dólares. Si tu país tiene precio local, lo verás aquí.",
                pt: "Preços em dólares. Se o seu país tem preço local, você o verá aqui.",
                fr: "Prix en dollars. Si votre pays a un prix local, vous le verrez ici.",
            }),
            localCountry: insert(
                t({
                    en: "Price for {{country}}. The same you pay in the App Store and Google Play.",
                    de: "Preis für {{country}}. Derselbe wie im App Store und bei Google Play.",
                    es: "Precio para {{country}}. Lo mismo que pagas en la App Store y Google Play.",
                    pt: "Preço para {{country}}. O mesmo que você paga na App Store e no Google Play.",
                    fr: "Prix pour {{country}}. Le même que dans l'App Store et sur Google Play.",
                })
            ),
            plan: t({ en: "Plan", de: "Tarif", es: "Plan", pt: "Plano", fr: "Formule" }),
            rows: [
                {
                    title: t({
                        en: "On every phone",
                        de: "Auf jedem Handy",
                        es: "En todos tus teléfonos",
                        pt: "Em todos os celulares",
                        fr: "Sur chaque téléphone",
                    }),
                    detail: t({
                        en: "Sign in anywhere and it's all there",
                        de: "Melde dich überall an, alles ist da",
                        es: "Inicia sesión donde sea y todo está ahí",
                        pt: "Entre em qualquer lugar e está tudo lá",
                        fr: "Connectez-vous partout, tout est là",
                    }),
                },
                {
                    title: t({
                        en: "Unlimited auto-log",
                        de: "Unbegrenzt automatisch erfassen",
                        es: "Registro automático sin límite",
                        pt: "Registro automático ilimitado",
                        fr: "Saisie auto illimitée",
                    }),
                    detail: t({
                        en: "Every bank alert becomes an entry",
                        de: "Jede Bank-Mitteilung wird ein Eintrag",
                        es: "Cada alerta del banco es un movimiento",
                        pt: "Cada alerta do banco vira um lançamento",
                        fr: "Chaque alerte bancaire devient une ligne",
                    }),
                },
                {
                    title: t({
                        en: "Unlimited captures",
                        de: "Unbegrenzt Belege erfassen",
                        es: "Capturas sin límite",
                        pt: "Capturas ilimitadas",
                        fr: "Captures illimitées",
                    }),
                    detail: t({
                        en: "Snap a receipt or just say it",
                        de: "Beleg scannen oder einfach sagen",
                        es: "Escanea un recibo o solo dilo",
                        pt: "Escaneie um recibo ou só fale",
                        fr: "Scannez un ticket ou dites-le",
                    }),
                },
                {
                    title: t({
                        en: "Every account, person and currency",
                        de: "Jedes Konto, jede Person, jede Währung",
                        es: "Cada cuenta, persona y moneda",
                        pt: "Cada conta, pessoa e moeda",
                        fr: "Chaque compte, personne et devise",
                    }),
                    detail: t({
                        en: "One total, whatever you spend in",
                        de: "Eine Summe, egal in welcher Währung du zahlst",
                        es: "Un total, gastes en lo que gastes",
                        pt: "Um total, gaste no que gastar",
                        fr: "Un total, quelle que soit la devise",
                    }),
                },
            ],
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

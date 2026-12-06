import { insert, t } from "intlayer";
import type { Dictionary } from "intlayer";

const same = (text: string) => t({ en: text, de: text, es: text, pt: text, fr: text });

const landingPricing = {
    content: {
        pricing: {
            annual: t({ en: "Annual", de: "Jährlich", es: "Anual", pt: "Anual", fr: "Annuel" }),
            bankingLine: insert(
                t({
                    en: "Pro + Banking adds {{price}} a month, for banks in the US and Canada.",
                    de: "Pro + Banking kostet {{price}} im Monat, für Banken in den USA und Kanada.",
                    es: "Pro + Banca suma {{price}} al mes, para bancos de EE. UU. y Canadá.",
                    pt: "Pro + Banking adiciona {{price}} por mês, para bancos dos EUA e do Canadá.",
                    fr: "Pro + Banking ajoute {{price}} par mois, pour les banques aux États-Unis et au Canada.",
                })
            ),
            cadence: t({
                en: "Pro billing",
                de: "Pro-Abrechnung",
                es: "Facturación de Pro",
                pt: "Cobrança do Pro",
                fr: "Facturation de Pro",
            }),
            discount: t({
                en: "Annual discount",
                de: "Jahresrabatt",
                es: "Descuento anual",
                pt: "Desconto anual",
                fr: "Remise annuelle",
            }),
            eyebrow: same("Outlayr Pro"),
            freeLine: insert(
                t({
                    en: "Free includes {{captures}} payment notifications, voice entries or receipt scans a month, {{accounts}} accounts and {{budgets}} category budgets.",
                    de: "Kostenlos sind {{captures}} Zahlungsbenachrichtigungen, Spracheingaben oder Belegscans im Monat, {{accounts}} Konten und {{budgets}} Kategorie-Budgets.",
                    es: "El plan gratis incluye {{captures}} notificaciones de pago, notas de voz o recibos al mes, {{accounts}} cuentas y {{budgets}} presupuestos por categoría.",
                    pt: "O plano grátis inclui {{captures}} notificações de pagamento, notas de voz ou recibos por mês, {{accounts}} contas e {{budgets}} orçamentos por categoria.",
                    fr: "La formule gratuite comprend {{captures}} notifications de paiement, saisies vocales ou scans de tickets par mois, {{accounts}} comptes et {{budgets}} budgets par catégorie.",
                })
            ),
            lead: t({
                en: "Free to start.",
                de: "Kostenlos starten.",
                es: "Gratis para empezar.",
                pt: "Grátis para começar.",
                fr: "Gratuit pour commencer.",
            }),
            localCountry: insert(
                t({
                    en: "Price for {{country}}. The same price you pay in the App Store and Google Play.",
                    de: "Preis für {{country}}. Derselbe wie im App Store und bei Google Play.",
                    es: "Precio para {{country}}. Lo mismo que pagas en la App Store y Google Play.",
                    pt: "Preço para {{country}}. O mesmo que você paga na App Store e no Google Play.",
                    fr: "Prix pour {{country}}. Le même que dans l'App Store et sur Google Play.",
                })
            ),
            localNote: t({
                en: "Prices in dollars. If your country has a local price, you'll see it here.",
                de: "Preise in Dollar. Hat dein Land einen lokalen Preis, siehst du ihn hier.",
                es: "Precios en dólares. Si tu país tiene precio local, lo verás aquí.",
                pt: "Preços em dólares. Se o seu país tem preço local, você o verá aqui.",
                fr: "Prix en dollars. Si votre pays a un prix local, vous le verrez ici.",
            }),
            monthly: t({ en: "Monthly", de: "Monatlich", es: "Mensual", pt: "Mensal", fr: "Mensuel" }),
            perYearUnit: t({ en: "/ year", de: "/ Jahr", es: "/ año", pt: "/ ano", fr: "/ an" }),
            receiptFallback: t({
                en: "US dollars · same as App Store and Google Play",
                de: "US-Dollar · derselbe wie im App Store und bei Google Play",
                es: "Dólares · el mismo que en App Store y Google Play",
                pt: "Dólares · o mesmo da App Store e do Google Play",
                fr: "Dollars · le même que dans l'App Store et sur Google Play",
            }),
            receiptFooter: insert(
                t({
                    en: "Price for {{country}} · same as App Store and Google Play",
                    de: "Preis für {{country}} · derselbe wie im App Store und bei Google Play",
                    es: "Precio para {{country}} · el mismo que en App Store y Google Play",
                    pt: "Preço para {{country}} · o mesmo da App Store e do Google Play",
                    fr: "Prix pour {{country}} · le même que dans l'App Store et sur Google Play",
                })
            ),
            rest: t({
                en: "Pro for everything.",
                de: "Pro für alles.",
                es: "Pro para todo.",
                pt: "Pro para tudo.",
                fr: "Pro pour tout.",
            }),
            save: insert(
                t({
                    en: "−{{n}}%",
                    de: "−{{n}} %",
                    es: "−{{n}} %",
                    pt: "−{{n}} %",
                    fr: "−{{n}} %",
                })
            ),
            total: t({
                en: "Total a month",
                de: "Summe pro Monat",
                es: "Total al mes",
                pt: "Total por mês",
                fr: "Total par mois",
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

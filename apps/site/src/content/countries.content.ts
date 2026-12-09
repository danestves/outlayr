import { insert, t } from "intlayer";
import type { Dictionary } from "intlayer";

const countries = {
    content: {
        calculator: t({ en: "Convert an amount", es: "Calcular un monto" }),
        faqHeading: t({ en: "Questions", es: "Preguntas" }),
        hub: {
            columns: {
                country: t({ en: "Country", es: "País" }),
                currencies: t({ en: "Currencies", es: "Monedas" }),
                installments: t({ en: "Installments", es: "Cuotas" }),
                rates: t({ en: "Rate", es: "Tasa" }),
            },
            lead: t({
                en: "Outlayr works anywhere, in 165 currencies. These pages cover what changes from one country to the next: the rates people actually pay, the installment apps, and the accounts they use.",
                es: "Outlayr funciona en cualquier país, con 165 monedas. Estas páginas cubren lo que cambia de un país a otro: las tasas que de verdad se pagan, las apps de cuotas y las cuentas que se usan.",
            }),
            meta: {
                description: t({
                    en: "Outlayr for Venezuela, Mexico, Argentina, and Colombia: local rates, installment apps, and accounts. Free expense tracker for iPhone and Android.",
                    es: "Outlayr en Venezuela, México, Argentina y Colombia: tasas locales, apps de cuotas y cuentas. App gratis para controlar gastos en iPhone y Android.",
                }),
                title: t({
                    en: "Expense Tracker by Country · Outlayr",
                    es: "App para controlar gastos por país · Outlayr",
                }),
            },
            name: t({ en: "Countries", es: "Países" }),
            title: t({ en: "Outlayr in your country", es: "Outlayr en tu país" }),
        },
        linksHeading: t({ en: "Tools and guides", es: "Herramientas y guías" }),
        prices: {
            heading: insert(t({ en: "Prices in {{country}}", es: "Precios en {{country}}" })),
            monthly: t({ en: "Monthly", es: "Al mes" }),
            note: t({
                en: "Free to start, with no ads on any plan. Pro + Banking links banks in the US and Canada. Your app store shows the final price before you buy.",
                es: "Gratis para empezar, sin anuncios en ningún plan. Pro + Banking vincula bancos de EE. UU. y Canadá. Tu tienda de apps te muestra el precio final antes de comprar.",
            }),
            plan: t({ en: "Plan", es: "Plan" }),
            yearly: t({ en: "Yearly", es: "Al año" }),
        },
        ratesHeading: t({ en: "Today's rates", es: "Tasas de hoy" }),
    },
    key: "countries",
} satisfies Dictionary;

export default countries;

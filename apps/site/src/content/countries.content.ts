import { t } from "intlayer";
import type { Dictionary } from "intlayer";

import type { PageRef } from "@/lib/site";

const countries = {
    content: {
        calculator: t({ en: "Convert an amount", es: "Calcular un monto" }),
        country: t({ en: "Venezuela", es: "Venezuela" }),
        faqHeading: t({ en: "Questions", es: "Preguntas" }),
        linksHeading: t({ en: "Tools and guides", es: "Herramientas y guías" }),
        pages: {
            venezuela: {
                facts: [
                    {
                        label: t({ en: "Currencies", es: "Monedas" }),
                        text: t({
                            en: "Dollars, bolívares, and euros side by side, 165 in all",
                            es: "Dólares, bolívares y euros juntos, 165 en total",
                        }),
                    },
                    {
                        label: t({ en: "Bolívar rates", es: "Tasas en bolívares" }),
                        text: t({
                            en: "USD (BCV), EUR (BCV), or My rate",
                            es: "USD (BCV), EUR (BCV) o Mi tasa",
                        }),
                    },
                    {
                        label: t({ en: "Installments", es: "Cuotas" }),
                        text: t({
                            en: "Cashea and other buy now, pay later apps, with a reminder the day before each one",
                            es: "Cashea y otras apps de compra en cuotas, con un aviso el día antes de cada una",
                        }),
                    },
                    {
                        label: t({ en: "Bank link", es: "Conexión al banco" }),
                        text: t({
                            en: "None with Venezuelan banks. You log each purchase yourself",
                            es: "Ninguna con bancos venezolanos. Registras tú cada compra",
                        }),
                    },
                    {
                        label: t({ en: "Account", es: "Cuenta" }),
                        text: t({
                            en: "Not needed to log and budget",
                            es: "No hace falta para registrar y presupuestar",
                        }),
                    },
                    {
                        label: t({ en: "Price", es: "Precio" }),
                        text: t({
                            en: "Free to start, open source, on iPhone and Android",
                            es: "Gratis para empezar, de código abierto, en iPhone y Android",
                        }),
                    },
                ],
                faq: [
                    {
                        answer: t({
                            en: "Outlayr is an open source app for iPhone and Android that logs each purchase in the currency you paid, dollars or bolívares, and adds everything up in your main currency. You fill it in with a sentence, your voice, or a receipt, and it is free to start.",
                            es: "Outlayr es una app de código abierto para iPhone y Android que registra cada compra en la moneda en que pagaste, dólares o bolívares, y suma todo en tu moneda principal. La llenas con una frase, con tu voz o con un recibo, y es gratis para empezar.",
                        }),
                        question: t({
                            en: "Which app tracks expenses in dollars and bolívares?",
                            es: "¿Qué app sirve para controlar gastos en dólares y bolívares?",
                        }),
                    },
                    {
                        answer: t({
                            en: "Yes. For a purchase in bolívares you can pick USD (BCV) or EUR (BCV), the rates the Banco Central de Venezuela publishes, which Outlayr gets through Cotizave. The BCV publishes one rate per business day.",
                            es: "Sí. Para una compra en bolívares puedes elegir USD (BCV) o EUR (BCV), las tasas que publica el Banco Central de Venezuela y que Outlayr toma de Cotizave. El BCV publica una tasa por día hábil.",
                        }),
                        question: t({
                            en: "Does Outlayr use the BCV rate?",
                            es: "¿Outlayr usa la tasa del BCV?",
                        }),
                    },
                    {
                        answer: t({
                            en: "Yes. Choose My rate and type the rate you actually got. You can also tap the dollar amount and type what you paid in dollars, and Outlayr works out the rate from the two amounts. The rate stays with the entry, so what you already logged does not change when the rate moves.",
                            es: "Sí. Elige Mi tasa y escribe la que te dieron. También puedes tocar el monto en dólares y escribir lo que pagaste en dólares, y Outlayr calcula la tasa a partir de los dos montos. La tasa se queda con el registro, así que lo que ya registraste no cambia cuando la tasa se mueve.",
                        }),
                        question: t({
                            en: "What if I paid at a different rate?",
                            es: "¿Y si pagué a otra tasa?",
                        }),
                    },
                    {
                        answer: t({
                            en: "Yes. Outlayr tracks purchases in installments from apps such as Cashea: the upfront payment, each installment, and any late fees, with a reminder the day before each one is due. Outlayr is not affiliated with Cashea, and paying still happens in the Cashea app.",
                            es: "Sí. Outlayr lleva las compras en cuotas de apps como Cashea: la inicial, cada cuota y los recargos por atraso, con un aviso el día antes de cada pago. Outlayr no está afiliada a Cashea, y el pago se sigue haciendo en la app de Cashea.",
                        }),
                        question: t({
                            en: "Can I track my Cashea installments?",
                            es: "¿Puedo llevar mis cuotas de Cashea?",
                        }),
                    },
                    {
                        answer: t({
                            en: "No. Outlayr doesn't connect to Venezuelan banks, and it works without an account. Voice entry, receipt scans, and merchant suggestions need one or Pro, and sync across devices needs both.",
                            es: "No. Outlayr no se conecta a bancos venezolanos, y funciona sin cuenta. Dictar registros, escanear recibos y las sugerencias de comercios necesitan una cuenta o Pro, y sincronizar entre dispositivos necesita las dos cosas.",
                        }),
                        question: t({
                            en: "Do I need to link my bank or sign up?",
                            es: "¿Tengo que conectar mi banco o crear una cuenta?",
                        }),
                    },
                    {
                        answer: t({
                            en: "Typing an entry works with no signal, because entries save on your phone first. Voice entry and receipt scanning need a connection. If there is no rate yet for the day of an entry, Outlayr says so, and the entry counts in dollars once it has one.",
                            es: "Escribir un registro funciona sin señal, porque los registros se guardan primero en tu celular. La voz y el escaneo de recibos necesitan conexión. Si todavía no hay tasa para el día de un registro, Outlayr te lo dice, y el registro suma en dólares cuando tenga una.",
                        }),
                        question: t({
                            en: "Does it work without internet?",
                            es: "¿Funciona sin internet?",
                        }),
                    },
                    {
                        answer: t({
                            en: "Yes. Logging in any currency, budgets, goals, insights, and subscriptions are free. The free plan holds accounts in 2 currencies, and Outlayr Pro allows any number.",
                            es: "Sí. Registrar en cualquier moneda, los presupuestos, las metas, las estadísticas y las suscripciones son gratis. El plan gratis permite cuentas en 2 monedas, y Outlayr Pro permite las que quieras.",
                        }),
                        question: t({
                            en: "Is it free?",
                            es: "¿Es gratis?",
                        }),
                    },
                ],
                lead: t({
                    en: "Outlayr is an expense tracker for Venezuela that keeps dollars and bolívares in one place. Log each purchase in the currency you paid, pick the BCV rate or type the one you got, and read every total in your main currency.",
                    es: "Outlayr es una app para controlar gastos en Venezuela que junta dólares y bolívares en un solo lugar. Registra cada compra en la moneda en que pagaste, elige la tasa del BCV o escribe la que te dieron, y lee todos los totales en tu moneda principal.",
                }),
                links: [
                    "/tools/dolar-bcv-hoy",
                    "/guides/how-to-pay-cashea",
                    "/guides/best-expense-tracker-apps-latin-america",
                    "/guides/multi-currency-expense-tracker",
                ] satisfies PageRef[],
                meta: {
                    description: t({
                        en: "Track spending in Venezuela in dollars and bolívares. Use the BCV rate or your own and keep Cashea installments. Free to start.",
                        es: "Controla tus gastos en Venezuela en dólares y bolívares. Usa la tasa del BCV o la tuya y lleva tus cuotas de Cashea. Gratis.",
                    }),
                    title: t({
                        en: "Expense Tracker for Venezuela: Dollars and Bolívares · Outlayr",
                        es: "App para controlar gastos en Venezuela: dólares y bolívares · Outlayr",
                    }),
                },
                sections: [
                    {
                        body: [
                            t({
                                en: "Log each purchase in the currency you paid. A dollar card, a bolívar bank account, and cash each keep their own balance, and every total, budget, and chart reads in your main currency, which can be the dollar.",
                                es: "Registra cada compra en la moneda en que pagaste. Una tarjeta en dólares, una cuenta de banco en bolívares y el efectivo tienen cada uno su propio saldo, y todos los totales, presupuestos y gráficos se leen en tu moneda principal, que puede ser el dólar.",
                            }),
                            t({
                                en: "Changing dollars into bolívares between your own accounts is a transfer, not spending.",
                                es: "Cambiar dólares a bolívares entre tus propias cuentas es una transferencia, no un gasto.",
                            }),
                        ],
                        id: "two-currencies",
                        title: t({
                            en: "Dollars and bolívares in one ledger",
                            es: "Dólares y bolívares en un solo registro",
                        }),
                    },
                    {
                        body: [
                            t({
                                en: "For a purchase in bolívares, Outlayr offers USD (BCV) and EUR (BCV), both from the rates the Banco Central de Venezuela publishes. The rate is the one from the day of the purchase, and it stays with the entry.",
                                es: "Para una compra en bolívares, Outlayr te ofrece USD (BCV) y EUR (BCV), las dos de las tasas que publica el Banco Central de Venezuela. La tasa es la del día de la compra, y se queda con el registro.",
                            }),
                            t({
                                en: "If a shop priced something in dollars and charged you in bolívares, log the bolívar amount, tap the dollar amount, and type the dollar price. The rate comes out of the two. To see today's BCV rate and convert an amount, use the BCV dollar calculator.",
                                es: "Si una tienda puso el precio en dólares y te cobró en bolívares, registra el monto en bolívares, toca el monto en dólares y escribe el precio en dólares. La tasa sale de los dos. Para ver la tasa del BCV de hoy y convertir un monto, usa la calculadora del dólar BCV.",
                            }),
                        ],
                        id: "rates",
                        title: t({ en: "The BCV rate, or the one you got", es: "La tasa del BCV, o la que te dieron" }),
                    },
                    {
                        body: [
                            t({
                                en: "Log a Pago Móvil payment in the bolívar account it came from, cash in its own account, and the dollar card in its own. Each keeps its own balance.",
                                es: "Registra el Pago Móvil en la cuenta en bolívares de donde salió, el efectivo en su propia cuenta y la tarjeta en dólares en la suya. Cada una lleva su propio saldo.",
                            }),
                        ],
                        id: "payments",
                        title: t({ en: "Pago Móvil, cash, and cards", es: "Pago Móvil, efectivo y tarjeta" }),
                    },
                    {
                        body: [
                            t({
                                en: "Buying in installments adds a payment every 14 days that is easy to lose track of. Outlayr keeps the upfront payment, each installment, and any late fee next to the rest of your spending, with a reminder the day before each one is due.",
                                es: "Comprar en cuotas agrega un pago cada 14 días que es fácil de perder de vista. Outlayr guarda la inicial, cada cuota y los recargos por atraso junto al resto de tus gastos, con un aviso el día antes de cada pago.",
                            }),
                            t({
                                en: "For an order already in progress, take a screenshot of its payment plan and Outlayr fills in each payment and what is already paid. The free plan holds 2 installment apps.",
                                es: "Para una compra que ya va por la mitad, toma una captura de su plan de pagos y Outlayr llena cada cuota y lo que ya pagaste. El plan gratis permite 2 apps de cuotas.",
                            }),
                        ],
                        id: "installments",
                        title: t({ en: "Installments, like Cashea", es: "Compras en cuotas, como Cashea" }),
                    },
                    {
                        body: [
                            t({
                                en: "Outlayr doesn't connect to Venezuelan banks, so nothing is pulled from your account. Your ledger is stored on your phone, and without an account or Pro your entries, amounts, and notes never leave it.",
                                es: "Outlayr no se conecta a bancos venezolanos, así que no se trae nada de tu cuenta. Tu registro se guarda en tu celular, y sin una cuenta ni Pro tus registros, montos y notas nunca salen de él.",
                            }),
                        ],
                        id: "privacy",
                        title: t({ en: "No bank link, no sign-up", es: "Sin banco conectado y sin cuenta" }),
                    },
                ],
                title: t({
                    en: "Track expenses in Venezuela, in dollars and bolívares",
                    es: "Controla tus gastos en Venezuela, en dólares y bolívares",
                }),
            },
        },
        ratesHeading: t({ en: "Today's rates", es: "Tasas de hoy" }),
    },
    key: "countries",
} satisfies Dictionary;

export default countries;

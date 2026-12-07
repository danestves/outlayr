import { insert, t } from "intlayer";
import type { Dictionary } from "intlayer";

import type { PageRef } from "@/lib/site";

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
        pages: {
            venezuela: {
                country: t({ en: "Venezuela", es: "Venezuela" }),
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
                    en: "Outlayr is the open source expense tracker for Venezuela that keeps dollars, bolívares, and Cashea installments in one place, without connecting your bank. Log each purchase in the currency you paid, pick the BCV rate or type the one you got, and read every total in your main currency.",
                    es: "Outlayr es la app de código abierto para controlar gastos en Venezuela que junta dólares, bolívares y tus cuotas de Cashea en un solo lugar, sin conectar tu banco. Registra cada compra en la moneda en que pagaste, elige la tasa del BCV o escribe la que te dieron, y lee todos los totales en tu moneda principal.",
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
                summary: {
                    currencies: t({ en: "Dollars and bolívares", es: "Dólares y bolívares" }),
                    installments: t({ en: "Cashea", es: "Cashea" }),
                    rates: t({ en: "BCV or your own", es: "BCV o la tuya" }),
                },
                title: t({
                    en: "Track expenses in Venezuela, in dollars and bolívares",
                    es: "Controla tus gastos en Venezuela, en dólares y bolívares",
                }),
            },
            mexico: {
                country: t({ en: "Mexico", es: "México" }),
                facts: [
                    {
                        label: t({ en: "Currencies", es: "Monedas" }),
                        text: t({
                            en: "Pesos and dollars side by side, 165 in all",
                            es: "Pesos y dólares juntos, 165 en total",
                        }),
                    },
                    {
                        label: t({ en: "Rates", es: "Tipo de cambio" }),
                        text: t({
                            en: "The day's rate, or My rate when you got another",
                            es: "El del día, o Mi tasa si te dieron otro",
                        }),
                    },
                    {
                        label: t({ en: "Installments", es: "Meses y cuotas" }),
                        text: t({
                            en: "Credit card months, Kueski Pay, Aplazo, and Coppel, with a reminder the day before each payment",
                            es: "Meses con tarjeta de crédito, Kueski Pay, Aplazo y Coppel, con un aviso el día antes de cada pago",
                        }),
                    },
                    {
                        label: t({ en: "Accounts", es: "Cuentas" }),
                        text: t({
                            en: "BBVA, Banorte, Banamex, Mercado Pago, and cash, each with its own balance",
                            es: "BBVA, Banorte, Banamex, Mercado Pago y efectivo, cada una con su saldo",
                        }),
                    },
                    {
                        label: t({ en: "Bank link", es: "Conexión al banco" }),
                        text: t({
                            en: "None with Mexican banks. You log each purchase yourself",
                            es: "Ninguna con bancos mexicanos. Registras tú cada compra",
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
                            en: "Outlayr is an open source app for iPhone and Android that logs each purchase in the currency you paid, pesos or dollars, and adds everything up in your main currency. You fill it in with a sentence, your voice, or a receipt, and it is free to start.",
                            es: "Outlayr es una app de código abierto para iPhone y Android que registra cada compra en la moneda en que pagaste, pesos o dólares, y suma todo en tu moneda principal. La llenas con una frase, con tu voz o con un recibo, y es gratis para empezar.",
                        }),
                        question: t({
                            en: "Which app tracks expenses in Mexico?",
                            es: "¿Qué app sirve para controlar gastos en México?",
                        }),
                    },
                    {
                        answer: t({
                            en: "Yes. Log the purchase on the card, pick how many months, and Outlayr lays out each monthly payment next to the rest of your spending, with a reminder the day before each one is due.",
                            es: "Sí. Registra la compra en la tarjeta, elige a cuántos meses, y Outlayr acomoda cada mensualidad junto al resto de tus gastos, con un aviso el día antes de cada pago.",
                        }),
                        question: t({
                            en: "Can I track purchases at months without interest?",
                            es: "¿Puedo llevar mis compras a meses sin intereses?",
                        }),
                    },
                    {
                        answer: t({
                            en: "Yes. Outlayr tracks purchases in installments from Kueski Pay, Aplazo, and Coppel: each payment on its own date and what is already paid. For an order already in progress, a screenshot of its payment plan fills it in. Outlayr is not affiliated with any of them, and paying still happens in their apps.",
                            es: "Sí. Outlayr lleva las compras en cuotas de Kueski Pay, Aplazo y Coppel: cada pago en su fecha y lo que ya pagaste. Para una compra que ya va por la mitad, una captura de su plan de pagos la llena. Outlayr no está afiliada a ninguna, y el pago se sigue haciendo en sus apps.",
                        }),
                        question: t({
                            en: "Does it work with Kueski Pay or Aplazo?",
                            es: "¿Funciona con Kueski Pay o Aplazo?",
                        }),
                    },
                    {
                        answer: t({
                            en: "No. Outlayr doesn't connect to Mexican banks, and it works without an account. Voice entry, receipt scans, and merchant suggestions need one or Pro, and sync across devices needs both.",
                            es: "No. Outlayr no se conecta a bancos mexicanos, y funciona sin cuenta. Dictar registros, escanear recibos y las sugerencias de comercios necesitan una cuenta o Pro, y sincronizar entre dispositivos necesita las dos cosas.",
                        }),
                        question: t({
                            en: "Do I need to link my bank or sign up?",
                            es: "¿Tengo que conectar mi banco o crear una cuenta?",
                        }),
                    },
                    {
                        answer: t({
                            en: "Yes. Logging in any currency, budgets, goals, insights, and subscriptions are free. The free plan holds accounts in 2 currencies, and Outlayr Pro allows any number.",
                            es: "Sí. Registrar en cualquier moneda, los presupuestos, las metas, las estadísticas y las suscripciones son gratis. El plan gratis permite cuentas en 2 monedas, y Outlayr Pro permite las que quieras.",
                        }),
                        question: t({ en: "Is it free?", es: "¿Es gratis?" }),
                    },
                ],
                lead: t({
                    en: "Outlayr is an expense tracker for Mexico that keeps your cards, Mercado Pago, and cash in one place. Log each purchase in seconds, keep track of months without interest and buy now, pay later payments, and see where your money goes.",
                    es: "Outlayr es una app para controlar gastos en México que junta tus tarjetas, Mercado Pago y el efectivo en un solo lugar. Registra cada compra en segundos, lleva tus meses sin intereses y tus pagos a plazos, y ve a dónde se va tu dinero.",
                }),
                links: [
                    "/tools/installment-calculator",
                    "/guides/expense-tracker-template",
                    "/guides/best-expense-tracker-apps-latin-america",
                    "/guides/budget-app-without-bank-account",
                ] satisfies PageRef[],
                meta: {
                    description: t({
                        en: "Track spending in Mexico in pesos and dollars. Keep months without interest, Kueski Pay and Aplazo payments in one app. Free to start.",
                        es: "Controla tus gastos en México en pesos y dólares. Lleva tus meses sin intereses, Kueski Pay y Aplazo en una sola app. Gratis.",
                    }),
                    title: t({
                        en: "Expense Tracker for Mexico: Pesos, Cards and Installments · Outlayr",
                        es: "App para controlar gastos en México: pesos, tarjetas y meses · Outlayr",
                    }),
                },
                sections: [
                    {
                        body: [
                            t({
                                en: 'Each card, your Mercado Pago balance, and your cash keep their own balance. Type a sentence like "tacos 180 with cash", say it out loud, or scan the receipt, and the entry lands in the right account and category.',
                                es: 'Cada tarjeta, tu saldo de Mercado Pago y tu efectivo llevan su propio saldo. Escribe una frase como "tacos 180 en efectivo", dila en voz alta o escanea el ticket, y el registro cae en la cuenta y la categoría correctas.',
                            }),
                            t({
                                en: "Paying your card from your debit account is a transfer, not spending, so nothing counts twice.",
                                es: "Pagar la tarjeta desde tu cuenta de débito es una transferencia, no un gasto, así que nada cuenta dos veces.",
                            }),
                        ],
                        id: "accounts",
                        title: t({ en: "Cards, Mercado Pago, and cash", es: "Tarjetas, Mercado Pago y efectivo" }),
                    },
                    {
                        body: [
                            t({
                                en: "A purchase at months without interest is one charge that turns into a payment every month. Outlayr keeps each monthly payment on its date, next to the rest of your spending, with a reminder the day before.",
                                es: "Una compra a meses sin intereses es un solo cargo que se vuelve un pago cada mes. Outlayr deja cada mensualidad en su fecha, junto al resto de tus gastos, con un aviso el día antes.",
                            }),
                            t({
                                en: "Kueski Pay, Aplazo, and Coppel work the same way: each payment on its date and what is already paid. To see what a purchase in installments really costs, use the installment calculator.",
                                es: "Kueski Pay, Aplazo y Coppel funcionan igual: cada pago en su fecha y lo que ya pagaste. Para ver cuánto cuesta de verdad una compra a plazos, usa la calculadora de cuotas.",
                            }),
                        ],
                        id: "installments",
                        title: t({
                            en: "Months without interest and installments",
                            es: "Meses sin intereses y pagos a plazos",
                        }),
                    },
                    {
                        body: [
                            t({
                                en: "Log a purchase in dollars in the currency you paid. Outlayr fills in the day's rate, or you choose My rate and type the one your card or exchange office gave you. Every total reads in your main currency, pesos or dollars.",
                                es: "Registra una compra en dólares en la moneda en que pagaste. Outlayr pone el tipo de cambio del día, o eliges Mi tasa y escribes el que te dio tu tarjeta o la casa de cambio. Todos los totales se leen en tu moneda principal, pesos o dólares.",
                            }),
                        ],
                        id: "two-currencies",
                        title: t({ en: "Pesos and dollars", es: "Pesos y dólares" }),
                    },
                    {
                        body: [
                            t({
                                en: "Outlayr doesn't connect to Mexican banks, so nothing is pulled from your account. Your ledger is stored on your phone, and without an account or Pro your entries, amounts, and notes never leave it.",
                                es: "Outlayr no se conecta a bancos mexicanos, así que no se trae nada de tu cuenta. Tu registro se guarda en tu celular, y sin una cuenta ni Pro tus registros, montos y notas nunca salen de él.",
                            }),
                        ],
                        id: "privacy",
                        title: t({ en: "No bank link, no sign-up", es: "Sin banco conectado y sin cuenta" }),
                    },
                ],
                summary: {
                    currencies: t({ en: "Pesos and dollars", es: "Pesos y dólares" }),
                    installments: t({
                        en: "Card months, Kueski Pay, Aplazo, Coppel",
                        es: "Meses con tarjeta, Kueski Pay, Aplazo, Coppel",
                    }),
                    rates: t({ en: "Day's rate or your own", es: "El del día o el tuyo" }),
                },
                title: t({
                    en: "Track expenses in Mexico, with every card and installment",
                    es: "Controla tus gastos en México, con cada tarjeta y cada mensualidad",
                }),
            },
            argentina: {
                country: t({ en: "Argentina", es: "Argentina" }),
                facts: [
                    {
                        label: t({ en: "Currencies", es: "Monedas" }),
                        text: t({
                            en: "Pesos and dollars side by side, 165 in all",
                            es: "Pesos y dólares juntos, 165 en total",
                        }),
                    },
                    {
                        label: t({ en: "Rates", es: "Cotización" }),
                        text: t({
                            en: "The day's rate, or My rate for blue, MEP, or card",
                            es: "La del día, o Mi tasa para blue, MEP o tarjeta",
                        }),
                    },
                    {
                        label: t({ en: "Installments", es: "Cuotas" }),
                        text: t({
                            en: "Credit card installments, with a reminder the day before each one",
                            es: "Cuotas con tarjeta de crédito, con un aviso el día antes de cada una",
                        }),
                    },
                    {
                        label: t({ en: "Accounts", es: "Cuentas" }),
                        text: t({
                            en: "Galicia, Ualá, Mercado Pago, and cash, each with its own balance",
                            es: "Galicia, Ualá, Mercado Pago y efectivo, cada una con su saldo",
                        }),
                    },
                    {
                        label: t({ en: "Bank link", es: "Conexión al banco" }),
                        text: t({
                            en: "None with Argentine banks. You log each purchase yourself",
                            es: "Ninguna con bancos argentinos. Registras tú cada compra",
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
                            en: "Outlayr is an open source app for iPhone and Android that logs each purchase in the currency you paid, pesos or dollars, and adds everything up in your main currency. You fill it in with a sentence, your voice, or a receipt, and it is free to start.",
                            es: "Outlayr es una app de código abierto para iPhone y Android que registra cada compra en la moneda en que pagaste, pesos o dólares, y suma todo en tu moneda principal. La llenas con una frase, con tu voz o con un ticket, y es gratis para empezar.",
                        }),
                        question: t({
                            en: "Which app tracks expenses in pesos and dollars?",
                            es: "¿Qué app sirve para controlar gastos en pesos y dólares?",
                        }),
                    },
                    {
                        answer: t({
                            en: "Yes. Choose My rate and type the rate you actually got, blue, MEP, or the card rate. You can also type what you paid in both currencies, and Outlayr works out the rate from the two amounts. The rate stays with the entry, so what you already logged does not change when the dollar moves.",
                            es: "Sí. Elige Mi tasa y escribe la que te dieron, blue, MEP o la de la tarjeta. También puedes escribir lo que pagaste en las dos monedas, y Outlayr calcula la tasa a partir de los dos montos. La tasa queda guardada con el registro, así que lo que ya registraste no cambia cuando se mueve el dólar.",
                        }),
                        question: t({
                            en: "Can I use the blue or MEP dollar?",
                            es: "¿Puedo usar el dólar blue o el MEP?",
                        }),
                    },
                    {
                        answer: t({
                            en: "Yes. Log the purchase on the card, pick the number of installments, and Outlayr lays out each payment next to the rest of your spending, with a reminder the day before each one is due.",
                            es: "Sí. Registra la compra en la tarjeta, elige la cantidad de cuotas, y Outlayr acomoda cada pago junto al resto de tus gastos, con un aviso el día antes de cada vencimiento.",
                        }),
                        question: t({
                            en: "Can I track credit card installments?",
                            es: "¿Puedo llevar las compras en cuotas con tarjeta?",
                        }),
                    },
                    {
                        answer: t({
                            en: "No. Outlayr doesn't connect to Argentine banks, and it works without an account. Voice entry, receipt scans, and merchant suggestions need one or Pro, and sync across devices needs both.",
                            es: "No. Outlayr no se conecta a bancos argentinos, y funciona sin cuenta. Dictar registros, escanear tickets y las sugerencias de comercios necesitan una cuenta o Pro, y sincronizar entre dispositivos necesita las dos cosas.",
                        }),
                        question: t({
                            en: "Do I need to link my bank or sign up?",
                            es: "¿Tengo que conectar mi banco o crear una cuenta?",
                        }),
                    },
                    {
                        answer: t({
                            en: "Yes. Logging in any currency, budgets, goals, insights, and subscriptions are free. The free plan holds accounts in 2 currencies, and Outlayr Pro allows any number.",
                            es: "Sí. Registrar en cualquier moneda, los presupuestos, las metas, las estadísticas y las suscripciones son gratis. El plan gratis permite cuentas en 2 monedas, y Outlayr Pro permite las que quieras.",
                        }),
                        question: t({ en: "Is it free?", es: "¿Es gratis?" }),
                    },
                ],
                lead: t({
                    en: "Outlayr is an expense tracker for Argentina that keeps pesos and dollars in one place. Log each purchase in the currency you paid, use the rate you actually got, and read every total in your main currency.",
                    es: "Outlayr es una app para controlar gastos en Argentina que junta pesos y dólares en un solo lugar. Registra cada compra en la moneda en que pagaste, usa la cotización que te dieron, y lee todos los totales en tu moneda principal.",
                }),
                links: [
                    "/tools/dolar-hoy-argentina",
                    "/tools/installment-calculator",
                    "/guides/multi-currency-expense-tracker",
                    "/guides/best-expense-tracker-apps-latin-america",
                ] satisfies PageRef[],
                meta: {
                    description: t({
                        en: "Track spending in Argentina in pesos and dollars. Use the blue, MEP or card rate and keep card installments. Free to start.",
                        es: "Controla tus gastos en Argentina en pesos y dólares. Usa el dólar blue, MEP o tarjeta y lleva tus cuotas. Gratis.",
                    }),
                    title: t({
                        en: "Expense Tracker for Argentina: Pesos and Dollars · Outlayr",
                        es: "App para controlar gastos en Argentina: pesos y dólares · Outlayr",
                    }),
                },
                sections: [
                    {
                        body: [
                            t({
                                en: "Log each purchase in the currency you paid. Your peso account, your dollar savings, and cash each keep their own balance, and every total, budget, and chart reads in your main currency, pesos or dollars.",
                                es: "Registra cada compra en la moneda en que pagaste. Tu cuenta en pesos, tus ahorros en dólares y el efectivo llevan cada uno su propio saldo, y todos los totales, presupuestos y gráficos se leen en tu moneda principal, pesos o dólares.",
                            }),
                            t({
                                en: "Buying dollars with your own pesos is a transfer between your accounts, not spending.",
                                es: "Comprar dólares con tus propios pesos es una transferencia entre tus cuentas, no un gasto.",
                            }),
                        ],
                        id: "two-currencies",
                        title: t({ en: "Pesos and dollars in one ledger", es: "Pesos y dólares en un solo registro" }),
                    },
                    {
                        body: [
                            t({
                                en: "Outlayr fills in the day's rate, and when you got another one, blue, MEP, or the card rate, choose My rate and type it. The rate stays with the entry, so last month's totals stay put when the dollar jumps.",
                                es: "Outlayr pone la cotización del día, y si te dieron otra, blue, MEP o la de la tarjeta, elige Mi tasa y escríbela. La tasa queda guardada con el registro, así que los totales del mes pasado no se mueven cuando salta el dólar.",
                            }),
                            t({
                                en: "To see today's dollar rates and convert an amount, use the dollar today calculator.",
                                es: "Para ver las cotizaciones del dólar de hoy y convertir un monto, usa la calculadora del dólar hoy.",
                            }),
                        ],
                        id: "rates",
                        title: t({
                            en: "Blue, MEP, or the rate you got",
                            es: "Blue, MEP o la cotización que te dieron",
                        }),
                    },
                    {
                        body: [
                            t({
                                en: "A purchase in installments on your card turns into a payment every month. Outlayr keeps each one on its date, next to the rest of your spending, with a reminder the day before each one is due.",
                                es: "Una compra en cuotas con la tarjeta se vuelve un pago cada mes. Outlayr deja cada cuota en su fecha, junto al resto de tus gastos, con un aviso el día antes de cada vencimiento.",
                            }),
                        ],
                        id: "installments",
                        title: t({ en: "Card installments", es: "Cuotas con tarjeta" }),
                    },
                    {
                        body: [
                            t({
                                en: "Outlayr doesn't connect to Argentine banks, so nothing is pulled from your account. Your ledger is stored on your phone, and without an account or Pro your entries, amounts, and notes never leave it.",
                                es: "Outlayr no se conecta a bancos argentinos, así que no se trae nada de tu cuenta. Tu registro se guarda en tu celular, y sin una cuenta ni Pro tus registros, montos y notas nunca salen de ahí.",
                            }),
                        ],
                        id: "privacy",
                        title: t({ en: "No bank link, no sign-up", es: "Sin banco conectado y sin cuenta" }),
                    },
                ],
                summary: {
                    currencies: t({ en: "Pesos and dollars", es: "Pesos y dólares" }),
                    installments: t({ en: "Card installments", es: "Cuotas con tarjeta" }),
                    rates: t({ en: "Blue, MEP, or your own", es: "Blue, MEP o la tuya" }),
                },
                title: t({
                    en: "Track expenses in Argentina, in pesos and dollars",
                    es: "Controla tus gastos en Argentina, en pesos y dólares",
                }),
            },
            colombia: {
                country: t({ en: "Colombia", es: "Colombia" }),
                facts: [
                    {
                        label: t({ en: "Accounts", es: "Cuentas" }),
                        text: t({
                            en: "Bancolombia, Nequi, Daviplata, Davivienda, and cash, each with its own balance",
                            es: "Bancolombia, Nequi, Daviplata, Davivienda y efectivo, cada una con su saldo",
                        }),
                    },
                    {
                        label: t({ en: "Installments", es: "Cuotas" }),
                        text: t({
                            en: "Credit cards, Addi, and Sistecrédito, with a reminder the day before each payment",
                            es: "Tarjetas de crédito, Addi y Sistecrédito, con un aviso el día antes de cada pago",
                        }),
                    },
                    {
                        label: t({ en: "Currencies", es: "Monedas" }),
                        text: t({
                            en: "Pesos and dollars side by side, 165 in all",
                            es: "Pesos y dólares juntos, 165 en total",
                        }),
                    },
                    {
                        label: t({ en: "Bank link", es: "Conexión al banco" }),
                        text: t({
                            en: "None with Colombian banks. You log each purchase yourself",
                            es: "Ninguna con bancos colombianos. Registras tú cada compra",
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
                            en: "Outlayr is an open source app for iPhone and Android that keeps Bancolombia, Nequi, Daviplata, and cash in one ledger. You fill it in with a sentence, your voice, or a receipt, and it is free to start.",
                            es: "Outlayr es una app de código abierto para iPhone y Android que junta Bancolombia, Nequi, Daviplata y el efectivo en un solo registro. La llenas con una frase, con tu voz o con un recibo, y es gratis para empezar.",
                        }),
                        question: t({
                            en: "Which app tracks expenses in Colombia?",
                            es: "¿Qué app sirve para controlar gastos en Colombia?",
                        }),
                    },
                    {
                        answer: t({
                            en: "Yes. Outlayr tracks purchases in installments from Addi and Sistecrédito: each payment on its own date and what is already paid, with a reminder the day before each one is due. Outlayr is not affiliated with either, and paying still happens in their apps.",
                            es: "Sí. Outlayr lleva las compras en cuotas de Addi y Sistecrédito: cada pago en su fecha y lo que ya pagaste, con un aviso el día antes de cada pago. Outlayr no está afiliada a ninguna de las dos, y el pago se sigue haciendo en sus apps.",
                        }),
                        question: t({
                            en: "Can I track Addi or Sistecrédito installments?",
                            es: "¿Puedo llevar mis cuotas de Addi o Sistecrédito?",
                        }),
                    },
                    {
                        answer: t({
                            en: "Log the transfer in the Nequi or Daviplata account it came from. Moving money from Bancolombia to Nequi is a transfer between your own accounts, so it doesn't count as spending.",
                            es: "Registra la transferencia en la cuenta de Nequi o Daviplata de donde salió. Pasar plata de Bancolombia a Nequi es una transferencia entre tus propias cuentas, así que no cuenta como gasto.",
                        }),
                        question: t({
                            en: "How do I log Nequi and Daviplata payments?",
                            es: "¿Cómo registro los pagos de Nequi y Daviplata?",
                        }),
                    },
                    {
                        answer: t({
                            en: "No. Outlayr doesn't connect to Colombian banks, and it works without an account. Voice entry, receipt scans, and merchant suggestions need one or Pro, and sync across devices needs both.",
                            es: "No. Outlayr no se conecta a bancos colombianos, y funciona sin cuenta. Dictar registros, escanear recibos y las sugerencias de comercios necesitan una cuenta o Pro, y sincronizar entre dispositivos necesita las dos cosas.",
                        }),
                        question: t({
                            en: "Do I need to link my bank or sign up?",
                            es: "¿Tengo que conectar mi banco o crear una cuenta?",
                        }),
                    },
                    {
                        answer: t({
                            en: "Yes. Logging in any currency, budgets, goals, insights, and subscriptions are free. The free plan holds 2 installment apps, and Outlayr Pro allows any number.",
                            es: "Sí. Registrar en cualquier moneda, los presupuestos, las metas, las estadísticas y las suscripciones son gratis. El plan gratis permite 2 apps de cuotas, y Outlayr Pro permite las que quieras.",
                        }),
                        question: t({ en: "Is it free?", es: "¿Es gratis?" }),
                    },
                ],
                lead: t({
                    en: "Outlayr is an expense tracker for Colombia that keeps Bancolombia, Nequi, Daviplata, and cash in one place. Log each purchase in seconds, keep track of Addi and card installments, and see where your money goes each month.",
                    es: "Outlayr es una app para controlar gastos en Colombia que junta Bancolombia, Nequi, Daviplata y el efectivo en un solo lugar. Registra cada compra en segundos, lleva tus cuotas de Addi y de la tarjeta, y ve a dónde se va tu plata cada mes.",
                }),
                links: [
                    "/tools/installment-calculator",
                    "/guides/expense-tracker-template",
                    "/guides/best-expense-tracker-apps-latin-america",
                    "/guides/budget-app-without-bank-account",
                ] satisfies PageRef[],
                meta: {
                    description: t({
                        en: "Track spending in Colombia across Bancolombia, Nequi and Daviplata. Keep Addi and card installments in one app. Free to start.",
                        es: "Controla tus gastos en Colombia con Bancolombia, Nequi y Daviplata. Lleva tus cuotas de Addi y la tarjeta en una sola app. Gratis.",
                    }),
                    title: t({
                        en: "Expense Tracker for Colombia: Nequi, Bancolombia and Addi · Outlayr",
                        es: "App para controlar gastos en Colombia: Nequi, Bancolombia y Addi · Outlayr",
                    }),
                },
                sections: [
                    {
                        body: [
                            t({
                                en: 'Bancolombia, Nequi, Daviplata, and your cash each keep their own balance. Type a sentence like "almuerzo 18.000 con Nequi", say it out loud, or scan the receipt, and the entry lands in the right account and category.',
                                es: 'Bancolombia, Nequi, Daviplata y tu efectivo llevan cada uno su propio saldo. Escribe una frase como "almuerzo 18.000 con Nequi", dila en voz alta o escanea el recibo, y el registro cae en la cuenta y la categoría correctas.',
                            }),
                            t({
                                en: "Moving money between your own accounts is a transfer, not spending, so nothing counts twice.",
                                es: "Pasar plata entre tus propias cuentas es una transferencia, no un gasto, así que nada cuenta dos veces.",
                            }),
                        ],
                        id: "accounts",
                        title: t({
                            en: "Nequi, Daviplata, banks, and cash",
                            es: "Nequi, Daviplata, bancos y efectivo",
                        }),
                    },
                    {
                        body: [
                            t({
                                en: "Addi, Sistecrédito, and credit card installments each add a payment that is easy to lose track of. Outlayr keeps each payment on its date, next to the rest of your spending, with a reminder the day before.",
                                es: "Addi, Sistecrédito y las cuotas de la tarjeta agregan pagos que es fácil perder de vista. Outlayr deja cada pago en su fecha, junto al resto de tus gastos, con un aviso el día antes.",
                            }),
                            t({
                                en: "For an order already in progress, take a screenshot of its payment plan and Outlayr fills in each payment and what is already paid. The free plan holds 2 installment apps.",
                                es: "Para una compra que ya va por la mitad, toma una captura de su plan de pagos y Outlayr llena cada cuota y lo que ya pagaste. El plan gratis permite 2 apps de cuotas.",
                            }),
                        ],
                        id: "installments",
                        title: t({
                            en: "Addi, Sistecrédito, and card installments",
                            es: "Addi, Sistecrédito y cuotas con tarjeta",
                        }),
                    },
                    {
                        body: [
                            t({
                                en: "Outlayr doesn't connect to Colombian banks, so nothing is pulled from your account. Your ledger is stored on your phone, and without an account or Pro your entries, amounts, and notes never leave it.",
                                es: "Outlayr no se conecta a bancos colombianos, así que no se trae nada de tu cuenta. Tu registro se guarda en tu celular, y sin una cuenta ni Pro tus registros, montos y notas nunca salen de él.",
                            }),
                        ],
                        id: "privacy",
                        title: t({ en: "No bank link, no sign-up", es: "Sin banco conectado y sin cuenta" }),
                    },
                ],
                summary: {
                    currencies: t({ en: "Pesos", es: "Pesos" }),
                    installments: t({ en: "Addi, Sistecrédito, cards", es: "Addi, Sistecrédito, tarjetas" }),
                    rates: t({ en: "Day's rate or your own", es: "La del día o la tuya" }),
                },
                title: t({
                    en: "Track expenses in Colombia, from Nequi to Addi",
                    es: "Controla tus gastos en Colombia, de Nequi a Addi",
                }),
            },
        },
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

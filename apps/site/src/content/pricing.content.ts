import { insert, t } from "intlayer";
import type { Dictionary } from "intlayer";

const pricing = {
    content: {
        bank: t({
            en: "Linking a bank is optional, comes with Pro + Banking, for banks in the US and Canada, and Outlayr never sees your bank login.",
            de: "Eine Bank zu verknüpfen ist optional, gehört zu Pro + Banking, für Banken in den USA und Kanada, und Outlayr sieht deinen Bank-Login nie.",
            es: "Vincular un banco es opcional, viene con Pro + Banking, para bancos de EE. UU. y Canadá, y Outlayr nunca ve tus datos de acceso al banco.",
            pt: "Vincular um banco é opcional, vem com o Pro + Banking, para bancos dos EUA e do Canadá, e o Outlayr nunca vê o login do seu banco.",
            fr: "Lier une banque est facultatif, est inclus dans Pro + Banking, pour les banques aux États-Unis et au Canada, et Outlayr ne voit jamais vos identifiants bancaires.",
        }),
        cancel: t({
            en: "Cancel anytime from your app store.",
            de: "Kündige jederzeit über deinen App Store.",
            es: "Cancela cuando quieras desde tu tienda de apps.",
            pt: "Cancele quando quiser na sua loja de apps.",
            fr: "Résiliez quand vous voulez depuis votre boutique d'applications.",
        }),
        capture: t({
            en: "Payment notifications, voice entries, receipt scans and installment plan imports share 30 a month on the free plan, and need an account or Pro. Typing a sentence never uses one. Pro has no monthly limit.",
            de: "Zahlungsbenachrichtigungen, Spracheingaben, Belegscans und Importe von Ratenplänen teilen sich 30 im Monat im Gratis-Plan und setzen ein Konto oder Pro voraus. Einen Satz zu tippen verbraucht nie eine. Pro hat kein Monatslimit.",
            es: "Las notificaciones de pago, las notas de voz, los recibos y las importaciones de planes de cuotas comparten 30 al mes en el plan gratis, y requieren una cuenta o Pro. Escribir una frase nunca gasta una. Pro no tiene límite mensual.",
            pt: "Notificações de pagamento, notas de voz, recibos e importações de parcelamentos compartilham 30 por mês no plano grátis, e exigem uma conta ou o Pro. Digitar uma frase nunca gasta uma. O Pro não tem limite mensal.",
            fr: "Les notifications de paiement, les saisies vocales, les scans de tickets et les imports d'échéanciers partagent 30 par mois dans la formule gratuite, et nécessitent un compte ou Pro. Taper une phrase n'en consomme jamais. Pro n'a pas de limite mensuelle.",
        }),
        country: t({
            en: "These are US prices. Your app store shows the final price in your country before you buy.",
            de: "Das sind US-Preise. Dein App Store zeigt dir vor dem Kauf den endgültigen Preis für dein Land.",
            es: "Son precios de Estados Unidos. Tu tienda de apps te muestra el precio final de tu país antes de comprar.",
            pt: "Estes são os preços dos Estados Unidos. Sua loja de apps mostra o preço final do seu país antes da compra.",
            fr: "Ce sont les prix aux États-Unis. Votre boutique d'applications affiche le prix final de votre pays avant l'achat.",
        }),
        lead: t({
            en: "Outlayr is the expense tracker that doesn't need your bank: log by sentence, voice, receipt or Apple Pay, in any of 165 currencies.",
            de: "Outlayr ist der Ausgaben-Tracker, der dein Bankkonto nicht braucht: Erfasse per Satz, Sprache, Beleg oder Apple Pay, in jeder von 165 Währungen.",
            es: "Outlayr es la app de gastos que no necesita tu banco: registra con una frase, tu voz, un recibo o Apple Pay, en cualquiera de 165 monedas.",
            pt: "O Outlayr é o app de gastos que não precisa do seu banco: registre por frase, voz, recibo ou Apple Pay, em qualquer uma de 165 moedas.",
            fr: "Outlayr est l'app de suivi des dépenses qui n'a pas besoin de votre banque : saisissez par phrase, voix, ticket ou Apple Pay, dans l'une des 165 devises.",
        }),
        meta: {
            description: insert(
                t({
                    en: "Outlayr is free with no ads. Pro costs {{monthly}} a month or {{yearly}} a year in the US. Here is what each plan includes.",
                    de: "Outlayr ist kostenlos und werbefrei. Outlayr Pro kostet in den USA {{monthly}} im Monat oder {{yearly}} im Jahr.",
                    es: "Outlayr es gratis y sin anuncios. Outlayr Pro cuesta {{monthly}} al mes o {{yearly}} al año en EE. UU.",
                    pt: "O Outlayr é grátis e sem anúncios. O Outlayr Pro custa {{monthly}} por mês ou {{yearly}} por ano nos EUA.",
                    fr: "Outlayr est gratuit et sans publicité. Outlayr Pro coûte {{monthly}} par mois ou {{yearly}} par an aux États-Unis.",
                })
            ),
            title: t({
                en: "Outlayr expense tracker pricing: free plan and Pro",
                de: "Preise der Ausgaben-App Outlayr: Gratis-Plan und Pro",
                es: "Precios de Outlayr, la app de gastos: plan gratis y Pro",
                pt: "Preços do Outlayr, o app de gastos: plano grátis e Pro",
                fr: "Tarifs d'Outlayr, l'app de dépenses : offre gratuite et Pro",
            }),
        },
        more: t({
            en: "See full pricing",
            de: "Alle Preise ansehen",
            es: "Ver todos los precios",
            pt: "Ver todos os preços",
            fr: "Voir tous les tarifs",
        }),
        prices: insert(
            t({
                en: "Outlayr is free, with no ads on any plan. Outlayr Pro costs {{monthly}} a month or {{yearly}} a year.",
                de: "Outlayr ist kostenlos und hat in keinem Plan Werbung. Outlayr Pro kostet {{monthly}} im Monat oder {{yearly}} im Jahr.",
                es: "Outlayr es gratis y no tiene anuncios en ningún plan. Outlayr Pro cuesta {{monthly}} al mes o {{yearly}} al año.",
                pt: "O Outlayr é grátis e não tem anúncios em nenhum plano. O Outlayr Pro custa {{monthly}} por mês ou {{yearly}} por ano.",
                fr: "Outlayr est gratuit et sans publicité, quelle que soit l'offre. Outlayr Pro coûte {{monthly}} par mois ou {{yearly}} par an.",
            })
        ),
        regions: {
            country: t({
                en: "Country",
                de: "Land",
                es: "País",
                pt: "País",
                fr: "Pays",
            }),
            monthly: t({
                en: "Monthly",
                de: "Monatlich",
                es: "Mensual",
                pt: "Mensal",
                fr: "Mensuel",
            }),
            plan: t({
                en: "Plan",
                de: "Plan",
                es: "Plan",
                pt: "Plano",
                fr: "Formule",
            }),
            title: t({
                en: "Prices by country",
                de: "Preise nach Land",
                es: "Precios por país",
                pt: "Preços por país",
                fr: "Prix par pays",
            }),
            yearly: t({
                en: "Yearly",
                de: "Jährlich",
                es: "Anual",
                pt: "Anual",
                fr: "Annuel",
            }),
        },
        title: t({
            en: "Outlayr pricing",
            de: "Outlayr Preise",
            es: "Precios de Outlayr",
            pt: "Preços do Outlayr",
            fr: "Tarifs d'Outlayr",
        }),
    },
    key: "pricing",
} satisfies Dictionary;

export default pricing;

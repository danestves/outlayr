import { insert, t } from "intlayer";
import type { Dictionary } from "intlayer";

const story = {
    content: {
        faqLead: t({
            en: "Something missing?",
            de: "Fehlt etwas?",
            es: "¿Falta algo?",
            pt: "Faltou alguma coisa?",
            fr: "Il manque quelque chose ?",
        }),
        faqSupport: t({
            en: "Write to support",
            de: "Schreib dem Support",
            es: "Escribe a soporte",
            pt: "Escreva para o suporte",
            fr: "Écrivez au support",
        }),
        pricing: {
            label: t({ en: "Pricing", de: "Preise", es: "Precios", pt: "Preços", fr: "Tarifs" }),
            lead: t({
                en: "The tracker is free and has no ads. Pro lifts the limits and adds sync. Cancel anytime from your app store.",
                de: "Der Tracker ist kostenlos und hat keine Werbung. Pro hebt die Grenzen an und bringt die Synchronisierung dazu. Kündige jederzeit über deinen App Store.",
                es: "La app es gratis y no tiene anuncios. Pro quita los límites y agrega la sincronización. Cancela cuando quieras desde tu tienda de apps.",
                pt: "O app é grátis e não tem anúncios. O Pro tira os limites e adiciona a sincronização. Cancele quando quiser na sua loja de apps.",
                fr: "L'app est gratuite et sans publicité. Pro lève les limites et ajoute la synchronisation. Résiliez quand vous voulez depuis votre boutique d'applications.",
            }),
            localNote: insert(
                t({
                    en: "Prices for {{country}}. Your app store shows the final price.",
                    de: "Preise für {{country}}. Dein App Store zeigt den endgültigen Preis.",
                    es: "Precios para {{country}}. Tu tienda de apps muestra el precio final.",
                    pt: "Preços para {{country}}. Sua loja de apps mostra o preço final.",
                    fr: "Prix pour {{country}}. Votre boutique d'applications affiche le prix final.",
                })
            ),
            month: t({ en: "a month", de: "im Monat", es: "al mes", pt: "por mês", fr: "par mois" }),
            note: t({
                en: "US prices. Your app store shows the price for your country.",
                de: "US-Preise. Dein App Store zeigt den Preis für dein Land.",
                es: "Precios de Estados Unidos. Tu tienda de apps muestra el precio de tu país.",
                pt: "Preços dos Estados Unidos. Sua loja de apps mostra o preço do seu país.",
                fr: "Prix aux États-Unis. Votre boutique d'applications affiche le prix de votre pays.",
            }),
            other: insert(
                t({
                    en: "Or {{yearly}} a year.",
                    de: "Oder {{yearly}} im Jahr.",
                    es: "O {{yearly}} al año.",
                    pt: "Ou {{yearly}} por ano.",
                    fr: "Ou {{yearly}} par an.",
                })
            ),
            bankingFeatures: [
                t({
                    en: "Everything in Pro",
                    de: "Alles aus Pro",
                    es: "Todo lo de Pro",
                    pt: "Tudo do Pro",
                    fr: "Tout ce que comprend Pro",
                }),
                t({
                    en: "Bank sync: linked US and Canada accounts log themselves",
                    de: "Bank-Sync: verknüpfte Konten in den USA und Kanada erfassen sich selbst",
                    es: "Sincronización bancaria: las cuentas vinculadas de EE. UU. y Canadá se registran solas",
                    pt: "Sincronização bancária: contas vinculadas dos EUA e do Canadá se registram sozinhas",
                    fr: "Synchronisation bancaire : les comptes liés aux États-Unis et au Canada s'enregistrent tout seuls",
                }),
            ],
            bankingOther: insert(
                t({
                    en: "{{yearly}} a year",
                    de: "{{yearly}} im Jahr",
                    es: "{{yearly}} al año",
                    pt: "{{yearly}} por ano",
                    fr: "{{yearly}} par an",
                })
            ),
            noLimits: t({
                en: "No limits",
                de: "Keine Grenzen",
                es: "Sin límites",
                pt: "Sem limites",
                fr: "Aucune limite",
            }),
            title: t({
                en: "Free to start. Pro when you want more",
                de: "Zum Start kostenlos. Pro, wenn du mehr willst",
                es: "Gratis para empezar. Pro cuando quieras más",
                pt: "Grátis para começar. Pro quando quiser mais",
                fr: "Gratuit pour commencer. Pro quand il vous en faut plus",
            }),
        },
    },
    key: "story",
} satisfies Dictionary;

export default story;

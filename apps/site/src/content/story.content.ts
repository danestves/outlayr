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
        plain: {
            what: t({
                en: "Outlayr is an expense tracker, budget app and subscription tracker for iPhone, Android and the web. You log a purchase by typing it as one sentence, like “coffee 3.50”, by saying it, or by scanning the receipt. On iPhone, a Shortcuts automation can log each Apple Pay purchase.",
                de: "Outlayr ist ein Ausgaben-Tracker, eine Budget-App und ein Abo-Tracker für iPhone, Android und das Web. Du erfasst einen Kauf, indem du ihn als einen Satz tippst, etwa „Kaffee 3,50“, ihn sagst oder den Beleg scannst. Auf dem iPhone kann eine Kurzbefehle-Automation jeden Apple-Pay-Kauf erfassen.",
                es: "Outlayr es una app para controlar gastos, presupuestos y suscripciones en iPhone, Android y la web. Registras una compra escribiéndola en una frase, como «café 3,50», diciéndola o escaneando el recibo. En iPhone, una automatización de Atajos puede registrar cada compra con Apple Pay.",
                pt: "O Outlayr é um app de controle de gastos, orçamento e assinaturas para iPhone, Android e web. Você registra uma compra digitando uma frase, como “café 3,50”, falando ou escaneando o recibo. No iPhone, uma automação de Atalhos pode registrar cada compra com Apple Pay.",
                fr: "Outlayr est une app de suivi des dépenses, de budget et d'abonnements pour iPhone, Android et le web. Vous notez un achat en le tapant en une phrase, comme « café 3,50 », en le disant ou en scannant le ticket. Sur iPhone, une automatisation Raccourcis peut noter chaque achat Apple Pay.",
            }),
            track: t({
                en: "Budgets show what is left this month and warn you early when the pace runs short. Subscriptions, debts, installments from apps like Cashea and Klarna, and 165 currencies sit in the same ledger, each converted at the rate from the day of the purchase.",
                de: "Budgets zeigen, was diesen Monat übrig ist, und warnen früh, wenn das Tempo nicht reicht. Abos, Schulden, Raten aus Apps wie Klarna und 165 Währungen stehen im selben Haushaltsbuch, jede zum Kurs vom Tag des Kaufs umgerechnet.",
                es: "Los presupuestos muestran lo que te queda del mes y te avisan pronto si al ritmo que vas no alcanza. Suscripciones, deudas, cuotas de apps como Cashea y Klarna, y 165 monedas viven en el mismo registro, cada una convertida a la tasa del día de la compra.",
                pt: "Os orçamentos mostram o que sobra no mês e avisam cedo quando o ritmo não vai fechar. Assinaturas, dívidas, parcelas de apps como Klarna e 165 moedas ficam no mesmo registro, cada uma convertida pela cotação do dia da compra.",
                fr: "Les budgets montrent ce qui reste ce mois-ci et vous préviennent tôt quand le rythme ne tient pas. Abonnements, dettes, paiements en plusieurs fois d'apps comme Klarna et 165 devises vivent dans le même registre, chacune convertie au taux du jour de l'achat.",
            }),
            plans: insert(
                t({
                    en: "Your ledger stays on your phone and an account is optional. The free plan has no ads and covers logging, budgets, subscriptions and insights. Pro is {{monthly}} a month or {{yearly}} a year in the US, with unlimited captures and sync across devices.",
                    de: "Dein Haushaltsbuch bleibt auf deinem Handy, ein Konto ist optional. Der Gratis-Plan hat keine Werbung und umfasst Erfassen, Budgets, Abos und Auswertungen. Pro kostet in den USA {{monthly}} im Monat oder {{yearly}} im Jahr, mit unbegrenzten Erfassungen und Synchronisierung zwischen Geräten.",
                    es: "Tu registro se queda en tu teléfono y la cuenta es opcional. El plan gratis no tiene anuncios e incluye registro, presupuestos, suscripciones y reportes. Pro cuesta {{monthly}} al mes o {{yearly}} al año en Estados Unidos, con capturas ilimitadas y sincronización entre dispositivos.",
                    pt: "Seu registro fica no seu celular e a conta é opcional. O plano grátis não tem anúncios e inclui registros, orçamentos, assinaturas e relatórios. O Pro custa {{monthly}} por mês ou {{yearly}} por ano nos Estados Unidos, com capturas ilimitadas e sincronização entre aparelhos.",
                    fr: "Votre registre reste sur votre téléphone et le compte est facultatif. L'offre gratuite est sans publicité et comprend la saisie, les budgets, les abonnements et les analyses. Pro coûte {{monthly}} par mois ou {{yearly}} par an aux États-Unis, avec des captures illimitées et la synchronisation entre appareils.",
                })
            ),
            maker: t({
                en: "Outlayr is open source on GitHub and made by danestves LLC. It is not Outlayr, Inc. (outlayr.com), a payments company.",
                de: "Outlayr ist Open Source auf GitHub und wird von danestves LLC entwickelt. Es ist nicht Outlayr, Inc. (outlayr.com), ein Zahlungsunternehmen.",
                es: "Outlayr es de código abierto en GitHub y lo hace danestves LLC. No es Outlayr, Inc. (outlayr.com), una empresa de pagos.",
                pt: "O Outlayr é de código aberto no GitHub e feito pela danestves LLC. Não é a Outlayr, Inc. (outlayr.com), uma empresa de pagamentos.",
                fr: "Outlayr est open source sur GitHub et créé par danestves LLC. Ce n'est pas Outlayr, Inc. (outlayr.com), une entreprise de paiements.",
            }),
            title: t({
                en: "Outlayr, in plain words",
                de: "Outlayr, kurz erklärt",
                es: "Outlayr, en pocas palabras",
                pt: "Outlayr, em poucas palavras",
                fr: "Outlayr, en quelques mots",
            }),
        },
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

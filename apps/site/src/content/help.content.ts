import { t } from "intlayer";
import type { Dictionary } from "intlayer";

import type { PageRef } from "@/lib/site";

const LABEL = {
    en: "Outlayr is the expense tracker that doesn't need your bank: log by sentence, voice, receipt or Apple Pay, in any of 165 currencies.",
    de: "Outlayr ist der Ausgaben-Tracker, der dein Bankkonto nicht braucht: Erfasse per Satz, Sprache, Beleg oder Apple Pay, in jeder von 165 Währungen.",
    es: "Outlayr es la app de gastos que no necesita tu banco: registras con una frase, con tu voz, con un recibo o con Apple Pay, en cualquiera de 165 monedas.",
    pt: "O Outlayr é o app de gastos que não precisa do seu banco: registre por frase, voz, recibo ou Apple Pay, em qualquer uma de 165 moedas.",
    fr: "Outlayr est l'app de suivi des dépenses qui n'a pas besoin de votre banque : saisissez par phrase, voix, ticket ou Apple Pay, dans l'une des 165 devises.",
} as const;

const ON_IPHONE = t({
    en: "On iPhone",
    de: "Auf dem iPhone",
    es: "En iPhone",
    pt: "No iPhone",
    fr: "Sur iPhone",
});
const ON_ANDROID = t({
    en: "On Android",
    de: "Unter Android",
    es: "En Android",
    pt: "No Android",
    fr: "Sur Android",
});

const help = {
    content: {
        hub: {
            lead: t({
                en: "One question per page, answered in the first line, with the steps on iPhone and Android.",
                de: "Eine Frage pro Seite, in der ersten Zeile beantwortet, mit den Schritten für iPhone und Android.",
                es: "Una pregunta por página, respondida en la primera línea, con los pasos en iPhone y Android.",
                pt: "Uma pergunta por página, respondida na primeira linha, com os passos no iPhone e no Android.",
                fr: "Une question par page, avec la réponse dès la première ligne et les étapes sur iPhone et Android.",
            }),
            meta: {
                title: t({
                    en: "Outlayr Help Center",
                    de: "Outlayr Hilfe-Center",
                    es: "Centro de ayuda de Outlayr",
                    pt: "Central de ajuda do Outlayr",
                    fr: "Centre d'aide Outlayr",
                }),
            },
            title: t({ en: "Help", de: "Hilfe", es: "Ayuda", pt: "Ajuda", fr: "Aide" }),
        },
        articles: {
            "how-does-apple-pay-logging-work": {
                faq: [
                    {
                        answer: t({
                            en: "No. Apple Pay logging comes from a Shortcuts automation, so it needs an iPhone. On Android, Outlayr reads Google Wallet and payment notifications instead.",
                            de: "Nein. Die Apple-Pay-Erfassung kommt von einer Automation in Kurzbefehle und braucht deshalb ein iPhone. Auf Android liest Outlayr stattdessen Google Wallet und Zahlungsbenachrichtigungen.",
                            es: "No. El registro con Apple Pay viene de una automatización de Atajos, así que necesita un iPhone. En Android, Outlayr lee las notificaciones de Google Wallet y de tu banco.",
                            pt: "Não. O registro com Apple Pay vem de uma automação do app Atalhos, então precisa de um iPhone. No Android, o Outlayr lê o Google Wallet e as notificações de pagamento.",
                            fr: "Non. L'enregistrement Apple Pay passe par une automatisation de Raccourcis, il faut donc un iPhone. Sur Android, Outlayr lit plutôt Google Wallet et les notifications de paiement.",
                        }),
                        question: t({
                            en: "Does Apple Pay logging work on Android?",
                            de: "Funktioniert die Apple-Pay-Erfassung auch auf Android?",
                            es: "¿El registro con Apple Pay funciona en Android?",
                            pt: "O registro com Apple Pay funciona no Android?",
                            fr: "L'enregistrement Apple Pay fonctionne-t-il sur Android ?",
                        }),
                    },
                    {
                        answer: t({
                            en: "No. The automation hands Outlayr only the amount, the merchant and the card from Wallet.",
                            de: "Nein. Die Automation übergibt Outlayr nur den Betrag, den Händler und die Karte aus Wallet.",
                            es: "No. La automatización solo le pasa a Outlayr el monto, el comercio y la tarjeta desde Wallet.",
                            pt: "Não. A automação passa ao Outlayr apenas o valor, o estabelecimento e o cartão do Wallet.",
                            fr: "Non. L'automatisation ne transmet à Outlayr que le montant, le commerçant et la carte depuis Wallet.",
                        }),
                        question: t({
                            en: "Does Outlayr see my bank account?",
                            de: "Sieht Outlayr mein Bankkonto?",
                            es: "¿Outlayr ve mi cuenta del banco?",
                            pt: "O Outlayr vê a minha conta no banco?",
                            fr: "Outlayr voit-il mon compte bancaire ?",
                        }),
                    },
                ],
                lead: t({
                    en: "A Shortcuts automation logs each Apple Pay purchase in Outlayr with its amount, merchant and card the moment you pay. On the free plan, payment notifications, voice entries and receipt scans share 30 entries a month; Pro has no limit.",
                    de: "Eine Automation in Kurzbefehle erfasst jede Apple-Pay-Zahlung in Outlayr mit Betrag, Händler und Karte, sobald du bezahlst. Im Gratis-Plan teilen sich Zahlungsbenachrichtigungen, Spracheingaben und Belegscans 30 Einträge im Monat; Pro hat kein Limit.",
                    es: "Una automatización de Atajos registra cada compra con Apple Pay en Outlayr, con su monto, comercio y tarjeta, en el momento en que pagas. En el plan gratis, las notificaciones de pago, las notas de voz y los recibos comparten 30 registros al mes; Pro no tiene límite.",
                    pt: "Uma automação do app Atalhos registra cada compra com Apple Pay no Outlayr com valor, estabelecimento e cartão no momento em que você paga. No plano grátis, notificações de pagamento, lançamentos por voz e leituras de recibos compartilham 30 lançamentos por mês; o Pro não tem limite.",
                    fr: "Une automatisation de Raccourcis enregistre chaque achat Apple Pay dans Outlayr avec son montant, son commerçant et sa carte au moment où vous payez. Dans la formule gratuite, les notifications de paiement, les saisies vocales et les scans de tickets partagent 30 opérations par mois ; Pro n'a aucune limite.",
                }),
                meta: {
                    description: t({
                        en: "How Outlayr logs Apple Pay purchases with a Shortcuts automation, how to set it up, and the free plan's 30 entries a month.",
                        de: "Wie Outlayr Apple-Pay-Käufe mit einer Automation in Kurzbefehle erfasst, wie du sie einrichtest und was die 30 Einträge im Monat im Gratis-Plan bedeuten.",
                        es: "Cómo Outlayr registra las compras con Apple Pay con una automatización de Atajos, cómo configurarla y los 30 registros al mes del plan gratis.",
                        pt: "Como o Outlayr registra compras com Apple Pay usando uma automação do app Atalhos, como configurá-la e os 30 lançamentos por mês do plano grátis.",
                        fr: "Comment Outlayr enregistre les achats Apple Pay avec une automatisation de Raccourcis, comment la configurer et les 30 opérations par mois de la formule gratuite.",
                    }),
                    title: t({
                        en: "How does Apple Pay logging work in Outlayr?",
                        de: "Wie funktioniert die Apple-Pay-Erfassung in Outlayr?",
                        es: "¿Cómo funciona el registro con Apple Pay en Outlayr?",
                        pt: "Como funciona o registro com Apple Pay no Outlayr?",
                        fr: "Comment fonctionne l'enregistrement Apple Pay dans Outlayr ?",
                    }),
                },
                more: [
                    {
                        body: [
                            t({
                                en: "Apple Pay purchases, payment notifications on iPhone, and notifications and messages on Android all count toward the same 30 entries a month on the free plan, along with voice entries and receipt scans. The month follows your phone's calendar.",
                                de: "Apple-Pay-Käufe, Zahlungsbenachrichtigungen auf dem iPhone sowie Benachrichtigungen und Nachrichten auf Android zählen alle auf dieselben 30 Einträge im Monat des Gratis-Plans, zusammen mit Spracheingaben und Belegscans. Der Monat folgt dem Kalender deines Handys.",
                                es: "Las compras con Apple Pay, las notificaciones de pago en iPhone y las notificaciones y mensajes en Android cuentan para los mismos 30 registros al mes del plan gratis, junto con las notas de voz y los recibos. El mes sigue el calendario de tu celular.",
                                pt: "Compras com Apple Pay, notificações de pagamento no iPhone e notificações e mensagens no Android contam para os mesmos 30 lançamentos por mês do plano grátis, junto com lançamentos por voz e leituras de recibos. O mês segue o calendário do seu celular.",
                                fr: "Les achats Apple Pay, les notifications de paiement sur iPhone et les notifications et messages sur Android comptent tous dans les mêmes 30 opérations par mois de la formule gratuite, avec les saisies vocales et les scans de tickets. Le mois suit le calendrier de votre téléphone.",
                            }),
                            t({
                                en: "Income doesn't count, and neither does a notification that matches an entry you already logged. Past 30, Outlayr holds new ones instead of logging them. Outlayr Pro has no limit.",
                                de: "Einnahmen zählen nicht, und eine Benachrichtigung, die zu einem bereits erfassten Eintrag passt, auch nicht. Ab 30 hält Outlayr neue zurück, statt sie zu erfassen. Outlayr Pro hat kein Limit.",
                                es: "Los ingresos no cuentan, y tampoco una notificación que coincide con un registro que ya tenías. Después de 30, Outlayr guarda los nuevos en espera en vez de registrarlos. Outlayr Pro no tiene límite.",
                                pt: "Receitas não contam, e uma notificação que corresponde a um lançamento já registrado também não. Depois de 30, o Outlayr segura os novos em vez de registrá-los. O Outlayr Pro não tem limite.",
                                fr: "Les revenus ne comptent pas, pas plus qu'une notification qui correspond à une opération déjà saisie. Au-delà de 30, Outlayr met les nouvelles de côté au lieu de les enregistrer. Outlayr Pro n'a aucune limite.",
                            }),
                        ],
                        id: "free-plan",
                        title: t({
                            en: "What counts toward the 30",
                            de: "Was auf die 30 zählt",
                            es: "Qué cuenta para los 30",
                            pt: "O que conta para os 30",
                            fr: "Ce qui compte dans les 30",
                        }),
                    },
                ],
                related: [
                    "/guides/apple-pay-expense-tracker",
                    "/guides/budget-app-without-bank-account",
                ] satisfies PageRef[],
                steps: [
                    {
                        id: "iphone",
                        items: [
                            t({
                                en: "In Outlayr, open Settings › Integrations › Apple Pay.",
                                de: "Öffne in Outlayr Einstellungen › Integrationen › Apple Pay.",
                                es: "En Outlayr, abre Configuración › Integraciones › Apple Pay.",
                                pt: "No Outlayr, abra Ajustes › Integrações › Apple Pay.",
                                fr: "Dans Outlayr, ouvrez Réglages › Intégrations › Apple Pay.",
                            }),
                            t({
                                en: "On iOS 27, tap Get the shortcut and add it. In the Shortcuts app, open Library › Automation and turn on Outlayr - Apple Pay.",
                                de: "Unter iOS 27 tippe auf Kurzbefehl holen und füge ihn hinzu. Öffne in der App Kurzbefehle Bibliothek › Automation und aktiviere Outlayr - Apple Pay.",
                                es: "En iOS 27, toca Obtener el atajo y agrégalo. En la app Atajos, abre Biblioteca › Automatización y activa Outlayr - Apple Pay.",
                                pt: "No iOS 27, toque em Obter o atalho e adicione. No app Atalhos, abra Biblioteca › Automação e ative Outlayr - Apple Pay.",
                                fr: "Sous iOS 27, touchez Obtenir le raccourci et ajoutez-le. Dans l'app Raccourcis, ouvrez Bibliothèque › Automatisation et activez Outlayr - Apple Pay.",
                            }),
                            t({
                                en: "On iOS 26 or earlier, build it in Shortcuts: Automation, then +, choose Wallet (Transaction on iOS 18), pick your cards and turn on Run Immediately.",
                                de: "Unter iOS 26 oder älter baust du sie in Kurzbefehle: Automation, dann +, wähle Wallet (Transaktion unter iOS 18), wähle deine Karten und aktiviere Sofort ausführen.",
                                es: "En iOS 26 o anterior, créala en Atajos: Automatización, luego +, elige Wallet (Transacción en iOS 18), escoge tus tarjetas y activa Ejecutar de inmediato.",
                                pt: "No iOS 26 ou anterior, crie no app Atalhos: Automação, depois +, escolha Wallet (Transação no iOS 18), escolha seus cartões e ative Executar imediatamente.",
                                fr: "Sous iOS 26 ou antérieur, créez-la dans Raccourcis : Automatisation, puis +, choisissez Wallet (Transaction sous iOS 18), sélectionnez vos cartes et activez Exécuter immédiatement.",
                            }),
                            t({
                                en: "Still on iOS 26 or earlier, add Outlayr's Log a Wallet Transaction action and fill Amount, Merchant and Card from the Shortcut Input.",
                                de: "Noch unter iOS 26 oder älter: Füge die Aktion Log a Wallet Transaction von Outlayr hinzu und fülle Amount, Merchant und Card aus der Kurzbefehl-Eingabe.",
                                es: "Todavía en iOS 26 o anterior, agrega la acción Log a Wallet Transaction de Outlayr y completa Amount, Merchant y Card con la entrada del atajo.",
                                pt: "Ainda no iOS 26 ou anterior, adicione a ação Log a Wallet Transaction do Outlayr e preencha Amount, Merchant e Card com a Entrada do Atalho.",
                                fr: "Toujours sous iOS 26 ou antérieur, ajoutez l'action Log a Wallet Transaction d'Outlayr et remplissez Amount, Merchant et Card depuis l'Entrée du raccourci.",
                            }),
                            t({
                                en: "Pay with Apple Pay. The purchase shows up in Outlayr, filed under the account linked to that card.",
                                de: "Zahle mit Apple Pay. Der Kauf erscheint in Outlayr, abgelegt in dem Konto, das mit dieser Karte verknüpft ist.",
                                es: "Paga con Apple Pay. La compra aparece en Outlayr, en la cuenta asociada a esa tarjeta.",
                                pt: "Pague com Apple Pay. A compra aparece no Outlayr, na conta vinculada a esse cartão.",
                                fr: "Payez avec Apple Pay. L'achat apparaît dans Outlayr, rangé dans le compte lié à cette carte.",
                            }),
                        ],
                        title: ON_IPHONE,
                    },
                    {
                        id: "android",
                        items: [
                            t({
                                en: "Android has no Apple Pay. Open Settings › Integrations › Google Wallet and banks.",
                                de: "Android hat kein Apple Pay. Öffne Einstellungen › Integrationen › Google Wallet und Banken.",
                                es: "Android no tiene Apple Pay. Abre Configuración › Integraciones › Google Wallet y bancos.",
                                pt: "O Android não tem Apple Pay. Abra Ajustes › Integrações › Google Wallet e bancos.",
                                fr: "Android n'a pas Apple Pay. Ouvrez Réglages › Intégrations › Google Wallet et banques.",
                            }),
                            t({
                                en: "Tap Allow notification access and turn Outlayr on in Android's settings.",
                                de: "Tippe auf Benachrichtigungszugriff erlauben und aktiviere Outlayr in den Android-Einstellungen.",
                                es: "Toca Permitir acceso a notificaciones y activa Outlayr en la configuración de Android.",
                                pt: "Toque em Permitir acesso às notificações e ative o Outlayr nos ajustes do Android.",
                                fr: "Touchez Autoriser l'accès aux notifications et activez Outlayr dans les réglages d'Android.",
                            }),
                            t({
                                en: "Under Log from, turn on your bank's app. Google Wallet starts on. Under Messages, turn on your bank's sender if it texts you.",
                                de: "Aktiviere unter Erfassen von die App deiner Bank. Google Wallet ist von Anfang an aktiv. Aktiviere unter Nachrichten den Absender deiner Bank, wenn sie dir schreibt.",
                                es: "En Registrar desde, activa la app de tu banco. Google Wallet viene activado. En Mensajes, activa el remitente de tu banco si te escribe por SMS.",
                                pt: "Em Registrar de, ative o app do seu banco. O Google Wallet já vem ativado. Em Mensagens, ative o remetente do seu banco se ele mandar mensagens.",
                                fr: "Sous Saisir depuis, activez l'app de votre banque. Google Wallet est activé d'office. Sous Messages, activez l'expéditeur de votre banque si elle vous envoie des SMS.",
                            }),
                        ],
                        title: ON_ANDROID,
                    },
                ],
                title: t({
                    en: "How does Apple Pay logging work?",
                    de: "Wie funktioniert die Apple-Pay-Erfassung?",
                    es: "¿Cómo funciona el registro con Apple Pay?",
                    pt: "Como funciona o registro com Apple Pay?",
                    fr: "Comment fonctionne l'enregistrement Apple Pay ?",
                }),
            },
            "can-i-track-expenses-in-several-currencies": {
                faq: [
                    {
                        answer: t({
                            en: "Yes. For bolívares you pick the rate per entry: USD (BCV), EUR (BCV), USDT (Binance), or your own rate.",
                            de: "Ja. Bei Bolívares wählst du den Kurs pro Eintrag: USD (BCV), EUR (BCV), USDT (Binance) oder deinen eigenen Kurs.",
                            es: "Sí. Para bolívares eliges la tasa en cada registro: USD (BCV), EUR (BCV), USDT (Binance) o tu propia tasa.",
                            pt: "Sim. Para bolívares, você escolhe a cotação em cada lançamento: USD (BCV), EUR (BCV), USDT (Binance) ou a sua própria cotação.",
                            fr: "Oui. Pour les bolivars, vous choisissez le taux par opération : USD (BCV), EUR (BCV), USDT (Binance) ou votre propre taux.",
                        }),
                        question: t({
                            en: "Can I choose the rate for bolívares?",
                            de: "Kann ich den Kurs für Bolívares selbst wählen?",
                            es: "¿Puedo elegir la tasa para bolívares?",
                            pt: "Posso escolher a cotação do bolívar?",
                            fr: "Puis-je choisir le taux pour les bolivars ?",
                        }),
                    },
                    {
                        answer: t({
                            en: "The free plan keeps accounts in 2 currencies. Outlayr Pro has no limit.",
                            de: "Der Gratis-Plan führt Konten in 2 Währungen. Outlayr Pro hat kein Limit.",
                            es: "El plan gratis tiene cuentas en 2 monedas. Outlayr Pro no tiene límite.",
                            pt: "O plano grátis mantém contas em 2 moedas. O Outlayr Pro não tem limite.",
                            fr: "La formule gratuite gère des comptes dans 2 devises. Outlayr Pro n'a aucune limite.",
                        }),
                        question: t({
                            en: "How many currencies does the free plan allow?",
                            de: "Wie viele Währungen erlaubt der Gratis-Plan?",
                            es: "¿Cuántas monedas permite el plan gratis?",
                            pt: "Quantas moedas o plano grátis permite?",
                            fr: "Combien de devises la formule gratuite autorise-t-elle ?",
                        }),
                    },
                ],
                lead: t({
                    en: "Yes. Outlayr supports 165 currencies; each account keeps its own currency and totals convert to your main currency at the rate from the day of each purchase.",
                    de: "Ja. Outlayr unterstützt 165 Währungen; jedes Konto behält seine eigene Währung und die Summen werden zum Kurs des jeweiligen Kauftags in deine Hauptwährung umgerechnet.",
                    es: "Sí. Outlayr admite 165 monedas; cada cuenta tiene su propia moneda y los totales se convierten a tu moneda principal con la tasa del día de cada compra.",
                    pt: "Sim. O Outlayr oferece 165 moedas; cada conta mantém a própria moeda e os totais são convertidos para a sua moeda principal com a cotação do dia de cada compra.",
                    fr: "Oui. Outlayr prend en charge 165 devises ; chaque compte garde sa propre devise et les totaux sont convertis dans votre devise principale au taux du jour de chaque achat.",
                }),
                meta: {
                    description: t({
                        en: "Outlayr tracks expenses in 165 currencies. How to set your main currency, give each account its own, and how totals convert to it.",
                        de: "Outlayr erfasst Ausgaben in 165 Währungen. So legst du deine Hauptwährung fest, gibst jedem Konto eine eigene und siehst, wie die Summen umgerechnet werden.",
                        es: "Outlayr registra gastos en 165 monedas. Cómo elegir tu moneda principal, darle una a cada cuenta y cómo se convierten los totales.",
                        pt: "O Outlayr registra gastos em 165 moedas. Como definir sua moeda principal, dar uma moeda a cada conta e como os totais são convertidos.",
                        fr: "Outlayr suit les dépenses dans 165 devises. Comment définir votre devise principale, en donner une à chaque compte et comment les totaux y sont convertis.",
                    }),
                    title: t({
                        en: "Can I track expenses in several currencies in Outlayr?",
                        de: "Kann ich in Outlayr Ausgaben in mehreren Währungen erfassen?",
                        es: "¿Puedo registrar gastos en varias monedas en Outlayr?",
                        pt: "Posso registrar gastos em várias moedas no Outlayr?",
                        fr: "Puis-je suivre des dépenses en plusieurs devises dans Outlayr ?",
                    }),
                },
                more: [
                    {
                        body: [
                            t({
                                en: "Most rates update every hour; the BCV bolívar rate every two hours and the Binance rate every 30 minutes. A purchase from last Tuesday converts at last Tuesday's rate, so old totals don't move when the rate changes today.",
                                de: "Die meisten Kurse aktualisieren sich jede Stunde; der BCV-Kurs für Bolívares alle zwei Stunden und der Binance-Kurs alle 30 Minuten. Ein Kauf von letztem Dienstag wird zum Kurs von letztem Dienstag umgerechnet, alte Summen verschieben sich also nicht, wenn der Kurs sich heute ändert.",
                                es: "La mayoría de las tasas se actualizan cada hora; la del BCV cada dos horas y la de Binance cada 30 minutos. Una compra del martes pasado se convierte con la tasa del martes pasado, así que los totales viejos no cambian cuando la tasa cambia hoy.",
                                pt: "A maioria das cotações é atualizada a cada hora; a do BCV a cada duas horas e a da Binance a cada 30 minutos. Uma compra da terça passada é convertida pela cotação da terça passada, então os totais antigos não mudam quando a cotação muda hoje.",
                                fr: "La plupart des taux se mettent à jour toutes les heures ; celui du BCV toutes les deux heures et celui de Binance toutes les 30 minutes. Un achat de mardi dernier est converti au taux de mardi dernier, donc les anciens totaux ne bougent pas quand le taux change aujourd'hui.",
                            }),
                            t(LABEL),
                        ],
                        id: "rates",
                        title: t({
                            en: "Which rate is used",
                            de: "Welcher Kurs verwendet wird",
                            es: "Qué tasa se usa",
                            pt: "Qual cotação é usada",
                            fr: "Quel taux est utilisé",
                        }),
                    },
                ],
                related: [
                    "/guides/multi-currency-expense-tracker",
                    "/guides/expense-tracker-venezuela",
                    "/guides/track-money-sent-home",
                ] satisfies PageRef[],
                steps: [
                    {
                        id: "iphone-android",
                        items: [
                            t({
                                en: "Open Settings › Currency and pick your main currency. Totals and insights show in it.",
                                de: "Öffne Einstellungen › Währung und wähle deine Hauptwährung. Summen und Auswertungen erscheinen darin.",
                                es: "Abre Configuración › Moneda y elige tu moneda principal. Los totales y el análisis se muestran en ella.",
                                pt: "Abra Ajustes › Moeda e escolha sua moeda principal. Os totais e as análises aparecem nela.",
                                fr: "Ouvrez Réglages › Devise et choisissez votre devise principale. Les totaux et les analyses s'affichent dans cette devise.",
                            }),
                            t({
                                en: "When you add an account, set its Currency. Cash in dollars and a card in pesos can sit side by side.",
                                de: "Wenn du ein Konto hinzufügst, lege seine Währung fest. Bargeld in Dollar und eine Karte in Pesos können nebeneinander stehen.",
                                es: "Cuando agregues una cuenta, elige su Moneda. Efectivo en dólares y una tarjeta en pesos pueden estar lado a lado.",
                                pt: "Quando você adicionar uma conta, defina a Moeda dela. Dinheiro em dólares e um cartão em pesos podem ficar lado a lado.",
                                fr: "Quand vous ajoutez un compte, définissez sa Devise. Des espèces en dollars et une carte en pesos peuvent coexister.",
                            }),
                            t({
                                en: "Log purchases as usual. Each one keeps its own amount and converts to your main currency at that day's rate.",
                                de: "Erfasse Käufe wie gewohnt. Jeder behält seinen eigenen Betrag und wird zum Kurs dieses Tages in deine Hauptwährung umgerechnet.",
                                es: "Registra tus compras como siempre. Cada una guarda su monto y se convierte a tu moneda principal con la tasa de ese día.",
                                pt: "Registre as compras como sempre. Cada uma mantém o próprio valor e é convertida para a sua moeda principal com a cotação daquele dia.",
                                fr: "Saisissez vos achats comme d'habitude. Chacun garde son montant et est converti dans votre devise principale au taux du jour.",
                            }),
                        ],
                        title: t({
                            en: "On iPhone and Android",
                            de: "Auf iPhone und Android-Geräten",
                            es: "En iPhone y Android",
                            pt: "No iPhone e no Android",
                            fr: "Sur iPhone et Android",
                        }),
                    },
                ],
                title: t({
                    en: "Can I track expenses in several currencies?",
                    de: "Kann ich Ausgaben in mehreren Währungen erfassen?",
                    es: "¿Puedo registrar gastos en varias monedas?",
                    pt: "Posso registrar gastos em várias moedas?",
                    fr: "Puis-je suivre des dépenses en plusieurs devises ?",
                }),
            },
            "does-outlayr-link-my-bank": {
                faq: [
                    {
                        answer: t({
                            en: "Your entries are stored on your phone first. They reach Outlayr's servers only if you sign in and turn on sync, or use a feature that needs the server, such as voice entry or receipt scanning.",
                            de: "Deine Einträge werden zuerst auf deinem Handy gespeichert. Sie erreichen die Server von Outlayr nur, wenn du dich anmeldest und die Synchronisierung aktivierst oder eine Funktion nutzt, die den Server braucht, etwa Spracheingabe oder Belegscan.",
                            es: "Tus registros se guardan primero en tu celular. Solo llegan a los servidores de Outlayr si inicias sesión y activas la sincronización, o si usas una función que necesita el servidor, como dictar o escanear recibos.",
                            pt: "Seus lançamentos ficam primeiro no seu celular. Eles só chegam aos servidores do Outlayr se você entrar na conta e ativar a sincronização, ou usar um recurso que precisa do servidor, como lançamento por voz ou leitura de recibo.",
                            fr: "Vos opérations sont d'abord stockées sur votre téléphone. Elles n'atteignent les serveurs d'Outlayr que si vous vous connectez et activez la synchronisation, ou si vous utilisez une fonction qui a besoin du serveur, comme la saisie vocale ou le scan de tickets.",
                        }),
                        question: t({
                            en: "Where is my data kept?",
                            de: "Wo werden meine Daten gespeichert?",
                            es: "¿Dónde se guardan mis datos?",
                            pt: "Onde ficam os meus dados?",
                            fr: "Où sont conservées mes données ?",
                        }),
                    },
                ],
                lead: t({
                    en: "Only if you choose to. With Pro + Banking, you can link accounts at banks in the US and Canada through Stripe. Pro bought before November 30, 2026 and a bank sync add-on bought before December 1, 2026 keep linked banks too. Outlayr never sees your bank login, and files transactions into your synced ledger as entries. Without a link, you log purchases yourself or import a file. Outlayr is the expense tracker that doesn't need your bank: log by sentence, voice, receipt or Apple Pay, in any of 165 currencies.",
                    de: "Nur wenn du es willst. Mit Pro + Banking kannst du Konten bei Banken in den USA und Kanada über Stripe verknüpfen. Ein Pro, das vor dem 30. November 2026 gekauft wurde, und ein Bank-Sync-Add-on, das vor dem 1. Dezember 2026 gekauft wurde, behalten ebenfalls verknüpfte Banken. Outlayr sieht deinen Bank-Login nie und legt Transaktionen als Einträge in deinem synchronisierten Haushaltsbuch ab. Ohne Verknüpfung erfasst du deine Käufe selbst oder importierst eine Datei. Outlayr ist der Ausgaben-Tracker, der dein Bankkonto nicht braucht: Erfasse per Satz, Sprache, Beleg oder Apple Pay, in jeder von 165 Währungen.",
                    es: "Solo si tú quieres. Con Pro + Banking, puedes vincular cuentas de bancos de EE. UU. y Canadá a través de Stripe. El Pro comprado antes del 30 de noviembre de 2026 y el complemento de sincronización bancaria comprado antes del 1 de diciembre de 2026 también conservan los bancos vinculados. Outlayr nunca ve tus datos de acceso al banco y registra los movimientos como entradas en tu registro sincronizado. Sin vincular, registras tus compras tú mismo o importas un archivo. Outlayr es la app de gastos que no necesita tu banco: registras con una frase, con tu voz, con un recibo o con Apple Pay, en cualquiera de 165 monedas.",
                    pt: "Só se você quiser. Com o Pro + Banking, você pode vincular contas em bancos dos EUA e do Canadá pelo Stripe. O Pro comprado antes de 30 de novembro de 2026 e o complemento de sincronização bancária comprado antes de 1 de dezembro de 2026 também mantêm os bancos vinculados. O Outlayr nunca vê o login do seu banco e lança as transações como registros no seu registro sincronizado. Sem vínculo, você registra as compras ou importa um arquivo. O Outlayr é o app de gastos que não precisa do seu banco: registre por frase, voz, recibo ou Apple Pay, em qualquer uma de 165 moedas.",
                    fr: "Seulement si vous le souhaitez. Avec Pro + Banking, vous pouvez lier des comptes dans des banques aux États-Unis et au Canada via Stripe. Un Pro acheté avant le 30 novembre 2026 et un module de synchronisation bancaire acheté avant le 1er décembre 2026 gardent aussi leurs banques liées. Outlayr ne voit jamais vos identifiants bancaires et classe les transactions comme opérations dans votre journal synchronisé. Sans lien, vous saisissez vos achats vous-même ou importez un fichier. Outlayr est l'app de suivi des dépenses qui n'a pas besoin de votre banque : saisissez par phrase, voix, ticket ou Apple Pay, dans l'une des 165 devises.",
                }),
                meta: {
                    description: t({
                        en: "Linking a bank is optional and needs Pro + Banking, earlier Pro or an earlier bank sync add-on. How to log purchases without a bank connection and import past spending from a CSV or a PDF.",
                        de: "Eine Bank zu verknüpfen ist optional und braucht Pro + Banking, ein früheres Pro oder ein früheres Bank-Sync-Add-on. So erfasst du Käufe ohne Bankverbindung und importierst vergangene Ausgaben aus einer CSV oder einem PDF.",
                        es: "Vincular un banco es opcional y requiere Pro + Banking, un Pro anterior o un complemento de sincronización bancaria anterior. Cómo registrar compras sin conexión bancaria e importar gastos pasados desde un CSV o un PDF.",
                        pt: "Vincular um banco é opcional e exige o Pro + Banking, um Pro anterior ou um complemento de sincronização bancária anterior. Como registrar compras sem conexão bancária e importar gastos passados de um CSV ou PDF.",
                        fr: "Lier une banque est facultatif et nécessite Pro + Banking, un Pro antérieur ou un module de synchronisation bancaire antérieur. Comment saisir des achats sans connexion bancaire et importer des dépenses passées depuis un CSV ou un PDF.",
                    }),
                    title: t({
                        en: "Does Outlayr link my bank account?",
                        de: "Verknüpft Outlayr mein Bankkonto?",
                        es: "¿Outlayr se conecta a mi cuenta del banco?",
                        pt: "O Outlayr vincula a minha conta bancária?",
                        fr: "Outlayr lie-t-il mon compte bancaire ?",
                    }),
                },
                related: [
                    "/guides/budget-app-without-bank-account",
                    "/guides/how-to-track-expenses",
                    "/guides/apple-pay-expense-tracker",
                ] satisfies PageRef[],
                steps: [
                    {
                        id: "log",
                        items: [
                            t({
                                en: "Tap + to log a purchase: fill in the sentence, speak it, or scan the receipt.",
                                de: "Tippe auf +, um einen Kauf zu erfassen: Schreib den Satz, sprich ihn ein oder scanne den Beleg.",
                                es: "Toca + para registrar una compra: llena la frase, díctala o escanea el recibo.",
                                pt: "Toque em + para registrar uma compra: escreva a frase, dite ou escaneie o recibo.",
                                fr: "Touchez + pour saisir un achat : écrivez la phrase, dictez-la ou scannez le ticket.",
                            }),
                            t({
                                en: "On iPhone, turn on Apple Pay logging in Settings › Integrations › Apple Pay.",
                                de: "Aktiviere auf dem iPhone die Apple-Pay-Erfassung in Einstellungen › Integrationen › Apple Pay.",
                                es: "En iPhone, activa el registro con Apple Pay en Configuración › Integraciones › Apple Pay.",
                                pt: "No iPhone, ative o registro com Apple Pay em Ajustes › Integrações › Apple Pay.",
                                fr: "Sur iPhone, activez l'enregistrement Apple Pay dans Réglages › Intégrations › Apple Pay.",
                            }),
                            t({
                                en: "On Android, let Outlayr read your bank's notifications in Settings › Integrations › Google Wallet and banks.",
                                de: "Erlaube Outlayr auf Android, die Benachrichtigungen deiner Bank zu lesen, in Einstellungen › Integrationen › Google Wallet und Banken.",
                                es: "En Android, deja que Outlayr lea las notificaciones de tu banco en Configuración › Integraciones › Google Wallet y bancos.",
                                pt: "No Android, deixe o Outlayr ler as notificações do seu banco em Ajustes › Integrações › Google Wallet e bancos.",
                                fr: "Sur Android, laissez Outlayr lire les notifications de votre banque dans Réglages › Intégrations › Google Wallet et banques.",
                            }),
                        ],
                        title: t({
                            en: "Log without a bank connection",
                            de: "Erfassen ohne Bankverbindung",
                            es: "Registra sin conexión bancaria",
                            pt: "Registrar sem conexão bancária",
                            fr: "Saisir sans connexion bancaire",
                        }),
                    },
                    {
                        id: "import",
                        items: [
                            t({
                                en: "Download a CSV of your transactions from your bank's website or app.",
                                de: "Lade eine CSV deiner Transaktionen von der Webseite oder der App deiner Bank herunter.",
                                es: "Descarga un CSV de tus movimientos desde la web o la app de tu banco.",
                                pt: "Baixe um CSV das suas transações no site ou no app do seu banco.",
                                fr: "Téléchargez un CSV de vos transactions depuis le site ou l'app de votre banque.",
                            }),
                            t({
                                en: "In Outlayr, open Settings › Data › Import and choose CSV file. CSV import is free.",
                                de: "Öffne in Outlayr Einstellungen › Daten › Importieren und wähle CSV-Datei. Der CSV-Import ist gratis.",
                                es: "En Outlayr, abre Configuración › Datos › Importar y elige Archivo CSV. Importar CSV es gratis.",
                                pt: "No Outlayr, abra Ajustes › Dados › Importar e escolha Arquivo CSV. A importação de CSV é grátis.",
                                fr: "Dans Outlayr, ouvrez Réglages › Données › Importer et choisissez Fichier CSV. L'import CSV est gratuit.",
                            }),
                            t({
                                en: "With Pro, choose Bank statement PDF to import a statement as your bank sends it.",
                                de: "Mit Pro wählst du Kontoauszug als PDF, um einen Auszug so zu importieren, wie deine Bank ihn schickt.",
                                es: "Con Pro, elige PDF de estado de cuenta para importar el estado de cuenta tal como te lo manda tu banco.",
                                pt: "Com o Pro, escolha Extrato bancário em PDF para importar o extrato como o seu banco envia.",
                                fr: "Avec Pro, choisissez Relevé bancaire PDF pour importer un relevé tel que votre banque l'envoie.",
                            }),
                            t({
                                en: "Duplicates are skipped, so importing the same file twice doesn't double your spending.",
                                de: "Duplikate werden übersprungen, dieselbe Datei zweimal zu importieren verdoppelt deine Ausgaben also nicht.",
                                es: "Los duplicados se saltan, así que importar el mismo archivo dos veces no duplica tus gastos.",
                                pt: "As duplicatas são ignoradas, então importar o mesmo arquivo duas vezes não dobra os seus gastos.",
                                fr: "Les doublons sont ignorés, donc importer deux fois le même fichier ne double pas vos dépenses.",
                            }),
                        ],
                        title: t({
                            en: "Bring in past spending",
                            de: "Vergangene Ausgaben übernehmen",
                            es: "Trae tus gastos pasados",
                            pt: "Traga os gastos do passado",
                            fr: "Reprendre les dépenses passées",
                        }),
                    },
                ],
                title: t({
                    en: "Does Outlayr link my bank?",
                    de: "Verknüpft Outlayr meine Bank?",
                    es: "¿Outlayr se conecta a mi banco?",
                    pt: "O Outlayr vincula o meu banco?",
                    fr: "Outlayr lie-t-il ma banque ?",
                }),
            },
            "how-do-i-add-an-expense-by-voice": {
                faq: [
                    {
                        answer: t({
                            en: "English, Spanish, Portuguese, French and German, the languages the app speaks.",
                            de: "Englisch, Spanisch, Portugiesisch, Französisch und Deutsch, die Sprachen, die die App spricht.",
                            es: "Inglés, español, portugués, francés y alemán, los idiomas de la app.",
                            pt: "Inglês, espanhol, português, francês e alemão, os idiomas que o app fala.",
                            fr: "Anglais, espagnol, portugais, français et allemand, les langues que l'app parle.",
                        }),
                        question: t({
                            en: "Which languages can I speak?",
                            de: "In welchen Sprachen kann ich sprechen?",
                            es: "¿En qué idiomas puedo hablar?",
                            pt: "Em quais idiomas posso falar?",
                            fr: "Dans quelles langues puis-je parler ?",
                        }),
                    },
                    {
                        answer: t({
                            en: "ElevenLabs turns the recording into text and Anthropic reads the purchase out of it, only after you allow it.",
                            de: "ElevenLabs wandelt die Aufnahme in Text um und Anthropic liest daraus den Kauf, erst nachdem du es erlaubst.",
                            es: "ElevenLabs convierte la grabación en texto y Anthropic lee la compra a partir de él, solo después de que lo permitas.",
                            pt: "A ElevenLabs transforma a gravação em texto e a Anthropic lê a compra a partir dele, só depois que você permite.",
                            fr: "ElevenLabs transforme l'enregistrement en texte et Anthropic en extrait l'achat, seulement après votre autorisation.",
                        }),
                        question: t({
                            en: "Where does my voice go?",
                            de: "Wohin geht meine Stimme?",
                            es: "¿A dónde va mi voz?",
                            pt: "Para onde vai a minha voz?",
                            fr: "Où va ma voix ?",
                        }),
                    },
                ],
                lead: t({
                    en: "Tap +, choose Speak an entry and say the purchase, like “25 dollars at the pharmacy with my Visa”; Outlayr fills in the amount, merchant, category and account. The free plan includes 30 voice entries a month, shared with payment notifications and receipt scans, and Pro has no monthly limit.",
                    de: "Tippe auf +, wähle Eintrag einsprechen und sag den Kauf, etwa „25 Dollar in der Apotheke mit meiner Visa“; Outlayr füllt Betrag, Händler, Kategorie und Konto aus. Der Gratis-Plan enthält 30 Spracheingaben im Monat, geteilt mit Zahlungsbenachrichtigungen und Belegscans, und Pro hat kein Monatslimit.",
                    es: "Toca +, elige Dictar un registro y di la compra, como “25 dólares en la farmacia con mi Visa”; Outlayr llena el monto, el comercio, la categoría y la cuenta. El plan gratis incluye 30 notas de voz al mes, compartidas con las notificaciones de pago y los recibos, y Pro no tiene límite mensual.",
                    pt: "Toque em +, escolha Ditar um lançamento e diga a compra, como “25 dólares na farmácia com o meu Visa”; o Outlayr preenche valor, estabelecimento, categoria e conta. O plano grátis inclui 30 lançamentos por voz por mês, compartilhados com notificações de pagamento e leituras de recibos, e o Pro não tem limite mensal.",
                    fr: "Touchez +, choisissez Dicter une opération et dites l'achat, par exemple « 25 dollars à la pharmacie avec ma Visa » ; Outlayr remplit le montant, le commerçant, la catégorie et le compte. La formule gratuite inclut 30 saisies vocales par mois, partagées avec les notifications de paiement et les scans de tickets, et Pro n'a pas de limite mensuelle.",
                }),
                meta: {
                    description: t({
                        en: "How to add an expense by voice in Outlayr on iPhone and Android, which languages work, and how many the free plan includes.",
                        de: "So fügst du in Outlayr auf iPhone und Android eine Ausgabe per Sprache hinzu, welche Sprachen funktionieren und wie viele der Gratis-Plan enthält.",
                        es: "Cómo agregar un gasto por voz en Outlayr en iPhone y Android, qué idiomas funcionan y cuántos registros incluye el plan gratis.",
                        pt: "Como adicionar um gasto por voz no Outlayr no iPhone e no Android, quais idiomas funcionam e quantos o plano grátis inclui.",
                        fr: "Comment ajouter une dépense à la voix dans Outlayr sur iPhone et Android, quelles langues fonctionnent et combien la formule gratuite en inclut.",
                    }),
                    title: t({
                        en: "How do I add an expense by voice in Outlayr?",
                        de: "Wie füge ich in Outlayr eine Ausgabe per Sprache hinzu?",
                        es: "¿Cómo agrego un gasto por voz en Outlayr?",
                        pt: "Como adiciono um gasto por voz no Outlayr?",
                        fr: "Comment ajouter une dépense à la voix dans Outlayr ?",
                    }),
                },
                related: ["/guides/voice-expense-tracker", "/guides/ai-expense-tracker"] satisfies PageRef[],
                steps: [
                    {
                        id: "iphone-android",
                        items: [
                            t({
                                en: "Sign in or buy Pro. Voice entry runs on Outlayr's server, so it needs an account or Pro.",
                                de: "Melde dich an oder kaufe Pro. Die Spracheingabe läuft auf dem Server von Outlayr und braucht deshalb ein Konto oder Pro.",
                                es: "Inicia sesión o compra Pro. Dictar pasa por el servidor de Outlayr, así que necesita una cuenta o Pro.",
                                pt: "Entre na conta ou compre o Pro. O lançamento por voz roda no servidor do Outlayr, então precisa de uma conta ou do Pro.",
                                fr: "Connectez-vous ou achetez Pro. La saisie vocale passe par le serveur d'Outlayr, elle nécessite donc un compte ou Pro.",
                            }),
                            t({
                                en: "Tap + and choose Speak an entry. The microphone opens right away. On Android, the Voice tile on the home screen widget opens it too.",
                                de: "Tippe auf + und wähle Eintrag einsprechen. Das Mikrofon öffnet sich sofort. Auf Android öffnet es auch die Kachel Sprache im Widget des Startbildschirms.",
                                es: "Toca + y elige Dictar un registro. El micrófono se abre de una vez. En Android, el botón de voz del widget de la pantalla de inicio también lo abre.",
                                pt: "Toque em + e escolha Ditar um lançamento. O microfone abre na hora. No Android, o bloco Voz do widget da tela inicial também abre.",
                                fr: "Touchez + et choisissez Dicter une opération. Le micro s'ouvre tout de suite. Sur Android, la tuile Voix du widget d'écran d'accueil l'ouvre aussi.",
                            }),
                            t({
                                en: "Say the amount, where you bought it and, if you like, the account or the day. Tap Done speaking.",
                                de: "Sag den Betrag, wo du gekauft hast und, wenn du willst, das Konto oder den Tag. Tippe auf Fertig gesprochen.",
                                es: "Di el monto, dónde compraste y, si quieres, la cuenta o el día. Toca Terminé de hablar.",
                                pt: "Diga o valor, onde comprou e, se quiser, a conta ou o dia. Toque em Terminei de falar.",
                                fr: "Dites le montant, où vous avez acheté et, si vous voulez, le compte ou le jour. Touchez J'ai terminé.",
                            }),
                            t({
                                en: "Check the fields that came back, change any of them, and save.",
                                de: "Prüfe die zurückgegebenen Felder, ändere, was du willst, und speichere.",
                                es: "Revisa los campos que salieron, cambia el que quieras y guarda.",
                                pt: "Confira os campos que vieram, altere o que quiser e salve.",
                                fr: "Vérifiez les champs remplis, modifiez ce que vous voulez, puis enregistrez.",
                            }),
                        ],
                        title: t({
                            en: "On iPhone and Android",
                            de: "Auf iPhone und Android-Geräten",
                            es: "En iPhone y Android",
                            pt: "No iPhone e no Android",
                            fr: "Sur iPhone et Android",
                        }),
                    },
                ],
                title: t({
                    en: "How do I add an expense by voice?",
                    de: "Wie füge ich eine Ausgabe per Sprache hinzu?",
                    es: "¿Cómo agrego un gasto por voz?",
                    pt: "Como adiciono um gasto por voz?",
                    fr: "Comment ajouter une dépense à la voix ?",
                }),
            },
            "how-do-i-scan-a-receipt": {
                lead: t({
                    en: "Tap +, choose Scan a receipt, then take a photo or pick one from your library; Outlayr reads the store, date, total, tax, tip and every line. The free plan includes 30 receipt scans a month, shared with payment notifications and voice entries, and Pro has no monthly limit.",
                    de: "Tippe auf +, wähle Beleg scannen und mach dann ein Foto oder wähle eines aus deiner Mediathek; Outlayr liest Geschäft, Datum, Gesamtbetrag, Steuer, Trinkgeld und jede Position. Der Gratis-Plan enthält 30 Belegscans im Monat, geteilt mit Zahlungsbenachrichtigungen und Spracheingaben, und Pro hat kein Monatslimit.",
                    es: "Toca +, elige Escanear un recibo y luego toma una foto o escoge una de tu galería; Outlayr lee la tienda, la fecha, el total, el impuesto, la propina y cada línea. El plan gratis incluye 30 recibos al mes, compartidos con las notificaciones de pago y las notas de voz, y Pro no tiene límite mensual.",
                    pt: "Toque em +, escolha Escanear um recibo e tire uma foto ou escolha uma da sua galeria; o Outlayr lê a loja, a data, o total, o imposto, a gorjeta e cada linha. O plano grátis inclui 30 leituras de recibo por mês, compartilhadas com notificações de pagamento e lançamentos por voz, e o Pro não tem limite mensal.",
                    fr: "Touchez +, choisissez Scanner un ticket, puis prenez une photo ou choisissez-en une dans votre photothèque ; Outlayr lit le magasin, la date, le total, la taxe, le pourboire et chaque ligne. La formule gratuite inclut 30 scans de tickets par mois, partagés avec les notifications de paiement et les saisies vocales, et Pro n'a pas de limite mensuelle.",
                }),
                meta: {
                    description: t({
                        en: "How to scan a receipt in Outlayr on iPhone and Android, what it reads from the photo, and how many scans the free plan includes.",
                        de: "So scannst du in Outlayr auf iPhone und Android einen Beleg, das liest es aus dem Foto und so viele Scans enthält der Gratis-Plan.",
                        es: "Cómo escanear un recibo en Outlayr en iPhone y Android, qué lee de la foto y cuántos escaneos incluye el plan gratis.",
                        pt: "Como escanear um recibo no Outlayr no iPhone e no Android, o que ele lê da foto e quantas leituras o plano grátis inclui.",
                        fr: "Comment scanner un ticket dans Outlayr sur iPhone et Android, ce qu'il lit sur la photo et combien de scans la formule gratuite inclut.",
                    }),
                    title: t({
                        en: "How do I scan a receipt in Outlayr?",
                        de: "Wie scanne ich in Outlayr einen Beleg?",
                        es: "¿Cómo escaneo un recibo en Outlayr?",
                        pt: "Como escaneio um recibo no Outlayr?",
                        fr: "Comment scanner un ticket dans Outlayr ?",
                    }),
                },
                related: ["/guides/receipt-scanner", "/guides/how-to-track-expenses"] satisfies PageRef[],
                steps: [
                    {
                        id: "iphone-android",
                        items: [
                            t({
                                en: "Sign in or buy Pro. Scanning runs on Outlayr's server, so it needs an account or Pro.",
                                de: "Melde dich an oder kaufe Pro. Das Scannen läuft auf dem Server von Outlayr und braucht deshalb ein Konto oder Pro.",
                                es: "Inicia sesión o compra Pro. Escanear pasa por el servidor de Outlayr, así que necesita una cuenta o Pro.",
                                pt: "Entre na conta ou compre o Pro. A leitura roda no servidor do Outlayr, então precisa de uma conta ou do Pro.",
                                fr: "Connectez-vous ou achetez Pro. Le scan passe par le serveur d'Outlayr, il nécessite donc un compte ou Pro.",
                            }),
                            t({
                                en: "Tap + and choose Scan a receipt.",
                                de: "Tippe auf + und wähle Beleg scannen.",
                                es: "Toca + y elige Escanear un recibo.",
                                pt: "Toque em + e escolha Escanear um recibo.",
                                fr: "Touchez + et choisissez Scanner un ticket.",
                            }),
                            t({
                                en: "Tap Take a photo, or Library to use a picture you already have.",
                                de: "Tippe auf Foto aufnehmen oder Fotos, um ein Bild zu nehmen, das du schon hast.",
                                es: "Toca Tomar foto, o Galería para usar una foto que ya tengas.",
                                pt: "Toque em Tirar foto, ou Galeria para usar uma foto que você já tem.",
                                fr: "Touchez Prendre une photo, ou Photothèque pour utiliser une image que vous avez déjà.",
                            }),
                            t({
                                en: "Outlayr fills in the merchant, date, currency, total and line items, and suggests a category and account.",
                                de: "Outlayr füllt Händler, Datum, Währung, Gesamtbetrag und Positionen aus und schlägt eine Kategorie und ein Konto vor.",
                                es: "Outlayr llena el comercio, la fecha, la moneda, el total y las líneas, y sugiere una categoría y una cuenta.",
                                pt: "O Outlayr preenche o estabelecimento, a data, a moeda, o total e os itens, e sugere uma categoria e uma conta.",
                                fr: "Outlayr remplit le commerçant, la date, la devise, le total et les lignes, et propose une catégorie et un compte.",
                            }),
                            t({
                                en: "Tap Save, or Edit to change something first. Finish in the form opens the full entry.",
                                de: "Tippe auf Speichern oder auf Bearbeiten, um vorher etwas zu ändern. Im Formular fertigstellen öffnet den vollständigen Eintrag.",
                                es: "Toca Guardar, o Editar para cambiar algo antes. Terminar en el formulario abre el registro completo.",
                                pt: "Toque em Salvar, ou em Editar para mudar algo antes. Terminar no formulário abre o lançamento completo.",
                                fr: "Touchez Enregistrer, ou Modifier pour changer quelque chose d'abord. Terminer dans le formulaire ouvre l'opération complète.",
                            }),
                        ],
                        title: t({
                            en: "On iPhone and Android",
                            de: "Auf iPhone und Android-Geräten",
                            es: "En iPhone y Android",
                            pt: "No iPhone e no Android",
                            fr: "Sur iPhone et Android",
                        }),
                    },
                ],
                title: t({
                    en: "How do I scan a receipt?",
                    de: "Wie scanne ich einen Beleg?",
                    es: "¿Cómo escaneo un recibo?",
                    pt: "Como escaneio um recibo?",
                    fr: "Comment scanner un ticket ?",
                }),
            },
            "how-do-subscription-reminders-work": {
                faq: [
                    {
                        answer: t({
                            en: "No. Subscriptions and their reminders are part of the free plan.",
                            de: "Nein. Abos und ihre Erinnerungen gehören zum Gratis-Plan.",
                            es: "No. Las suscripciones y sus avisos son parte del plan gratis.",
                            pt: "Não. As assinaturas e os lembretes fazem parte do plano grátis.",
                            fr: "Non. Les abonnements et leurs rappels font partie de la formule gratuite.",
                        }),
                        question: t({
                            en: "Do reminders need Pro?",
                            de: "Brauchen Erinnerungen Pro?",
                            es: "¿Los avisos necesitan Pro?",
                            pt: "Os lembretes precisam do Pro?",
                            fr: "Les rappels nécessitent-ils Pro ?",
                        }),
                    },
                    {
                        answer: t({
                            en: "Outlayr logs the charge on its day when you open the app, so the subscription counts in your budget without typing it again.",
                            de: "Outlayr erfasst die Abbuchung an ihrem Tag, wenn du die App öffnest, so zählt das Abo in deinem Budget, ohne dass du es erneut eintippst.",
                            es: "Outlayr registra el cobro en su día cuando abres la app, así que la suscripción cuenta en tu presupuesto sin escribirla de nuevo.",
                            pt: "O Outlayr registra a cobrança no dia dela quando você abre o app, então a assinatura conta no seu orçamento sem você digitar de novo.",
                            fr: "Outlayr enregistre le prélèvement le jour venu quand vous ouvrez l'app, l'abonnement compte donc dans votre budget sans le retaper.",
                        }),
                        question: t({
                            en: "What happens on the charge day?",
                            de: "Was passiert am Tag der Abbuchung?",
                            es: "¿Qué pasa el día del cobro?",
                            pt: "O que acontece no dia da cobrança?",
                            fr: "Que se passe-t-il le jour du prélèvement ?",
                        }),
                    },
                ],
                lead: t({
                    en: "Each subscription can remind you on the day of the charge, or 1, 2 or 3 days or a week before, at the time you choose for reminders. The charge then logs itself on its day.",
                    de: "Jedes Abo kann dich am Tag der Abbuchung erinnern oder 1, 2 oder 3 Tage oder eine Woche vorher, zu der Uhrzeit, die du für Erinnerungen wählst. Danach erfasst sich die Abbuchung an ihrem Tag selbst.",
                    es: "Cada suscripción puede avisarte el día del cobro, o 1, 2 o 3 días o una semana antes, a la hora que elijas para los avisos. Luego el cobro se registra solo en su día.",
                    pt: "Cada assinatura pode avisar você no dia da cobrança, ou 1, 2 ou 3 dias ou uma semana antes, no horário que você escolher para os lembretes. Depois a cobrança se registra sozinha no dia dela.",
                    fr: "Chaque abonnement peut vous rappeler le jour du prélèvement, ou 1, 2 ou 3 jours ou une semaine avant, à l'heure que vous choisissez pour les rappels. Le prélèvement s'enregistre ensuite tout seul le jour venu.",
                }),
                meta: {
                    description: t({
                        en: "How subscription reminders work in Outlayr: when they arrive, how to set one per subscription, and how charges log themselves.",
                        de: "So funktionieren Abo-Erinnerungen in Outlayr: wann sie ankommen, wie du eine pro Abo einstellst und wie Abbuchungen sich selbst erfassen.",
                        es: "Cómo funcionan los avisos de suscripciones en Outlayr: cuándo llegan, cómo poner uno por suscripción y cómo se registran los cobros.",
                        pt: "Como funcionam os lembretes de assinatura no Outlayr: quando chegam, como definir um por assinatura e como as cobranças se registram sozinhas.",
                        fr: "Comment fonctionnent les rappels d'abonnement dans Outlayr : quand ils arrivent, comment en régler un par abonnement et comment les prélèvements s'enregistrent seuls.",
                    }),
                    title: t({
                        en: "How do subscription reminders work in Outlayr?",
                        de: "Wie funktionieren Abo-Erinnerungen in Outlayr?",
                        es: "¿Cómo funcionan los avisos de suscripciones en Outlayr?",
                        pt: "Como funcionam os lembretes de assinatura no Outlayr?",
                        fr: "Comment fonctionnent les rappels d'abonnement dans Outlayr ?",
                    }),
                },
                related: [
                    "/guides/subscription-tracker",
                    "/guides/best-subscription-tracker-apps",
                    "/tools/subscription-cost-calculator",
                ] satisfies PageRef[],
                steps: [
                    {
                        id: "iphone-android",
                        items: [
                            t({
                                en: "Tap + and fill in the subscription as an expense, then tap repeat in the sentence and pick how often it charges: daily, weekly, monthly or yearly.",
                                de: "Tippe auf + und trage das Abo als Ausgabe ein, tippe dann im Satz auf Wiederholung und wähle, wie oft abgebucht wird: täglich, wöchentlich, monatlich oder jährlich.",
                                es: "Toca + y llena la suscripción como un gasto, luego toca repetir en la frase y elige cada cuánto cobra: diario, semanal, mensual o anual.",
                                pt: "Toque em + e preencha a assinatura como um gasto, depois toque em repetir na frase e escolha com que frequência ela cobra: diário, semanal, mensal ou anual.",
                                fr: "Touchez + et saisissez l'abonnement comme une dépense, puis touchez répéter dans la phrase et choisissez la fréquence : quotidien, hebdomadaire, mensuel ou annuel.",
                            }),
                            t({
                                en: "Under Remind Me, pick on the day, 1, 2 or 3 days before, or 1 week before.",
                                de: "Wähle unter Erinnern am selben Tag, 1, 2 oder 3 Tage vorher oder 1 Woche vorher.",
                                es: "En Recordarme, elige el mismo día, 1, 2 o 3 días antes, o 1 semana antes.",
                                pt: "Em Lembrete, escolha no dia, 1, 2 ou 3 dias antes, ou 1 semana antes.",
                                fr: "Sous Me le rappeler, choisissez le jour même, 1, 2 ou 3 jours avant, ou 1 semaine avant.",
                            }),
                            t({
                                en: "Tap Add Subscription.",
                                de: "Tippe auf Abo hinzufügen.",
                                es: "Toca Agregar suscripción.",
                                pt: "Toque em Adicionar assinatura.",
                                fr: "Touchez Ajouter l'abonnement.",
                            }),
                            t({
                                en: "To turn all of them on or off, open Settings › Notifications › Subscription charges › Warn me before a charge. The reminder arrives at your daily reminder time.",
                                de: "Um alle ein- oder auszuschalten, öffne Einstellungen › Benachrichtigungen › Abo-Abbuchungen › Vor einer Abbuchung warnen. Die Erinnerung kommt zu deiner täglichen Erinnerungszeit.",
                                es: "Para activarlos o apagarlos todos, abre Configuración › Notificaciones › Cobros de suscripciones › Avísame antes de un cobro. El aviso llega a la hora de tu recordatorio diario.",
                                pt: "Para ativar ou desativar todos, abra Ajustes › Notificações › Cobranças de assinaturas › Me avise antes de uma cobrança. O lembrete chega no horário do seu lembrete diário.",
                                fr: "Pour tout activer ou désactiver, ouvrez Réglages › Notifications › Prélèvements d'abonnements › Me prévenir avant un prélèvement. Le rappel arrive à l'heure de votre rappel quotidien.",
                            }),
                        ],
                        title: t({
                            en: "On iPhone and Android",
                            de: "Auf iPhone und Android-Geräten",
                            es: "En iPhone y Android",
                            pt: "No iPhone e no Android",
                            fr: "Sur iPhone et Android",
                        }),
                    },
                ],
                title: t({
                    en: "How do subscription reminders work?",
                    de: "Wie funktionieren Abo-Erinnerungen?",
                    es: "¿Cómo funcionan los avisos de suscripciones?",
                    pt: "Como funcionam os lembretes de assinatura?",
                    fr: "Comment fonctionnent les rappels d'abonnement ?",
                }),
            },
            "how-do-i-track-an-installment-purchase": {
                faq: [
                    {
                        answer: t({
                            en: "No. Outlayr tracks what you owe and when, but you pay in the Cashea or Klarna app as usual.",
                            de: "Nein. Outlayr verfolgt, was du schuldest und wann, aber du zahlst wie gewohnt in der App von Cashea oder Klarna.",
                            es: "No. Outlayr sigue lo que debes y cuándo, pero pagas en la app de Cashea o Klarna como siempre.",
                            pt: "Não. O Outlayr acompanha o que você deve e quando, mas você paga no app da Cashea ou da Klarna como sempre.",
                            fr: "Non. Outlayr suit ce que vous devez et quand, mais vous payez dans l'app Cashea ou Klarna comme d'habitude.",
                        }),
                        question: t({
                            en: "Can I pay my cuota from Outlayr?",
                            de: "Kann ich meine Rate aus Outlayr bezahlen?",
                            es: "¿Puedo pagar mi cuota desde Outlayr?",
                            pt: "Posso pagar minha parcela pelo Outlayr?",
                            fr: "Puis-je payer mon échéance depuis Outlayr ?",
                        }),
                    },
                    {
                        answer: t({
                            en: "The free plan tracks 2 installment apps, with as many orders as you like in each. Outlayr Pro has no limit.",
                            de: "Der Gratis-Plan verfolgt 2 Raten-Apps, in jeder so viele Bestellungen, wie du willst. Outlayr Pro hat kein Limit.",
                            es: "El plan gratis sigue 2 apps de cuotas, con todas las órdenes que quieras en cada una. Outlayr Pro no tiene límite.",
                            pt: "O plano grátis acompanha 2 apps de parcelamento, com quantos pedidos você quiser em cada um. O Outlayr Pro não tem limite.",
                            fr: "La formule gratuite suit 2 apps de paiement échelonné, avec autant de commandes que vous voulez dans chacune. Outlayr Pro n'a aucune limite.",
                        }),
                        question: t({
                            en: "How many installment apps does the free plan track?",
                            de: "Wie viele Raten-Apps verfolgt der Gratis-Plan?",
                            es: "¿Cuántas apps de cuotas sigue el plan gratis?",
                            pt: "Quantos apps de parcelamento o plano grátis acompanha?",
                            fr: "Combien d'apps de paiement échelonné la formule gratuite suit-elle ?",
                        }),
                    },
                ],
                lead: t({
                    en: "Tap +, choose Buy in installments, pick Cashea, Klarna or your app, and enter the price, the upfront and the schedule; Outlayr lists each cuota with its due date. The free plan tracks 2 installment apps, and Pro has no limit.",
                    de: "Tippe auf +, wähle Auf Raten kaufen, nimm Cashea, Klarna oder deine App und gib Preis, Anzahlung und Zeitplan ein; Outlayr listet jede Rate mit ihrem Fälligkeitsdatum. Der Gratis-Plan verfolgt 2 Raten-Apps, und Pro hat kein Limit.",
                    es: "Toca +, elige Comprar en cuotas, escoge Cashea, Klarna o tu app, y escribe el precio, la inicial y el calendario; Outlayr muestra cada cuota con su fecha. El plan gratis sigue 2 apps de cuotas, y Pro no tiene límite.",
                    pt: "Toque em +, escolha Comprar parcelado, selecione Cashea, Klarna ou seu app, e informe o preço, a entrada e o cronograma; o Outlayr lista cada parcela com a data de vencimento. O plano grátis acompanha 2 apps de parcelamento, e o Pro não tem limite.",
                    fr: "Touchez +, choisissez Payer en plusieurs fois, sélectionnez Cashea, Klarna ou votre app, et saisissez le prix, l'acompte et l'échéancier ; Outlayr liste chaque échéance avec sa date. La formule gratuite suit 2 apps de paiement échelonné, et Pro n'a aucune limite.",
                }),
                meta: {
                    description: t({
                        en: "How to track a Cashea, Klarna, or other buy now, pay later purchase in Outlayr: each cuota, reminders, late fees, and imports.",
                        de: "So verfolgst du einen Kauf bei Cashea, Klarna oder einer anderen Buy-now-pay-later-App in Outlayr: jede Rate, Erinnerungen, Verzugsgebühren und Importe.",
                        es: "Cómo registrar una compra en Cashea, Klarna u otra app de cuotas en Outlayr: cada cuota, avisos, recargos e importar una orden.",
                        pt: "Como acompanhar uma compra na Cashea, na Klarna ou em outro app de parcelamento no Outlayr: cada parcela, lembretes, multas e importações.",
                        fr: "Comment suivre un achat Cashea, Klarna ou autre paiement échelonné dans Outlayr : chaque échéance, les rappels, les frais de retard et les imports.",
                    }),
                    title: t({
                        en: "How do I track a Cashea or Klarna purchase in Outlayr?",
                        de: "Wie verfolge ich in Outlayr einen Kauf bei Cashea oder Klarna?",
                        es: "¿Cómo registro una compra en Cashea o Klarna en Outlayr?",
                        pt: "Como acompanho uma compra na Cashea ou na Klarna no Outlayr?",
                        fr: "Comment suivre un achat Cashea ou Klarna dans Outlayr ?",
                    }),
                },
                related: [
                    "/guides/how-to-pay-cashea",
                    "/tools/installment-calculator",
                    "/guides/expense-tracker-venezuela",
                ] satisfies PageRef[],
                steps: [
                    {
                        id: "iphone-android",
                        items: [
                            t({
                                en: "Tap + and choose Buy in installments.",
                                de: "Tippe auf + und wähle Auf Raten kaufen.",
                                es: "Toca + y elige Comprar en cuotas.",
                                pt: "Toque em + e escolha Comprar parcelado.",
                                fr: "Touchez + et choisissez Payer en plusieurs fois.",
                            }),
                            t({
                                en: "Pick the app. Outlayr lists the ones used in your country, such as Cashea, Krece and Lysto in Venezuela, or Klarna and Afterpay in the US. If yours isn't there, use Other.",
                                de: "Wähle die App. Outlayr listet die in deinem Land genutzten, etwa Cashea, Krece und Lysto in Venezuela oder Klarna und Afterpay in den USA. Wenn deine nicht dabei ist, nimm Andere.",
                                es: "Escoge la app. Outlayr muestra las de tu país, como Cashea, Krece y Lysto en Venezuela, o Klarna y Afterpay en Estados Unidos. Si la tuya no está, usa Otra.",
                                pt: "Escolha o app. O Outlayr lista os usados no seu país, como Cashea, Krece e Lysto na Venezuela, ou Klarna e Afterpay nos EUA. Se o seu não estiver lá, use Outro.",
                                fr: "Choisissez l'app. Outlayr liste celles utilisées dans votre pays, comme Cashea, Krece et Lysto au Venezuela, ou Klarna et Afterpay aux États-Unis. Si la vôtre n'y est pas, utilisez Autre.",
                            }),
                            t({
                                en: "Enter the price, what you paid upfront, how many cuotas, how often they're due and the first due date.",
                                de: "Gib den Preis ein, was du angezahlt hast, wie viele Raten, wie oft sie fällig werden und das erste Fälligkeitsdatum.",
                                es: "Escribe el precio, lo que pagaste de inicial, cuántas cuotas, cada cuánto vencen y la primera fecha.",
                                pt: "Informe o preço, quanto você pagou de entrada, quantas parcelas, com que frequência vencem e a primeira data de vencimento.",
                                fr: "Saisissez le prix, ce que vous avez payé d'avance, le nombre d'échéances, leur fréquence et la première date d'échéance.",
                            }),
                            t({
                                en: "When you pay a cuota in the app, tap it in Outlayr and tap Pay. If you were charged a late fee, tap Add late fee.",
                                de: "Wenn du eine Rate in der App bezahlst, tippe sie in Outlayr an und tippe auf Zahlen. Wenn dir eine Verzugsgebühr berechnet wurde, tippe auf Verzugsgebühr hinzufügen.",
                                es: "Cuando pagues una cuota en la app, tócala en Outlayr y toca Pagar. Si te cobraron un recargo, toca Agregar recargo.",
                                pt: "Quando você pagar uma parcela no app, toque nela no Outlayr e toque em Pagar. Se cobraram uma multa por atraso, toque em Adicionar multa.",
                                fr: "Quand vous payez une échéance dans l'app, touchez-la dans Outlayr et touchez Payer. Si des frais de retard vous ont été facturés, touchez Ajouter des frais de retard.",
                            }),
                            t({
                                en: "For a reminder, open Settings › Notifications › Installments and turn on Remind me the day before. It's off until you do.",
                                de: "Für eine Erinnerung öffne Einstellungen › Benachrichtigungen › Raten und aktiviere Am Tag vorher erinnern. Sie ist aus, bis du das tust.",
                                es: "Para que te avise, abre Configuración › Notificaciones › Cuotas y activa Avísame el día antes. Está apagado hasta que lo actives.",
                                pt: "Para um lembrete, abra Ajustes › Notificações › Parcelas e ative Me avise no dia anterior. Fica desativado até você ativar.",
                                fr: "Pour un rappel, ouvrez Réglages › Notifications › Échéances et activez Me rappeler la veille. Il est désactivé tant que vous ne le faites pas.",
                            }),
                        ],
                        title: t({
                            en: "On iPhone and Android",
                            de: "Auf iPhone und Android-Geräten",
                            es: "En iPhone y Android",
                            pt: "No iPhone e no Android",
                            fr: "Sur iPhone et Android",
                        }),
                    },
                ],
                more: [
                    {
                        body: [
                            t({
                                en: "An order you started before Outlayr can be read from screenshots of its payment plan, up to 5 at a time. Each import uses one of the free plan's 30 entries a month.",
                                de: "Eine Bestellung, die du vor Outlayr begonnen hast, kann aus Screenshots ihres Zahlungsplans gelesen werden, bis zu 5 auf einmal. Jeder Import verbraucht einen der 30 Einträge im Monat des Gratis-Plans.",
                                es: "Una orden que empezaste antes de Outlayr se puede leer desde capturas de su plan de pagos, hasta 5 a la vez. Cada importación usa uno de los 30 registros al mes del plan gratis.",
                                pt: "Um pedido que você começou antes do Outlayr pode ser lido a partir de capturas de tela do plano de pagamento, até 5 por vez. Cada importação usa um dos 30 lançamentos por mês do plano grátis.",
                                fr: "Une commande commencée avant Outlayr peut être lue à partir de captures d'écran de son échéancier, jusqu'à 5 à la fois. Chaque import utilise une des 30 opérations par mois de la formule gratuite.",
                            }),
                        ],
                        id: "existing-orders",
                        title: t({
                            en: "An order already in progress",
                            de: "Eine Bestellung, die schon läuft",
                            es: "Una orden que ya va por la mitad",
                            pt: "Um pedido já em andamento",
                            fr: "Une commande déjà en cours",
                        }),
                    },
                ],
                title: t({
                    en: "How do I track a Cashea or Klarna installment purchase?",
                    de: "Wie verfolge ich einen Ratenkauf bei Cashea oder Klarna?",
                    es: "¿Cómo registro una compra en cuotas de Cashea o Klarna?",
                    pt: "Como acompanho uma compra parcelada na Cashea ou na Klarna?",
                    fr: "Comment suivre un achat échelonné Cashea ou Klarna ?",
                }),
            },
        },
    },
    key: "help",
} satisfies Dictionary;

export default help;

import { insert, t } from "intlayer";
import type { Dictionary } from "intlayer";

const same = (text: string) => t({ en: text, de: text, es: text, pt: text, fr: text });

// Sentences use {k:…} for a recognised part, {a:…} for the amount and {m:…} for muted glue words.
const landingSections = {
    content: {
        ways: {
            title: t({
                en: "Type it, say it, or snap it.",
                de: "Tippen, sagen oder fotografieren.",
                es: "Escríbelo, dilo o hazle una foto.",
                pt: "Digite, fale ou fotografe.",
                fr: "Tapez-le, dites-le ou photographiez-le.",
            }),
            lead: t({
                en: "However you paid, logging it takes a few seconds.",
                de: "Egal wie du bezahlt hast, eintragen dauert ein paar Sekunden.",
                es: "Pagues como pagues, apuntarlo lleva unos segundos.",
                pt: "Não importa como você pagou, registrar leva poucos segundos.",
                fr: "Peu importe comment vous avez payé, l'enregistrer prend quelques secondes.",
            }),
            sheet: t({ en: "New", de: "Neu", es: "Nuevo", pt: "Novo", fr: "Nouveau" }),
            add: t({
                en: "Add Transaction",
                de: "Buchung hinzufügen",
                es: "Añadir movimiento",
                pt: "Adicionar transação",
                fr: "Ajouter la transaction",
            }),
            listening: t({ en: "Listening", de: "Hört zu", es: "Escuchando", pt: "Ouvindo", fr: "J'écoute" }),
            type: {
                name: t({ en: "Type it.", de: "Tippen.", es: "Escríbelo.", pt: "Digite.", fr: "Tapez-le." }),
                line: t({
                    en: "Write it like a text message.",
                    de: "Schreib es wie eine Nachricht.",
                    es: "Escríbelo como un mensaje.",
                    pt: "Escreva como uma mensagem.",
                    fr: "Écrivez-le comme un message.",
                }),
                sentence: t({
                    en: "{k:Coffee}",
                    de: "{k:Kaffee}",
                    es: "{k:Café}",
                    pt: "{k:Café}",
                    fr: "{k:Café}",
                }),
                chips: [
                    t({ en: "Coffee", de: "Kaffee", es: "Café", pt: "Café", fr: "Café" }),
                    t({ en: "split", de: "teilen", es: "dividir", pt: "dividir", fr: "partager" }),
                    t({ en: "repeat", de: "wiederholen", es: "repetir", pt: "repetir", fr: "répéter" }),
                ],
            },
            say: {
                name: t({ en: "Say it.", de: "Sagen.", es: "Dilo.", pt: "Fale.", fr: "Dites-le." }),
                line: t({
                    en: "Say it out loud. Outlayr writes it down for you.",
                    de: "Sag es laut. Outlayr schreibt es für dich auf.",
                    es: "Dilo en voz alta. Outlayr lo apunta por ti.",
                    pt: "Fale em voz alta. O Outlayr anota para você.",
                    fr: "Dites-le à voix haute. Outlayr le note pour vous.",
                }),
                sentence: t({
                    en: "{k:Taxi}{m: to the }{k:airport}, {a:38}",
                    de: "{k:Taxi}{m: zum }{k:Flughafen}, {a:38}",
                    es: "{k:Taxi}{m: al }{k:aeropuerto}, {a:38}",
                    pt: "{k:Táxi}{m: para o }{k:aeroporto}, {a:38}",
                    fr: "{k:Taxi}{m: pour l'}{k:aéroport}, {a:38}",
                }),
                chips: [
                    t({ en: "Transport", de: "Mobilität", es: "Transporte", pt: "Transporte", fr: "Transport" }),
                    t({ en: "note", de: "Notiz", es: "nota", pt: "nota", fr: "note" }),
                ],
            },
            snap: {
                name: t({
                    en: "Snap it.",
                    de: "Fotografieren.",
                    es: "Hazle una foto.",
                    pt: "Fotografe.",
                    fr: "Photographiez-le.",
                }),
                line: t({
                    en: "Take a photo of the receipt. Outlayr reads the store, the date, the total and every line.",
                    de: "Mach ein Foto vom Beleg. Outlayr liest Geschäft, Datum, Summe und jede Zeile.",
                    es: "Hazle una foto al tique. Outlayr lee la tienda, la fecha, el total y cada línea.",
                    pt: "Tire uma foto do recibo. O Outlayr lê a loja, a data, o total e cada linha.",
                    fr: "Prenez le ticket en photo. Outlayr lit le magasin, la date, le total et chaque ligne.",
                }),
                sentence: insert(
                    t({
                        en: "Spent {{amount}} at {{merchant}}",
                        de: "{{amount}} bei {{merchant}} ausgegeben",
                        es: "Gasté {{amount}} en {{merchant}}",
                        pt: "Gastei {{amount}} em {{merchant}}",
                        fr: "{{amount}} dépensés chez {{merchant}}",
                    })
                ),
                chips: [
                    t({ en: "Groceries", de: "Lebensmittel", es: "Supermercado", pt: "Mercado", fr: "Courses" }),
                    t({ en: "6 lines", de: "6 Zeilen", es: "6 líneas", pt: "6 linhas", fr: "6 lignes" }),
                    t({ en: "attach", de: "anhängen", es: "adjuntar", pt: "anexar", fr: "joindre" }),
                ],
            },
        },
        insights: {
            eyebrow: t({ en: "Insights", de: "Einblicke", es: "Resumen", pt: "Resumo", fr: "Bilan" }),
            title: t({
                en: "See where the week went.",
                de: "Sieh, wo die Woche geblieben ist.",
                es: "Mira a dónde se fue la semana.",
                pt: "Veja para onde foi a semana.",
                fr: "Voyez où est passée la semaine.",
            }),
            lead: t({
                en: "Every week, Outlayr tells you in plain words what you spent and what changed since last week.",
                de: "Jede Woche sagt dir Outlayr in klaren Worten, was du ausgegeben hast und was sich seit letzter Woche geändert hat.",
                es: "Cada semana, Outlayr te cuenta con palabras sencillas cuánto gastaste y qué cambió desde la semana pasada.",
                pt: "Toda semana, o Outlayr diz em palavras simples quanto você gastou e o que mudou desde a semana passada.",
                fr: "Chaque semaine, Outlayr vous dit simplement ce que vous avez dépensé et ce qui a changé depuis la semaine dernière.",
            }),
            verdicts: [
                t({
                    en: "You’re spending less than usual.",
                    de: "Du gibst weniger aus als sonst.",
                    es: "Estás gastando menos de lo habitual.",
                    pt: "Você está gastando menos que o normal.",
                    fr: "Vous dépensez moins que d'habitude.",
                }),
                t({
                    en: "Groceries ran out on 10 Sep, 20 days early.",
                    de: "Lebensmittel war am 10. Sep. aufgebraucht, 20 Tage zu früh.",
                    es: "Supermercado se agotó el 10 sep., 20 días antes.",
                    pt: "Mercado acabou em 10 set., 20 dias antes.",
                    fr: "Courses épuisé le 10 sept., 20 jours plus tôt.",
                }),
            ],
            subscriptionVerdict: insert(
                t({
                    en: "8 subscriptions cost you {{amount}} a month.",
                    de: "8 Abos kosten dich {{amount}} im Monat.",
                    es: "8 suscripciones te cuestan {{amount}} al mes.",
                    pt: "8 assinaturas custam {{amount}} por mês.",
                    fr: "8 abonnements vous coûtent {{amount}} par mois.",
                })
            ),
        },
        budgets: {
            eyebrow: t({ en: "Budgets", de: "Budgets", es: "Presupuestos", pt: "Orçamentos", fr: "Budgets" }),
            title: t({
                en: "Know before you overspend.",
                de: "Wisse es, bevor du zu viel ausgibst.",
                es: "Entérate antes de pasarte.",
                pt: "Saiba antes de estourar.",
                fr: "Sachez-le avant de trop dépenser.",
            }),
            lead: t({
                en: "The chart shows where the month ends at your current pace, not just what's left. Each category gets its own heads-up.",
                de: "Das Diagramm zeigt, wo der Monat bei deinem Tempo endet, nicht nur, was übrig ist. Jede Kategorie bekommt ihre eigene Vorwarnung.",
                es: "El gráfico muestra dónde acaba el mes a tu ritmo, no solo lo que queda. Cada categoría te avisa por su cuenta.",
                pt: "O gráfico mostra onde o mês termina no seu ritmo, não só o que sobra. Cada categoria tem seu próprio aviso.",
                fr: "Le graphique montre où le mois se termine à votre rythme, pas seulement ce qui reste. Chaque catégorie a sa propre alerte.",
            }),
            quoteBefore: t({
                en: "Still solvent, but on this pace the period ends ",
                de: "Noch im Plus, aber bei diesem Tempo endet der Zeitraum mit ",
                es: "Aún vas bien, pero a este ritmo el periodo acaba con ",
                pt: "Ainda no azul, mas nesse ritmo o período termina com ",
                fr: "Encore dans le vert, mais à ce rythme la période se termine avec ",
            }),
            quoteTint: insert(
                t({
                    en: "{{amount}} short",
                    de: "{{amount}} Minus",
                    es: "{{amount}} de menos",
                    pt: "{{amount}} a menos",
                    fr: "{{amount}} de moins",
                })
            ),
            quoteAfter: t({
                en: ". Rent took 65% of it.",
                de: ". Die Miete hat 65 % davon geschluckt.",
                es: ". El alquiler se llevó el 65 %.",
                pt: ". O aluguel levou 65%.",
                fr: ". Le loyer en a pris 65 %.",
            }),
        },
        watch: {
            eyebrow: same("Apple Watch"),
            title: t({
                en: "Right on your wrist.",
                de: "Direkt am Handgelenk.",
                es: "En tu muñeca.",
                pt: "No seu pulso.",
                fr: "Directement au poignet.",
            }),
            lead: t({
                en: "See what you've spent today and what's left this month at a glance. Tap + to log an expense without reaching for your phone.",
                de: "Sieh auf einen Blick, was du heute ausgegeben hast und was diesen Monat übrig ist. Tipp auf +, um eine Ausgabe einzutragen, ohne zum Handy zu greifen.",
                es: "Mira de un vistazo cuánto llevas hoy y cuánto te queda este mes. Toca + para apuntar un gasto sin sacar el celular.",
                pt: "Veja num relance quanto gastou hoje e quanto sobra no mês. Toque em + para registrar um gasto sem pegar o celular.",
                fr: "Voyez d'un coup d'œil ce que vous avez dépensé aujourd'hui et ce qu'il reste ce mois-ci. Touchez + pour noter une dépense sans sortir votre téléphone.",
            }),
            points: [
                t({
                    en: "Today's spending and what's left, always on your wrist.",
                    de: "Die Ausgaben von heute und was übrig ist, immer am Handgelenk.",
                    es: "Lo gastado hoy y lo que queda, siempre en tu muñeca.",
                    pt: "O gasto de hoje e o que sobra, sempre no pulso.",
                    fr: "Les dépenses du jour et ce qu'il reste, toujours au poignet.",
                }),
                t({
                    en: "Log an expense with +, it's on your phone right away.",
                    de: "Trag mit + eine Ausgabe ein, sie ist sofort auf deinem Handy.",
                    es: "Apunta un gasto con + y aparece al momento en tu celular.",
                    pt: "Registre um gasto com + e ele aparece na hora no celular.",
                    fr: "Notez une dépense avec +, elle arrive aussitôt sur votre téléphone.",
                }),
                t({
                    en: "Plus four widgets on iPhone and six on Android.",
                    de: "Dazu vier Widgets auf dem iPhone und sechs auf Android.",
                    es: "Y además cuatro widgets en iPhone y seis en Android.",
                    pt: "E ainda quatro widgets no iPhone e seis no Android.",
                    fr: "Plus quatre widgets sur iPhone et six sur Android.",
                }),
            ],
            today: t({
                en: "Today · 12 Sep",
                de: "Heute · 12. Sep.",
                es: "Hoy · 12 sep",
                pt: "Hoje · 12 set",
                fr: "Aujourd'hui · 12 sept.",
            }),
            left: t({ en: "Left", de: "Übrig", es: "Queda", pt: "Sobra", fr: "Reste" }),
            spent: t({
                en: "73% spent · this month",
                de: "73 % ausgegeben · diesen Monat",
                es: "73 % gastado · este mes",
                pt: "73% gasto · este mês",
                fr: "73 % dépensé · ce mois-ci",
            }),
            add: t({ en: "Add", de: "Hinzufügen", es: "Añadir", pt: "Adicionar", fr: "Ajouter" }),
            typed: t({
                en: "coffee 3.50",
                de: "Kaffee 3,50",
                es: "café 3,50",
                pt: "café 3,50",
                fr: "café 3,50",
            }),
            coffee: t({ en: "Coffee", de: "Kaffee", es: "Café", pt: "Café", fr: "Café" }),
            logged: t({ en: "Logged", de: "Eingetragen", es: "Apuntado", pt: "Registrado", fr: "Noté" }),
        },
        chores: {
            title: t({
                en: "And the boring parts, handled.",
                de: "Und das Langweilige ist erledigt.",
                es: "Y lo aburrido, resuelto.",
                pt: "E a parte chata, resolvida.",
                fr: "Et les corvées, réglées.",
            }),
            appleWatch: {
                title: t({
                    en: "And on your Apple Watch.",
                    de: "Und auf deiner Apple Watch.",
                    es: "Y en tu Apple Watch.",
                    pt: "E no seu Apple Watch.",
                    fr: "Et sur votre Apple Watch.",
                }),
                line: t({
                    en: "Glance at what's left and log it from your wrist.",
                    de: "Sieh, was übrig ist, und erfasse es am Handgelenk.",
                    es: "Apunta y mira lo que te queda desde la muñeca.",
                    pt: "Aponte e veja o que sobra no pulso.",
                    fr: "Notez et voyez ce qu'il reste depuis votre poignet.",
                }),
            },
            push: {
                line: insert(
                    t({
                        en: "{{name}} charges {{amount}}",
                        de: "{{name}} bucht {{amount}} ab",
                        es: "{{name}} cobra {{amount}}",
                        pt: "{{name}} cobra {{amount}}",
                        fr: "{{name}} débite {{amount}}",
                    })
                ),
                when: [
                    t({ en: "Tomorrow", de: "Morgen", es: "Mañana", pt: "Amanhã", fr: "Demain" }),
                    t({ en: "In 3 days", de: "In 3 Tagen", es: "En 3 días", pt: "Em 3 dias", fr: "Dans 3 jours" }),
                    t({ en: "On Monday", de: "Am Montag", es: "El lunes", pt: "Na segunda", fr: "Lundi" }),
                ],
            },
            bills: {
                title: t({
                    en: "Bills that log themselves.",
                    de: "Rechnungen, die sich selbst eintragen.",
                    es: "Recibos que se apuntan solos.",
                    pt: "Contas que se registram sozinhas.",
                    fr: "Des factures qui se notent toutes seules.",
                }),
                line: t({
                    en: "Rent, bills and subscriptions are added on their day, with a reminder before each charge.",
                    de: "Miete, Rechnungen und Abos werden an ihrem Tag eingetragen, mit einer Erinnerung vor jeder Abbuchung.",
                    es: "El alquiler, los recibos y las suscripciones se apuntan el día que tocan, con un aviso antes de cada cargo.",
                    pt: "Aluguel, contas e assinaturas entram no dia certo, com um lembrete antes de cada cobrança.",
                    fr: "Loyer, factures et abonnements s'ajoutent le bon jour, avec un rappel avant chaque prélèvement.",
                }),
                perMonth: t({ en: "Per month", de: "Pro Monat", es: "Al mes", pt: "Por mês", fr: "Par mois" }),
                rent: t({ en: "Rent", de: "Miete", es: "Alquiler", pt: "Aluguel", fr: "Loyer" }),
                monthly: t({ en: "Monthly", de: "Monatlich", es: "Mensual", pt: "Mensal", fr: "Mensuel" }),
            },
            accounts: {
                title: t({
                    en: "Every account on one page.",
                    de: "Alle Konten auf einer Seite.",
                    es: "Todas tus cuentas en una página.",
                    pt: "Todas as contas numa página.",
                    fr: "Tous vos comptes sur une page.",
                }),
                line: t({
                    en: "Cash, cards, savings and debts side by side, in any of 165 currencies.",
                    de: "Bargeld, Karten, Ersparnisse und Schulden nebeneinander, in jeder von 165 Währungen.",
                    es: "Efectivo, tarjetas, ahorros y deudas juntos, en cualquiera de 165 monedas.",
                    pt: "Dinheiro, cartões, poupança e dívidas lado a lado, em qualquer uma de 165 moedas.",
                    fr: "Espèces, cartes, épargne et dettes côte à côte, dans l'une des 165 devises.",
                }),
                label: t({ en: "Accounts", de: "Konten", es: "Cuentas", pt: "Contas", fr: "Comptes" }),
                cash: t({ en: "Cash", de: "Bargeld", es: "Efectivo", pt: "Dinheiro", fr: "Espèces" }),
            },
            bank: {
                title: t({
                    en: "Or let your bank do it.",
                    de: "Oder lass es deine Bank machen.",
                    es: "O deja que lo haga tu banco.",
                    pt: "Ou deixe o seu banco fazer isso.",
                    fr: "Ou laissez votre banque s'en charger.",
                }),
                line: t({
                    en: "In the US and Canada, link your bank and charges arrive on their own. Pending ones update when they post. Outlayr never sees your login.",
                    de: "In den USA und Kanada verknüpfst du deine Bank und Abbuchungen kommen von allein. Vorgemerkte werden aktualisiert, sobald sie gebucht sind. Outlayr sieht nie deine Zugangsdaten.",
                    es: "En EE. UU. y Canadá, conecta tu banco y los cargos llegan solos. Los pendientes se actualizan al confirmarse. Outlayr nunca ve tu acceso.",
                    pt: "Nos EUA e no Canadá, conecte seu banco e as cobranças chegam sozinhas. As pendentes se atualizam quando são lançadas. O Outlayr nunca vê seu login.",
                    fr: "Aux États-Unis et au Canada, reliez votre banque et les dépenses arrivent toutes seules. Celles en attente se mettent à jour une fois passées. Outlayr ne voit jamais vos identifiants.",
                }),
                tag: t({
                    en: "Pro + Banking · Stripe Financial Connections",
                    de: "Pro + Banking · Stripe Financial Connections",
                    es: "Pro + Banca · Stripe Financial Connections",
                    pt: "Pro + Banco · Stripe Financial Connections",
                    fr: "Pro + Banque · Stripe Financial Connections",
                }),
                linked: t({ en: "Linked", de: "Verknüpft", es: "Conectado", pt: "Conectado", fr: "Relié" }),
                pending: t({ en: "Pending", de: "Vorgemerkt", es: "Pendiente", pt: "Pendente", fr: "En attente" }),
                posted: t({ en: "Posted", de: "Gebucht", es: "Confirmado", pt: "Lançado", fr: "Passé" }),
                groceries: t({ en: "Groceries", de: "Lebensmittel", es: "Supermercado", pt: "Mercado", fr: "Courses" }),
                whenPosts: insert(
                    t({
                        en: "{{merchant}}, when it posts",
                        de: "{{merchant}}, wenn gebucht",
                        es: "{{merchant}}, al confirmarse",
                        pt: "{{merchant}}, quando lançar",
                        fr: "{{merchant}}, une fois passé",
                    })
                ),
            },
            widgets: {
                title: t({
                    en: "Check it without opening the app.",
                    de: "Nachsehen, ohne die App zu öffnen.",
                    es: "Míralo sin abrir la app.",
                    pt: "Confira sem abrir o app.",
                    fr: "Vérifiez sans ouvrir l'app.",
                }),
                line: t({
                    en: "Four widgets on iPhone, six on Android, and an Apple Watch app.",
                    de: "Vier Widgets auf dem iPhone, sechs auf Android und eine Apple-Watch-App.",
                    es: "Cuatro widgets en iPhone, seis en Android y una app para Apple Watch.",
                    pt: "Quatro widgets no iPhone, seis no Android e um app para Apple Watch.",
                    fr: "Quatre widgets sur iPhone, six sur Android et une app Apple Watch.",
                }),
                week: t({
                    en: "This week",
                    de: "Diese Woche",
                    es: "Esta semana",
                    pt: "Esta semana",
                    fr: "Cette semaine",
                }),
                net: t({ en: "Net", de: "Netto", es: "Neto", pt: "Líquido", fr: "Net" }),
                today: t({ en: "Today", de: "Heute", es: "Hoy", pt: "Hoje", fr: "Aujourd'hui" }),
                time: t({ en: "10:30 AM", de: "10:30", es: "10:30", pt: "10:30", fr: "10:30" }),
            },
        },
        features: {
            title: t({
                en: "Everything Outlayr can do.",
                de: "Alles, was Outlayr kann.",
                es: "Todo lo que hace Outlayr.",
                pt: "Tudo o que o Outlayr faz.",
                fr: "Tout ce que fait Outlayr.",
            }),
            lead: t({
                en: "23 features, all in one app. Tap one to see it.",
                de: "23 Funktionen in einer App. Tipp auf eine, um sie zu sehen.",
                es: "23 funciones en una sola app. Toca una para verla.",
                pt: "23 recursos num só app. Toque em um para ver.",
                fr: "23 fonctions dans une seule app. Touchez-en une pour la voir.",
            }),
            groupsLabel: t({
                en: "Feature groups",
                de: "Funktionsgruppen",
                es: "Grupos de funciones",
                pt: "Grupos de recursos",
                fr: "Groupes de fonctions",
            }),
            groups: {
                log: t({ en: "Log", de: "Eintragen", es: "Apuntar", pt: "Registrar", fr: "Noter" }),
                plan: t({ en: "Plan", de: "Planen", es: "Planificar", pt: "Planejar", fr: "Prévoir" }),
                money: t({ en: "Money", de: "Geld", es: "Dinero", pt: "Dinheiro", fr: "Argent" }),
                everywhere: t({
                    en: "Everywhere",
                    de: "Überall",
                    es: "En todas partes",
                    pt: "Em todo lugar",
                    fr: "Partout",
                }),
                yours: t({ en: "Yours", de: "Deins", es: "Tuyo", pt: "Seu", fr: "À vous" }),
            },
            items: {
                type: {
                    name: t({ en: "Type it", de: "Tippen", es: "Escríbelo", pt: "Digite", fr: "Tapez-le" }),
                    desc: t({
                        en: "One sentence, in your own words.",
                        de: "Ein Satz, in deinen eigenen Worten.",
                        es: "Una frase, con tus propias palabras.",
                        pt: "Uma frase, com suas próprias palavras.",
                        fr: "Une phrase, avec vos propres mots.",
                    }),
                },
                say: {
                    name: t({ en: "Say it", de: "Sagen", es: "Dilo", pt: "Fale", fr: "Dites-le" }),
                    desc: t({
                        en: "Speak an entry instead of typing it.",
                        de: "Sprich einen Eintrag, statt ihn zu tippen.",
                        es: "Dicta un gasto en vez de escribirlo.",
                        pt: "Fale um registro em vez de digitar.",
                        fr: "Dictez une entrée au lieu de la taper.",
                    }),
                },
                snap: {
                    name: t({
                        en: "Snap it",
                        de: "Fotografieren",
                        es: "Hazle una foto",
                        pt: "Fotografe",
                        fr: "Photographiez-le",
                    }),
                    desc: t({
                        en: "Outlayr reads the store, the date, the total and every line.",
                        de: "Outlayr liest Geschäft, Datum, Summe und jede Zeile.",
                        es: "Outlayr lee la tienda, la fecha, el total y cada línea.",
                        pt: "O Outlayr lê a loja, a data, o total e cada linha.",
                        fr: "Outlayr lit le magasin, la date, le total et chaque ligne.",
                    }),
                },
                applePay: {
                    name: same("Apple Pay"),
                    desc: t({
                        en: "Pay with Apple Pay and the payment logs itself.",
                        de: "Bezahl mit Apple Pay und die Zahlung trägt sich selbst ein.",
                        es: "Paga con Apple Pay y el pago se apunta solo.",
                        pt: "Pague com Apple Pay e o pagamento se registra sozinho.",
                        fr: "Payez avec Apple Pay et le paiement se note tout seul.",
                    }),
                },
                bank: {
                    name: t({
                        en: "Bank sync",
                        de: "Banksync",
                        es: "Sincronizar banco",
                        pt: "Sincronizar banco",
                        fr: "Synchro bancaire",
                    }),
                    desc: t({
                        en: "In the US and Canada, charges arrive on their own.",
                        de: "In den USA und Kanada kommen Abbuchungen von allein.",
                        es: "En EE. UU. y Canadá, los cargos llegan solos.",
                        pt: "Nos EUA e no Canadá, as cobranças chegam sozinhas.",
                        fr: "Aux États-Unis et au Canada, les dépenses arrivent toutes seules.",
                    }),
                },
                import: {
                    name: t({ en: "Import", de: "Import", es: "Importar", pt: "Importar", fr: "Importer" }),
                    desc: t({
                        en: "Bring a CSV or a bank statement PDF. Duplicates are skipped.",
                        de: "Bring eine CSV oder einen Kontoauszug als PDF mit. Doppelte werden übersprungen.",
                        es: "Trae un CSV o un extracto del banco en PDF. Los duplicados se saltan.",
                        pt: "Traga um CSV ou um extrato do banco em PDF. Duplicados são ignorados.",
                        fr: "Apportez un CSV ou un relevé bancaire en PDF. Les doublons sont ignorés.",
                    }),
                },
                budgets: {
                    name: t({ en: "Budgets", de: "Budgets", es: "Presupuestos", pt: "Orçamentos", fr: "Budgets" }),
                    desc: t({
                        en: "See where the month ends at this pace, not just what’s left.",
                        de: "Sieh, wo der Monat bei diesem Tempo endet, nicht nur, was übrig ist.",
                        es: "Mira dónde acaba el mes a este ritmo, no solo lo que queda.",
                        pt: "Veja onde o mês termina nesse ritmo, não só o que sobra.",
                        fr: "Voyez où le mois se termine à ce rythme, pas seulement ce qui reste.",
                    }),
                },
                goals: {
                    name: t({
                        en: "Savings goals",
                        de: "Sparziele",
                        es: "Metas de ahorro",
                        pt: "Metas de economia",
                        fr: "Objectifs d'épargne",
                    }),
                    desc: t({
                        en: "Set a goal and watch it fill up as you log.",
                        de: "Setz ein Ziel und sieh zu, wie es sich beim Eintragen füllt.",
                        es: "Ponte una meta y mira cómo se llena mientras apuntas.",
                        pt: "Defina uma meta e veja ela encher enquanto registra.",
                        fr: "Fixez un objectif et regardez-le se remplir au fil de vos entrées.",
                    }),
                },
                subscriptions: {
                    name: t({
                        en: "Subscriptions & bills",
                        de: "Abos & Rechnungen",
                        es: "Suscripciones y recibos",
                        pt: "Assinaturas e contas",
                        fr: "Abonnements et factures",
                    }),
                    desc: t({
                        en: "They log themselves on their day, with a reminder before each charge.",
                        de: "Sie tragen sich an ihrem Tag selbst ein, mit einer Erinnerung vor jeder Abbuchung.",
                        es: "Se apuntan solos el día que tocan, con un aviso antes de cada cargo.",
                        pt: "Elas se registram sozinhas no dia certo, com um lembrete antes de cada cobrança.",
                        fr: "Ils se notent tout seuls le bon jour, avec un rappel avant chaque prélèvement.",
                    }),
                },
                insights: {
                    name: t({ en: "Insights", de: "Einblicke", es: "Resumen", pt: "Resumo", fr: "Bilan" }),
                    desc: t({
                        en: "Every week, what you spent and what changed, in plain words.",
                        de: "Jede Woche, was du ausgegeben hast und was sich geändert hat, in klaren Worten.",
                        es: "Cada semana, lo que gastaste y lo que cambió, con palabras sencillas.",
                        pt: "Toda semana, o que você gastou e o que mudou, em palavras simples.",
                        fr: "Chaque semaine, ce que vous avez dépensé et ce qui a changé, en termes simples.",
                    }),
                },
                accounts: {
                    name: t({
                        en: "Accounts & debts",
                        de: "Konten & Schulden",
                        es: "Cuentas y deudas",
                        pt: "Contas e dívidas",
                        fr: "Comptes et dettes",
                    }),
                    desc: t({
                        en: "Cash, cards, savings and debts side by side.",
                        de: "Bargeld, Karten, Ersparnisse und Schulden nebeneinander.",
                        es: "Efectivo, tarjetas, ahorros y deudas juntos.",
                        pt: "Dinheiro, cartões, poupança e dívidas lado a lado.",
                        fr: "Espèces, cartes, épargne et dettes côte à côte.",
                    }),
                },
                currencies: {
                    name: t({
                        en: "165 currencies",
                        de: "165 Währungen",
                        es: "165 monedas",
                        pt: "165 moedas",
                        fr: "165 devises",
                    }),
                    desc: t({
                        en: "Totals convert at the rate from the day of each purchase.",
                        de: "Summen werden zum Kurs vom Tag jedes Kaufs umgerechnet.",
                        es: "Los totales se convierten al cambio del día de cada compra.",
                        pt: "Os totais convertem pela cotação do dia de cada compra.",
                        fr: "Les totaux sont convertis au taux du jour de chaque achat.",
                    }),
                },
                split: {
                    name: t({ en: "Split", de: "Aufteilen", es: "Dividir", pt: "Dividir", fr: "Répartir" }),
                    desc: t({
                        en: "Divide one purchase across several categories.",
                        de: "Teil einen Kauf auf mehrere Kategorien auf.",
                        es: "Reparte una compra entre varias categorías.",
                        pt: "Divida uma compra entre várias categorias.",
                        fr: "Répartissez un achat sur plusieurs catégories.",
                    }),
                },
                widgets: {
                    name: t({ en: "Widgets", de: "Widgets", es: "Widgets", pt: "Widgets", fr: "Widgets" }),
                    desc: t({
                        en: "Four on iPhone, six on Android.",
                        de: "Vier auf dem iPhone, sechs auf Android.",
                        es: "Cuatro en iPhone, seis en Android.",
                        pt: "Quatro no iPhone, seis no Android.",
                        fr: "Quatre sur iPhone, six sur Android.",
                    }),
                },
                watch: {
                    name: same("Apple Watch"),
                    desc: t({
                        en: "Today’s spending at a glance, and + to log.",
                        de: "Die Ausgaben von heute auf einen Blick, und + zum Eintragen.",
                        es: "Lo gastado hoy de un vistazo, y + para apuntar.",
                        pt: "O gasto de hoje num relance, e + para registrar.",
                        fr: "Les dépenses du jour d'un coup d'œil, et + pour noter.",
                    }),
                },
                web: {
                    name: t({ en: "On the web", de: "Im Web", es: "En la web", pt: "Na web", fr: "Sur le web" }),
                    desc: t({
                        en: "Use it at app.tryoutlayr.com, synced with your phone.",
                        de: "Nutze es auf app.tryoutlayr.com, synchron mit deinem Handy.",
                        es: "Úsalo en app.tryoutlayr.com, sincronizado con tu celular.",
                        pt: "Use em app.tryoutlayr.com, sincronizado com o celular.",
                        fr: "Utilisez-le sur app.tryoutlayr.com, synchronisé avec votre téléphone.",
                    }),
                },
                offline: {
                    name: t({
                        en: "Sync & offline",
                        de: "Sync & offline",
                        es: "Sincronía y sin conexión",
                        pt: "Sincronia e offline",
                        fr: "Synchro et hors ligne",
                    }),
                    desc: t({
                        en: "Entries save on the phone first. Pro syncs them to your other devices.",
                        de: "Einträge werden zuerst auf dem Handy gespeichert. Pro synchronisiert sie mit deinen anderen Geräten.",
                        es: "Los gastos se guardan primero en el celular. Pro los sincroniza con tus otros dispositivos.",
                        pt: "Os registros são salvos primeiro no celular. O Pro sincroniza com seus outros aparelhos.",
                        fr: "Les entrées sont d'abord enregistrées sur le téléphone. Pro les synchronise avec vos autres appareils.",
                    }),
                },
                profiles: {
                    name: t({
                        en: "Profiles & sharing",
                        de: "Profile & Teilen",
                        es: "Perfiles y compartir",
                        pt: "Perfis e compartilhamento",
                        fr: "Profils et partage",
                    }),
                    desc: t({
                        en: "Profiles besides Personal. Share one with up to 5 people.",
                        de: "Profile neben Persönlich. Teil eins mit bis zu 5 Personen.",
                        es: "Perfiles además del Personal. Comparte uno con hasta 5 personas.",
                        pt: "Perfis além do Pessoal. Compartilhe um com até 5 pessoas.",
                        fr: "Des profils en plus de Personnel. Partagez-en un avec 5 personnes maximum.",
                    }),
                },
                notion: {
                    name: same("Notion"),
                    desc: t({
                        en: "Connect Outlayr to Notion.",
                        de: "Verbinde Outlayr mit Notion.",
                        es: "Conecta Outlayr con Notion.",
                        pt: "Conecte o Outlayr ao Notion.",
                        fr: "Connectez Outlayr à Notion.",
                    }),
                },
                export: {
                    name: t({ en: "Export", de: "Export", es: "Exportar", pt: "Exportar", fr: "Exporter" }),
                    desc: t({
                        en: "A CSV, or a full archive you can restore from.",
                        de: "Eine CSV oder ein vollständiges Archiv zum Wiederherstellen.",
                        es: "Un CSV, o un archivo completo para restaurar.",
                        pt: "Um CSV, ou um arquivo completo para restaurar.",
                        fr: "Un CSV, ou une archive complète pour tout restaurer.",
                    }),
                },
                appearance: {
                    name: t({
                        en: "Appearance",
                        de: "Darstellung",
                        es: "Apariencia",
                        pt: "Aparência",
                        fr: "Apparence",
                    }),
                    desc: t({
                        en: "Light and dark, five accent colors, five app icons.",
                        de: "Hell und dunkel, fünf Akzentfarben, fünf App-Icons.",
                        es: "Claro y oscuro, cinco colores de acento, cinco iconos.",
                        pt: "Claro e escuro, cinco cores de destaque, cinco ícones.",
                        fr: "Clair et sombre, cinq couleurs d'accent, cinq icônes.",
                    }),
                },
                privacy: {
                    name: t({
                        en: "Private & open source",
                        de: "Privat & Open Source",
                        es: "Privado y de código abierto",
                        pt: "Privado e de código aberto",
                        fr: "Privé et open source",
                    }),
                    desc: t({
                        en: "No ads on any plan. Your data is never sold. The code is public.",
                        de: "Keine Werbung in keinem Tarif. Deine Daten werden nie verkauft. Der Code ist öffentlich.",
                        es: "Sin anuncios en ningún plan. Tus datos nunca se venden. El código es público.",
                        pt: "Sem anúncios em nenhum plano. Seus dados nunca são vendidos. O código é público.",
                        fr: "Aucune pub, quelle que soit la formule. Vos données ne sont jamais vendues. Le code est public.",
                    }),
                },
                languages: {
                    name: t({ en: "5 languages", de: "5 Sprachen", es: "5 idiomas", pt: "5 idiomas", fr: "5 langues" }),
                    desc: t({
                        en: "English, Spanish, Portuguese, French and German.",
                        de: "Englisch, Spanisch, Portugiesisch, Französisch und Deutsch.",
                        es: "Inglés, español, portugués, francés y alemán.",
                        pt: "Inglês, espanhol, português, francês e alemão.",
                        fr: "Anglais, espagnol, portugais, français et allemand.",
                    }),
                },
            },
        },
    },
    key: "landingSections",
} satisfies Dictionary;

export default landingSections;

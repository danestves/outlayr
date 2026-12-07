import type { Language } from "@outlayr/email/language";
import type { NoticeFraming } from "@outlayr/email/policy-change";

import { DECEMBER_7_NOTICE_AT_MS, noticeKey, US_HOSTING_AT_MS } from "./legal";

export const NOTICE_FRAMINGS: ReadonlyMap<string, Record<Language, NoticeFraming>> = new Map([
    [
        noticeKey({ document: "privacy", effectiveAtMs: US_HOSTING_AT_MS }),
        {
            en: {
                aside: {
                    intro: "What stays the same:",
                    items: [
                        { label: "Everything between the app and our servers travels encrypted." },
                        { label: "Only you, and people you share a profile with, can read or change your data." },
                        { label: "Sign-in tokens and your Notion key are encrypted before we store them." },
                    ],
                },
                lead: [
                    "We're adding bank connections to Outlayr. The bank connection providers we're integrating, Plaid and Stripe Financial Connections, ask for our servers to be in the United States.",
                    "So we moved them. Your account and synced data now live on OVHcloud servers in the United States, instead of Hetzner in Helsinki, Finland.",
                    "Bank connections aren't live yet. When they are, connecting a bank will be your choice, and we'll tell you first what it shares.",
                ],
                preview: "Why we moved our servers, and what stays the same.",
                subject: "Your Outlayr data now lives in the United States",
            },
            de: {
                aside: {
                    intro: "Was gleich bleibt:",
                    items: [
                        { label: "Alles zwischen der App und unseren Servern wird verschlüsselt übertragen." },
                        {
                            label: "Nur du und die Personen, mit denen du ein Profil teilst, können deine Daten lesen oder ändern.",
                        },
                        {
                            label: "Anmelde-Tokens und dein Notion-Schlüssel werden verschlüsselt, bevor wir sie speichern.",
                        },
                    ],
                },
                lead: [
                    "Wir bauen Bankverbindungen in Outlayr ein. Die Anbieter, die wir dafür einbinden, Plaid und Stripe Financial Connections, erwarten, dass unsere Server in den Vereinigten Staaten stehen.",
                    "Deshalb sind wir umgezogen. Dein Konto und deine synchronisierten Daten liegen jetzt auf Servern von OVHcloud in den Vereinigten Staaten statt bei Hetzner in Helsinki, Finnland.",
                    "Bankverbindungen gibt es noch nicht. Wenn es so weit ist, entscheidest du selbst, ob du deine Bank verbindest, und wir sagen dir vorher, was dabei geteilt wird.",
                ],
                preview: "Warum wir unsere Server umgezogen haben und was gleich bleibt.",
                subject: "Deine Outlayr-Daten liegen jetzt in den Vereinigten Staaten",
            },
            es: {
                aside: {
                    intro: "Lo que no cambia:",
                    items: [
                        { label: "Todo lo que viaja entre la app y nuestros servidores va cifrado." },
                        {
                            label: "Solo tú y las personas con las que compartes un perfil pueden leer o cambiar tus datos.",
                        },
                        { label: "Los tokens de inicio de sesión y tu clave de Notion se cifran antes de guardarlos." },
                    ],
                },
                lead: [
                    "Estamos agregando conexiones bancarias a Outlayr. Los proveedores de conexión bancaria que estamos integrando, Plaid y Stripe Financial Connections, piden que nuestros servidores estén en Estados Unidos.",
                    "Así que los mudamos. Tu cuenta y tus datos sincronizados ahora están en servidores de OVHcloud en Estados Unidos, en lugar de Hetzner en Helsinki, Finlandia.",
                    "Las conexiones bancarias todavía no están disponibles. Cuando lo estén, conectar tu banco será tu decisión, y antes te diremos qué comparte.",
                ],
                preview: "Por qué mudamos nuestros servidores y qué no cambia.",
                subject: "Tus datos de Outlayr ahora están en Estados Unidos",
            },
            fr: {
                aside: {
                    intro: "Ce qui ne change pas :",
                    items: [
                        { label: "Tout ce qui circule entre l'app et nos serveurs est chiffré." },
                        {
                            label: "Seuls vous et les personnes avec qui vous partagez un profil pouvez lire ou modifier vos données.",
                        },
                        { label: "Les jetons de connexion et votre clé Notion sont chiffrés avant d'être stockés." },
                    ],
                },
                lead: [
                    "Nous ajoutons les connexions bancaires à Outlayr. Les prestataires de connexion bancaire que nous intégrons, Plaid et Stripe Financial Connections, demandent que nos serveurs soient aux États-Unis.",
                    "Nous les avons donc déplacés. Votre compte et vos données synchronisées sont désormais sur des serveurs OVHcloud aux États-Unis, au lieu de Hetzner à Helsinki, en Finlande.",
                    "Les connexions bancaires ne sont pas encore disponibles. Quand elles le seront, connecter votre banque sera votre choix, et nous vous dirons d'abord ce qui est partagé.",
                ],
                preview: "Pourquoi nous avons déplacé nos serveurs, et ce qui ne change pas.",
                subject: "Vos données Outlayr sont désormais aux États-Unis",
            },
            pt: {
                aside: {
                    intro: "O que continua igual:",
                    items: [
                        { label: "Tudo o que trafega entre o app e nossos servidores vai criptografado." },
                        {
                            label: "Só você e as pessoas com quem você compartilha um perfil podem ler ou alterar seus dados.",
                        },
                        {
                            label: "Os tokens de login e sua chave do Notion são criptografados antes de serem guardados.",
                        },
                    ],
                },
                lead: [
                    "Estamos adicionando conexões bancárias ao Outlayr. Os provedores de conexão bancária que estamos integrando, Plaid e Stripe Financial Connections, pedem que nossos servidores fiquem nos Estados Unidos.",
                    "Então mudamos. Sua conta e seus dados sincronizados agora ficam em servidores da OVHcloud nos Estados Unidos, em vez da Hetzner em Helsinque, Finlândia.",
                    "As conexões bancárias ainda não estão disponíveis. Quando estiverem, conectar seu banco será escolha sua, e antes vamos te dizer o que é compartilhado.",
                ],
                preview: "Por que mudamos nossos servidores e o que continua igual.",
                subject: "Seus dados do Outlayr agora ficam nos Estados Unidos",
            },
        },
    ],
    [
        noticeKey({ document: "privacy", effectiveAtMs: DECEMBER_7_NOTICE_AT_MS }),
        {
            en: {
                aside: {
                    intro: "What stays the same:",
                    items: [
                        { label: "We never sell your personal information or share it for advertising." },
                        {
                            label: "Analytics never see what an assistant asked for or read, such as your amounts, merchants or notes.",
                        },
                        { label: "Your data travels over encrypted connections." },
                    ],
                },
                lead: [
                    "If Share analytics is on and you connect an AI assistant like Claude to Outlayr, our analytics now link the tools it uses to your account, with your name and email. Until now, that only carried a random ID.",
                    "This helps us build better features. When you ask for one or report a bug, we can tell it's you and get back to you.",
                    "Prefer not to? Turn off Share analytics in the app's Settings whenever you like. Outlayr works the same without it.",
                ],
                optional: true,
                preview: "What changes, why, and how to turn it off.",
                subject: "A change to analytics in Outlayr",
            },
            de: {
                aside: {
                    intro: "Was gleich bleibt:",
                    items: [
                        { label: "Wir verkaufen deine persönlichen Daten nie und geben sie nie für Werbung weiter." },
                        {
                            label: "Analysen sehen nie, worum ein Assistent gebeten oder was er gelesen hat, etwa deine Beträge, Händler oder Notizen.",
                        },
                        { label: "Deine Daten werden verschlüsselt übertragen." },
                    ],
                },
                lead: [
                    "Wenn „Analysedaten teilen“ eingeschaltet ist und du einen KI-Assistenten wie Claude mit Outlayr verbindest, verknüpfen unsere Analysen die Werkzeuge, die er nutzt, jetzt mit deinem Konto, samt Name und E-Mail-Adresse. Bisher war damit nur eine zufällige ID verbunden.",
                    "Das hilft uns, bessere Funktionen zu bauen. Wenn du dir eine wünschst oder einen Fehler meldest, erkennen wir, dass du es bist, und können uns bei dir melden.",
                    "Du möchtest das nicht? Schalte „Analysedaten teilen“ jederzeit in den Einstellungen der App aus. Outlayr funktioniert auch ohne diese Einstellung wie gewohnt.",
                ],
                optional: true,
                preview: "Was sich ändert, warum, und wie du es ausschaltest.",
                subject: "Eine Änderung bei den Analysen in Outlayr",
            },
            es: {
                aside: {
                    intro: "Lo que no cambia:",
                    items: [
                        { label: "Nunca vendemos tu información personal ni la compartimos con fines publicitarios." },
                        {
                            label: "Las analíticas nunca ven lo que un asistente pidió o leyó, como tus montos, comercios o notas.",
                        },
                        { label: "Tus datos viajan por conexiones cifradas." },
                    ],
                },
                lead: [
                    "Si tienes activado Compartir analíticas y conectas a Outlayr un asistente de IA como Claude, nuestras analíticas ahora vinculan las herramientas que usa con tu cuenta, con tu nombre y tu correo. Hasta ahora eso solo llevaba un ID aleatorio.",
                    "Esto nos ayuda a crear mejores funciones. Cuando pides una o reportas un error, podemos saber que eres tú y responderte.",
                    "¿Prefieres que no? Desactiva Compartir analíticas en la Configuración de la app cuando quieras. Outlayr funciona igual sin eso.",
                ],
                optional: true,
                preview: "Qué cambia, por qué y cómo desactivarlo.",
                subject: "Un cambio en las analíticas de Outlayr",
            },
            fr: {
                aside: {
                    intro: "Ce qui ne change pas :",
                    items: [
                        {
                            label: "Nous ne vendons jamais vos informations personnelles et ne les partageons jamais à des fins publicitaires.",
                        },
                        {
                            label: "Les analyses ne voient jamais ce qu’un assistant a demandé ou lu, comme vos montants, commerçants ou notes.",
                        },
                        { label: "Vos données circulent sur des connexions chiffrées." },
                    ],
                },
                lead: [
                    "Si Partager les données d’analyse est activé et que vous connectez à Outlayr un assistant IA comme Claude, nos analyses associent désormais les outils qu’il utilise à votre compte, avec votre nom et votre adresse e-mail. Jusqu’ici, cela ne comportait qu’un identifiant aléatoire.",
                    "Cela nous aide à créer de meilleures fonctionnalités. Quand vous en demandez une ou signalez un bug, nous pouvons savoir que c’est vous et vous répondre.",
                    "Vous préférez l’éviter ? Désactivez Partager les données d’analyse dans les Réglages de l’app quand vous voulez. Outlayr fonctionne tout aussi bien sans.",
                ],
                optional: true,
                preview: "Ce qui change, pourquoi, et comment le désactiver.",
                subject: "Un changement dans les analyses d’Outlayr",
            },
            pt: {
                aside: {
                    intro: "O que continua igual:",
                    items: [
                        { label: "Nunca vendemos suas informações pessoais nem as compartilhamos para publicidade." },
                        {
                            label: "As análises nunca veem o que um assistente pediu ou leu, como seus valores, estabelecimentos ou notas.",
                        },
                        { label: "Seus dados trafegam por conexões criptografadas." },
                    ],
                },
                lead: [
                    "Se Compartilhar análises estiver ativado e você conectar ao Outlayr um assistente de IA como o Claude, nossas análises agora vinculam as ferramentas que ele usa à sua conta, com seu nome e e-mail. Até agora, isso só levava um ID aleatório.",
                    "Isso nos ajuda a criar recursos melhores. Quando você pede um ou relata um problema, conseguimos saber que é você e responder.",
                    "Prefere que não? Desative Compartilhar análises nos Ajustes do app quando quiser. O Outlayr funciona do mesmo jeito sem isso.",
                ],
                optional: true,
                preview: "O que muda, por quê e como desativar.",
                subject: "Uma mudança nas análises do Outlayr",
            },
        },
    ],
]);

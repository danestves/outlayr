import * as Schema from "effect/Schema";

export const LegalDocument = Schema.Literals(["privacy", "terms"]);

const Changes = Schema.Array(Schema.Struct({ detail: Schema.optional(Schema.String), label: Schema.String }));

export const PolicyNotice = Schema.Struct({
    changes: Schema.Struct({ en: Changes, de: Changes, es: Changes, fr: Changes, pt: Changes }),
    document: LegalDocument,
    effectiveAtMs: Schema.Number,
    postedAtMs: Schema.Number,
});

export type PolicyNotice = typeof PolicyNotice.Type;

export const NOVEMBER_NOTICE_AT_MS = Date.UTC(2026, 10, 19);

export const CAPTURE_PUSH_EFFECTIVE_AT_MS = NOVEMBER_NOTICE_AT_MS;

export const LATE_NOVEMBER_NOTICE_AT_MS = Date.UTC(2026, 10, 27);

export const US_HOSTING_AT_MS = Date.UTC(2026, 10, 28);

// Nothing is received or sent for a user webhook before the privacy notice that announces them takes effect.
export const WEBHOOKS_EFFECTIVE_AT_MS = LATE_NOVEMBER_NOTICE_AT_MS;

// Bank linking ships as an optional feature, so it goes live on deploy and is listed in the next monthly email.
export const END_OF_NOVEMBER_NOTICE_AT_MS = Date.UTC(2026, 10, 30);

// The gate opens the day both 1.25.0 store builds were approved.
export const DECEMBER_NOTICE_AT_MS = Date.UTC(2026, 11, 1);

// Everything left unemailed since the November 30 notice, sent in one email on this day.
const DECEMBER_6_NOTICE_AT_MS = Date.UTC(2026, 11, 6);

export const DECEMBER_7_NOTICE_AT_MS = Date.UTC(2026, 11, 7);

// Everything in it was live from the December 10 deploy, so it takes effect the day its email went out.
const DECEMBER_11_NOTICE_AT_MS = Date.UTC(2026, 11, 11);

export const REMINDER_ANALYTICS_AT_MS = LATE_NOVEMBER_NOTICE_AT_MS;

export const VOICE_KEYTERMS_AT_MS = LATE_NOVEMBER_NOTICE_AT_MS;

export const TOUR_ANALYTICS_AT_MS = LATE_NOVEMBER_NOTICE_AT_MS;

export const AUTOLOG_ANALYTICS_AT_MS = LATE_NOVEMBER_NOTICE_AT_MS;

export const ONBOARDING_ANALYTICS_AT_MS = LATE_NOVEMBER_NOTICE_AT_MS;

export const WEB_ANALYTICS_AT_MS = LATE_NOVEMBER_NOTICE_AT_MS;

export const BANK_ANALYTICS_AT_MS = END_OF_NOVEMBER_NOTICE_AT_MS;

export const USAGE_ANALYTICS_AT_MS = END_OF_NOVEMBER_NOTICE_AT_MS;

const PROFILES_AT_MS = LATE_NOVEMBER_NOTICE_AT_MS;

export const POLICY_NOTICES: readonly PolicyNotice[] = [
    {
        changes: {
            en: [
                {
                    detail: "A welcome note when you sign up, a note when Pro starts, and notices like this one before a policy changes.",
                    label: "Emails about your account",
                },
                { detail: "Kept with your account so those emails arrive in it.", label: "Your app's language" },
            ],
            de: [
                {
                    detail: "Eine Willkommensnachricht bei der Anmeldung, eine Nachricht, wenn Pro beginnt, und Hinweise wie dieser, bevor sich eine Richtlinie ändert.",
                    label: "E-Mails zu deinem Konto",
                },
                {
                    detail: "Wird mit deinem Konto gespeichert, damit diese E-Mails in deiner Sprache ankommen.",
                    label: "Die Sprache der App",
                },
            ],
            es: [
                {
                    detail: "Una nota de bienvenida al registrarte, otra cuando empieza Pro y avisos como este antes de que cambie una política.",
                    label: "Correos sobre tu cuenta",
                },
                {
                    detail: "Lo guardamos con tu cuenta para que esos correos lleguen en tu idioma.",
                    label: "El idioma de la app",
                },
            ],
            fr: [
                {
                    detail: "Un mot de bienvenue à l'inscription, un autre quand Pro commence, et des avis comme celui-ci avant qu'une politique change.",
                    label: "Des e-mails sur votre compte",
                },
                {
                    detail: "Gardée avec votre compte pour que ces e-mails arrivent dans votre langue.",
                    label: "La langue de l'app",
                },
            ],
            pt: [
                {
                    detail: "Uma nota de boas-vindas ao criar a conta, outra quando o Pro começa e avisos como este antes de uma política mudar.",
                    label: "E-mails sobre a sua conta",
                },
                {
                    detail: "Guardado com a sua conta para que esses e-mails cheguem no seu idioma.",
                    label: "O idioma do app",
                },
            ],
        },
        document: "privacy",
        effectiveAtMs: Date.UTC(2026, 10, 2),
        postedAtMs: Date.UTC(2026, 10, 2),
    },
    {
        changes: {
            en: [
                {
                    detail: "With Pro, import from your Notion databases. We keep Notion's access key encrypted until you disconnect it or delete your account.",
                    label: "Connecting Notion",
                },
                {
                    detail: "With Share analytics on: budgets created, cards shared, imports, exports, setting changes and links that open the app. Never amounts, names or notes.",
                    label: "Which features you use",
                },
                {
                    detail: "With Smart fill on, a notification Outlayr logs that shows an amount goes to our AI provider so it can read the merchant, amount, and currency. Its text isn't kept.",
                    label: "Reading bank notifications",
                },
            ],
            de: [
                {
                    detail: "Mit Pro importierst du aus deinen Notion-Datenbanken. Den Zugriffsschlüssel von Notion bewahren wir verschlüsselt auf, bis du die Verbindung trennst oder dein Konto löschst.",
                    label: "Notion verbinden",
                },
                {
                    detail: "Mit eingeschaltetem „Analysedaten teilen“: angelegte Budgets, geteilte Karten, Importe, Exporte, Änderungen an Einstellungen und Links, die die App öffnen. Nie Beträge, Namen oder Notizen.",
                    label: "Welche Funktionen du nutzt",
                },
                {
                    detail: "Mit eingeschaltetem „Intelligentes Ausfüllen“ geht eine Benachrichtigung, die Outlayr erfasst und die einen Betrag zeigt, an unseren KI-Anbieter, damit er Händler, Betrag und Währung lesen kann. Ihr Text wird nicht gespeichert.",
                    label: "Lesen von Bank-Benachrichtigungen",
                },
            ],
            es: [
                {
                    detail: "Con Pro, importa desde tus bases de datos de Notion. Guardamos cifrada la clave de acceso de Notion hasta que la desconectes o elimines tu cuenta.",
                    label: "Conectar Notion",
                },
                {
                    detail: "Con Compartir analíticas activado: presupuestos creados, tarjetas compartidas, importaciones, exportaciones, cambios de ajustes y enlaces que abren la app. Nunca montos, nombres ni notas.",
                    label: "Qué funciones usas",
                },
                {
                    detail: "Con Autocompletado activado, una notificación que Outlayr registra y que muestra un monto va a nuestro proveedor de IA para leer el comercio, el monto y la moneda. No guardamos su texto.",
                    label: "Lectura de notificaciones del banco",
                },
            ],
            fr: [
                {
                    detail: "Avec Pro, importez depuis vos bases de données Notion. Nous gardons la clé d'accès de Notion chiffrée jusqu'à ce que vous la déconnectiez ou supprimiez votre compte.",
                    label: "Connexion à Notion",
                },
                {
                    detail: "Avec Partager les données d'analyse activé : budgets créés, cartes partagées, imports, exports, réglages modifiés et liens qui ouvrent l'app. Jamais de montants, de noms ni de notes.",
                    label: "Les fonctions que vous utilisez",
                },
                {
                    detail: "Avec Remplissage intelligent activé, une notification enregistrée par Outlayr qui affiche un montant est envoyée à notre fournisseur d'IA pour lire le commerçant, le montant et la devise. Son texte n'est pas conservé.",
                    label: "Lecture des notifications bancaires",
                },
            ],
            pt: [
                {
                    detail: "Com o Pro, importe das suas bases de dados do Notion. Guardamos a chave de acesso do Notion cifrada até você desconectar ou excluir a sua conta.",
                    label: "Conectar o Notion",
                },
                {
                    detail: "Com Compartilhar análises ativado: orçamentos criados, cartões compartilhados, importações, exportações, mudanças de ajustes e links que abrem o app. Nunca valores, nomes ou notas.",
                    label: "Quais recursos você usa",
                },
                {
                    detail: "Com Preenchimento inteligente ativado, uma notificação que o Outlayr registra e que mostra um valor vai para o nosso provedor de IA para ler o estabelecimento, o valor e a moeda. O texto não é guardado.",
                    label: "Leitura de notificações do banco",
                },
            ],
        },
        document: "privacy",
        effectiveAtMs: Date.UTC(2026, 10, 3),
        postedAtMs: Date.UTC(2026, 10, 3),
    },
    {
        changes: {
            en: [
                { detail: "Added to the plans, with how long a connection lasts.", label: "Notion connection in Pro" },
                {
                    detail: "Added to the AI features. Entries it logs are saved without a draft and marked for you to review.",
                    label: "Notification reading",
                },
            ],
            de: [
                {
                    detail: "Zu den Plänen hinzugefügt, mit der Angabe, wie lange eine Verbindung besteht.",
                    label: "Notion-Verbindung in Pro",
                },
                {
                    detail: "Zu den KI-Funktionen hinzugefügt. Einträge, die dabei erfasst werden, werden ohne Entwurf gespeichert und zur Prüfung für dich markiert.",
                    label: "Lesen von Benachrichtigungen",
                },
            ],
            es: [
                {
                    detail: "Se suma a los planes, junto con cuánto dura una conexión.",
                    label: "Conexión con Notion en Pro",
                },
                {
                    detail: "Se suma a las funciones de IA. Las entradas que registra se guardan sin borrador y quedan marcadas para que las revises.",
                    label: "Lectura de notificaciones",
                },
            ],
            fr: [
                {
                    detail: "Ajoutée aux formules, avec la durée d'une connexion.",
                    label: "Connexion à Notion dans Pro",
                },
                {
                    detail: "Ajoutée aux fonctions d'IA. Les entrées qu'elle enregistre sont sauvegardées sans brouillon et signalées pour que vous les vérifiiez.",
                    label: "Lecture des notifications",
                },
            ],
            pt: [
                {
                    detail: "Adicionada aos planos, com quanto tempo dura uma conexão.",
                    label: "Conexão com o Notion no Pro",
                },
                {
                    detail: "Adicionada aos recursos de IA. Os lançamentos que ela registra são salvos sem rascunho e marcados para você revisar.",
                    label: "Leitura de notificações",
                },
            ],
        },
        document: "terms",
        effectiveAtMs: Date.UTC(2026, 10, 3),
        postedAtMs: Date.UTC(2026, 10, 3),
    },
    {
        changes: {
            en: [
                {
                    detail: "Friends you invite see your first name. You see theirs and how many days they logged, up to three, never what.",
                    label: "Invites",
                },
            ],
            de: [
                {
                    detail: "Freunde, die du einlädst, sehen deinen Vornamen. Du siehst ihren und an wie vielen Tagen sie etwas erfasst haben, bis zu drei, nie was.",
                    label: "Einladungen",
                },
            ],
            es: [
                {
                    detail: "Los amigos que invitas ven tu nombre de pila. Tú ves el suyo y cuántos días registraron, hasta tres, nunca qué.",
                    label: "Invitaciones",
                },
            ],
            fr: [
                {
                    detail: "Les amis que vous invitez voient votre prénom. Vous voyez le leur et combien de jours ils ont saisi, jusqu'à trois, jamais quoi.",
                    label: "Invitations",
                },
            ],
            pt: [
                {
                    detail: "Os amigos que você convida veem seu primeiro nome. Você vê o deles e em quantos dias registraram, até três, nunca o quê.",
                    label: "Convites",
                },
            ],
        },
        document: "privacy",
        effectiveAtMs: Date.UTC(2026, 10, 4),
        postedAtMs: Date.UTC(2026, 10, 4),
    },
    {
        changes: {
            en: [
                {
                    detail: "A friend gets a month of Pro, and you get one when they log three days. Up to 12 a year, no cash value.",
                    label: "Invites",
                },
            ],
            de: [
                {
                    detail: "Ein Freund erhält einen Monat Pro, und du bekommst einen, wenn er an drei Tagen etwas erfasst. Bis zu 12 im Jahr, ohne Barwert.",
                    label: "Einladungen",
                },
            ],
            es: [
                {
                    detail: "Un amigo recibe un mes de Pro, y tú recibes uno cuando registra tres días. Hasta 12 al año, sin valor en efectivo.",
                    label: "Invitaciones",
                },
            ],
            fr: [
                {
                    detail: "Un ami reçoit un mois de Pro, et vous en recevez un quand il saisit trois jours. Jusqu'à 12 par an, sans valeur monétaire.",
                    label: "Invitations",
                },
            ],
            pt: [
                {
                    detail: "Um amigo ganha um mês de Pro, e você ganha um quando ele registra três dias. Até 12 por ano, sem valor em dinheiro.",
                    label: "Convites",
                },
            ],
        },
        document: "terms",
        effectiveAtMs: Date.UTC(2026, 10, 4),
        postedAtMs: Date.UTC(2026, 10, 4),
    },
    {
        changes: {
            en: [{ detail: "Cash, a bank account and a card now fit without Pro.", label: "3 free accounts" }],
            de: [
                {
                    detail: "Bargeld, ein Bankkonto und eine Karte passen jetzt auch ohne Pro.",
                    label: "3 kostenlose Konten",
                },
            ],
            es: [
                {
                    detail: "El efectivo, una cuenta bancaria y una tarjeta ahora caben sin Pro.",
                    label: "3 cuentas gratis",
                },
            ],
            fr: [
                {
                    detail: "Les espèces, un compte bancaire et une carte tiennent désormais sans Pro.",
                    label: "3 comptes gratuits",
                },
            ],
            pt: [
                {
                    detail: "Dinheiro, uma conta bancária e um cartão agora cabem sem o Pro.",
                    label: "3 contas grátis",
                },
            ],
        },
        document: "terms",
        effectiveAtMs: Date.UTC(2026, 10, 6),
        postedAtMs: Date.UTC(2026, 10, 6),
    },
    {
        changes: {
            en: [
                {
                    detail: "With Pro, a statement you choose goes to our server, and its text to our AI provider with long numbers masked. Your name and address, if printed, are sent unmasked. The file is then deleted. If you already allowed AI features, there's nothing to do and we won't ask again.",
                    label: "Reading PDF bank statements",
                },
                {
                    detail: "The app now asks our own server for logos. Logo.dev and Google no longer see your IP address.",
                    label: "Where logos come from",
                },
                {
                    detail: "With Pro, opening your ledger on the website saves an unencrypted copy in your browser so it loads faster. Signing out deletes it.",
                    label: "Website ledger",
                },
            ],
            de: [
                {
                    detail: "Mit Pro geht ein Kontoauszug, den du auswählst, an unseren Server und sein Text mit maskierten langen Zahlen an unseren KI-Anbieter. Der Text enthält deinen Namen und deine Adresse, falls sie aufgedruckt sind. Die Datei wird danach gelöscht. Wenn du KI-Funktionen schon erlaubt hast, musst du nichts tun, und wir fragen nicht noch einmal.",
                    label: "Lesen von PDF-Kontoauszügen",
                },
                {
                    detail: "Die App holt Logos jetzt von unserem eigenen Server. Logo.dev und Google sehen deine IP-Adresse nicht mehr.",
                    label: "Woher Logos kommen",
                },
                {
                    detail: "Mit Pro speichert das Öffnen deines Journals auf der Website eine unverschlüsselte Kopie in deinem Browser, damit es schneller lädt. Beim Abmelden wird sie gelöscht.",
                    label: "Journal auf der Website",
                },
            ],
            es: [
                {
                    detail: "Con Pro, el estado de cuenta que elijas va a nuestro servidor, y su texto a nuestro proveedor de IA con los números largos ocultos, e incluye tu nombre y dirección si aparecen. Luego se borra el archivo. Si ya permitiste las funciones de IA, no tienes que hacer nada y no te lo volveremos a preguntar.",
                    label: "Lectura de estados de cuenta en PDF",
                },
                {
                    detail: "La app ahora le pide los logos a nuestro propio servidor. Logo.dev y Google ya no ven tu dirección IP.",
                    label: "De dónde vienen los logos",
                },
                {
                    detail: "Con Pro, al abrir tu registro en el sitio web se guarda una copia sin cifrar en tu navegador para que cargue más rápido. Al cerrar sesión se borra.",
                    label: "Registro en el sitio web",
                },
            ],
            fr: [
                {
                    detail: "Avec Pro, le relevé que vous choisissez va sur notre serveur, et son texte à notre fournisseur d'IA avec les longs numéros masqués. Votre nom et votre adresse, s'ils y figurent, sont envoyés sans masquage. Le fichier est ensuite supprimé. Si vous avez déjà autorisé les fonctions d'IA, vous n'avez rien à faire et nous ne vous le redemanderons pas.",
                    label: "Lecture des relevés bancaires PDF",
                },
                {
                    detail: "L'app demande désormais les logos à notre propre serveur. Logo.dev et Google ne voient plus votre adresse IP.",
                    label: "D'où viennent les logos",
                },
                {
                    detail: "Avec Pro, ouvrir votre registre sur le site enregistre une copie non chiffrée dans votre navigateur pour charger plus vite. La déconnexion la supprime.",
                    label: "Registre sur le site",
                },
            ],
            pt: [
                {
                    detail: "Com o Pro, o extrato que você escolher vai para o nosso servidor, e o texto dele para o nosso provedor de IA com os números longos ocultos. Seu nome e endereço, se aparecerem, são enviados sem ocultar. Depois o arquivo é apagado. Se você já permitiu os recursos de IA, não precisa fazer nada e não perguntaremos de novo.",
                    label: "Leitura de extratos bancários em PDF",
                },
                {
                    detail: "O app agora pede os logos ao nosso próprio servidor. A Logo.dev e o Google não veem mais o seu endereço IP.",
                    label: "De onde vêm os logos",
                },
                {
                    detail: "Com o Pro, abrir seu registro no site salva uma cópia sem criptografia no navegador para carregar mais rápido. Sair da conta a apaga.",
                    label: "Registro no site",
                },
            ],
        },
        document: "privacy",
        effectiveAtMs: Date.UTC(2026, 10, 6),
        postedAtMs: Date.UTC(2026, 10, 6),
    },
    {
        changes: {
            en: [
                {
                    detail: "A website you add for a merchant, with its name and a general category, joins our shared merchant list so others see the logo. It isn't linked to you.",
                    label: "Adding a merchant's website",
                },
                {
                    detail: "We now email you before a material change to this policy or our Terms. Other changes, such as clearer wording, are only posted on the website.",
                    label: "When we email you about changes",
                },
            ],
            de: [
                {
                    detail: "Eine Website, die du für einen Händler hinzufügst, kommt mit seinem Namen und einer allgemeinen Kategorie in unsere geteilte Händlerliste, damit andere das Logo sehen. Sie ist nicht mit dir verknüpft.",
                    label: "Website eines Händlers hinzufügen",
                },
                {
                    detail: "Wir schreiben dir jetzt per E-Mail, bevor sich diese Richtlinie oder unsere Bedingungen wesentlich ändern. Andere Änderungen, etwa klarere Formulierungen, veröffentlichen wir nur auf der Website.",
                    label: "Wann wir dir wegen Änderungen schreiben",
                },
            ],
            es: [
                {
                    detail: "El sitio web que agregues para un comercio, con su nombre y una categoría general, entra en nuestra lista compartida para que otros vean el logo. No está vinculado a ti.",
                    label: "Agregar el sitio web de un comercio",
                },
                {
                    detail: "Ahora te enviamos un correo antes de un cambio importante en esta política o nuestros Términos. Otros cambios, como una redacción más clara, solo se publican en el sitio web.",
                    label: "Cuándo te avisamos de cambios por correo",
                },
            ],
            fr: [
                {
                    detail: "Le site que vous ajoutez pour un commerçant, avec son nom et une catégorie générale, rejoint notre liste partagée pour que d'autres voient le logo. Il n'est pas lié à vous.",
                    label: "Ajouter le site d'un commerçant",
                },
                {
                    detail: "Nous vous envoyons désormais un e-mail avant un changement important de cette politique ou de nos Conditions. Les autres changements, comme une formulation plus claire, sont seulement publiés sur le site.",
                    label: "Quand nous vous écrivons au sujet des changements",
                },
            ],
            pt: [
                {
                    detail: "O site que você adicionar para um comerciante, com o nome e uma categoria geral, entra na nossa lista compartilhada para que outros vejam o logo. Ele não fica vinculado a você.",
                    label: "Adicionar o site de um comerciante",
                },
                {
                    detail: "Agora enviamos um e-mail antes de uma mudança importante nesta política ou nos nossos Termos. Outras mudanças, como uma redação mais clara, são apenas publicadas no site.",
                    label: "Quando avisamos sobre mudanças por e-mail",
                },
            ],
        },
        document: "privacy",
        effectiveAtMs: Date.UTC(2026, 10, 8),
        postedAtMs: Date.UTC(2026, 10, 8),
    },
    {
        changes: {
            en: [
                {
                    detail: "A website you add for a merchant can be shared with everyone and stays on the shared list after you delete your account, until it expires.",
                    label: "Adding a merchant's website",
                },
            ],
            de: [
                {
                    detail: "Eine Website, die du für einen Händler hinzufügst, kann mit allen geteilt werden und bleibt nach dem Löschen deines Kontos auf der geteilten Liste, bis sie abläuft.",
                    label: "Website eines Händlers hinzufügen",
                },
            ],
            es: [
                {
                    detail: "El sitio web que agregues para un comercio se puede compartir con todos y sigue en la lista compartida después de que elimines tu cuenta, hasta que caduque.",
                    label: "Agregar el sitio web de un comercio",
                },
            ],
            fr: [
                {
                    detail: "Le site que vous ajoutez pour un commerçant peut être partagé avec tous et reste sur la liste partagée après la suppression de votre compte, jusqu'à son expiration.",
                    label: "Ajouter le site d'un commerçant",
                },
            ],
            pt: [
                {
                    detail: "O site que você adicionar para um comerciante pode ser compartilhado com todos e fica na lista compartilhada depois que você excluir sua conta, até expirar.",
                    label: "Adicionar o site de um comerciante",
                },
            ],
        },
        document: "terms",
        effectiveAtMs: Date.UTC(2026, 10, 8),
        postedAtMs: Date.UTC(2026, 10, 8),
    },
    {
        changes: {
            en: [
                {
                    detail: "The text of a bank statement PDF you import goes to Anthropic with long numbers masked, and can include your name and address.",
                    label: "Bank statement imports",
                },
                {
                    detail: "PostHog erases your analytics events in a later batch, so they can remain for a while after the app reports your account deleted.",
                    label: "Deleting your account",
                },
                {
                    detail: "An iCloud or Google backup of your phone can keep a copy of your ledger after you delete the app, and restore it if you reinstall.",
                    label: "Phone backups",
                },
                {
                    detail: "If you buy Pro on the web, Stripe receives your name, email, account ID, and the payment details you enter.",
                    label: "Stripe, for purchases on the web",
                },
            ],
            de: [
                {
                    detail: "Der Text eines PDF-Kontoauszugs, den du importierst, geht mit maskierten langen Zahlen an Anthropic und kann deinen Namen und deine Adresse enthalten.",
                    label: "Import von Kontoauszügen",
                },
                {
                    detail: "PostHog löscht deine Analyse-Ereignisse in einem späteren Durchlauf, sie können also noch eine Weile bestehen bleiben, nachdem die App dein Konto als gelöscht meldet.",
                    label: "Dein Konto löschen",
                },
                {
                    detail: "Eine iCloud- oder Google-Sicherung deines Handys kann eine Kopie deines Journals behalten, nachdem du die App gelöscht hast, und sie wiederherstellen, wenn du sie neu installierst.",
                    label: "Handy-Sicherungen",
                },
                {
                    detail: "Wenn du Pro im Web kaufst, erhält Stripe deinen Namen, deine E-Mail-Adresse, deine Konto-ID und die Zahlungsdaten, die du eingibst.",
                    label: "Stripe, für Käufe im Web",
                },
            ],
            es: [
                {
                    detail: "El texto de un estado de cuenta en PDF que importes llega a Anthropic con los números largos ocultos, y puede incluir tu nombre y tu dirección.",
                    label: "Importar estados de cuenta",
                },
                {
                    detail: "PostHog borra tus eventos de analíticas en un lote posterior, así que pueden seguir ahí un tiempo después de que la app indique que tu cuenta se eliminó.",
                    label: "Eliminar tu cuenta",
                },
                {
                    detail: "Una copia de seguridad de tu celular en iCloud o Google puede conservar una copia de tu registro después de eliminar la app y restaurarla si la vuelves a instalar.",
                    label: "Copias de seguridad del celular",
                },
                {
                    detail: "Si compras Pro en la web, Stripe recibe tu nombre, correo, ID de cuenta y los datos de pago que escribas.",
                    label: "Stripe, para las compras en la web",
                },
            ],
            fr: [
                {
                    detail: "Le texte d'un relevé bancaire PDF que vous importez est envoyé à Anthropic avec les longs numéros masqués, et peut inclure votre nom et votre adresse.",
                    label: "Import de relevés bancaires",
                },
                {
                    detail: "PostHog efface vos événements d'analyse lors d'un traitement ultérieur, ils peuvent donc subsister un moment après que l'app a indiqué la suppression de votre compte.",
                    label: "Suppression de votre compte",
                },
                {
                    detail: "Une sauvegarde iCloud ou Google de votre téléphone peut garder une copie de votre journal après la suppression de l'app, et la restaurer si vous la réinstallez.",
                    label: "Sauvegardes du téléphone",
                },
                {
                    detail: "Si vous achetez Pro sur le web, Stripe reçoit votre nom, votre e-mail, votre identifiant de compte et les données de paiement que vous saisissez.",
                    label: "Stripe, pour les achats sur le web",
                },
            ],
            pt: [
                {
                    detail: "O texto de um extrato bancário em PDF que você importar vai para a Anthropic com os números longos mascarados, e pode incluir seu nome e endereço.",
                    label: "Importar extratos bancários",
                },
                {
                    detail: "O PostHog apaga seus eventos de análise em um lote posterior, então eles podem continuar lá por um tempo depois que o app informar que sua conta foi excluída.",
                    label: "Excluir sua conta",
                },
                {
                    detail: "Um backup do seu celular no iCloud ou no Google pode guardar uma cópia dos seus lançamentos depois que você apagar o app, e restaurá-la se você reinstalar.",
                    label: "Backups do celular",
                },
                {
                    detail: "Se você comprar o Pro na web, a Stripe recebe seu nome, e-mail, ID de conta e os dados de pagamento que você informar.",
                    label: "Stripe, para as compras na web",
                },
            ],
        },
        document: "privacy",
        effectiveAtMs: Date.UTC(2026, 10, 9),
        postedAtMs: Date.UTC(2026, 10, 9),
    },
    {
        changes: {
            en: [
                {
                    detail: "Web purchases are sold through Link, a Stripe service, which charges you and sends your receipts. You cancel in Settings › Plan on the web, and deleting your account cancels a web subscription.",
                    label: "Buying Pro on the web",
                },
            ],
            de: [
                {
                    detail: "Web-Käufe werden über Link verkauft, einen Dienst von Stripe, der dich belastet und dir deine Belege schickt. Du kündigst im Web unter Einstellungen › Plan, und das Löschen deines Kontos kündigt ein Web-Abo.",
                    label: "Pro im Web kaufen",
                },
            ],
            es: [
                {
                    detail: "Las compras en la web se venden a través de Link, un servicio de Stripe, que te cobra y te envía los recibos. Cancelas en Configuración › Plan en la web, y eliminar tu cuenta cancela una suscripción de la web.",
                    label: "Comprar Pro en la web",
                },
            ],
            fr: [
                {
                    detail: "Les achats sur le web sont vendus via Link, un service de Stripe, qui vous débite et vous envoie les reçus. Vous résiliez dans Réglages › Forfait sur le web, et supprimer votre compte résilie un abonnement acheté sur le web.",
                    label: "Acheter Pro sur le web",
                },
            ],
            pt: [
                {
                    detail: "As compras na web são vendidas pelo Link, um serviço da Stripe, que faz a cobrança e envia os recibos. Você cancela em Ajustes › Plano na web, e apagar sua conta cancela uma assinatura da web.",
                    label: "Comprar o Pro na web",
                },
            ],
        },
        document: "terms",
        effectiveAtMs: Date.UTC(2026, 10, 9),
        postedAtMs: Date.UTC(2026, 10, 9),
    },
    {
        changes: {
            en: [
                {
                    detail: "Changes that affect your data or rights get at least 30 days' notice in the app and by email, with at most one email a month unless a change can't wait. New optional features are described here from the day they ship and listed in the next email.",
                    label: "How we tell you about changes",
                },
                {
                    detail: "If you turn on the daily reminder in a web browser, our servers check whether you logged anything that day and send it through that browser's push service. It holds no amounts or entries.",
                    label: "Reminders on the web",
                },
                {
                    detail: "Rules you create on the web to file entries sync with your ledger: their names, what they look for, and the category and tags they set.",
                    label: "Rules on the web",
                },
                {
                    detail: "If you turn on a link for a report on the web, our servers keep a copy of that report, with percentages in place of amounts if you choose, and show it to anyone with the link until you turn it off, it expires, or you delete your account.",
                    label: "Sharing a report with a link",
                },
                {
                    detail: "If you start a Pro free trial on the web, we email you two days before the first charge with its date, the amount, and how to cancel.",
                    label: "A reminder before a trial ends",
                },
                {
                    detail: "Recurring charges you pause on the web, and until when, sync with your ledger, as do the repeating merchants you mark as not recurring.",
                    label: "Recurring on the web",
                },
                {
                    detail: "After your first entry, the app and this website can ask where you heard about Outlayr. Answering is optional, and your answer goes to PostHog with the rest of the analytics.",
                    label: "Where you heard about us",
                },
                {
                    detail: "Our servers now build each website page from your synced ledger, so your browser no longer keeps a copy of it. An entry you save waits in your browser only until our servers confirm it, and signing out deletes it.",
                    label: "Your ledger on the website",
                },
                {
                    detail: "When you import data into your ledger on this website, it tells PostHog the kind of import and how many rows it brought in, rounded to a range such as 10 to 99, as the app already does.",
                    label: "Imports on the web",
                },
                {
                    detail: "On Android, text messages now have a switch for each sender instead of one for the whole app. Short codes, the kind banks send from, start on once you turn bank texts on, and names and phone numbers stay off until you turn each one on. The phone keeps the latest text from each sender, and a text is sent to be read without the sender's name or number.",
                    label: "Bank text messages on Android",
                },
                {
                    detail: "Voice entry now sends the audio to ElevenLabs as you talk, through our server on Cloudflare, which keeps none of it. The text then goes to our server with your account and category names, as before.",
                    label: "Voice entry while you speak",
                },
                {
                    detail: "In the icon picker you can paste a link to a website or an image. Our logo server fetches that logo or image and keeps a copy, and when you save the entry, the merchant name and that logo join the shared merchant list so other people who log that merchant see it. It isn't linked to you.",
                    label: "Logos from a link",
                },
                {
                    detail: "You earn a month when a friend you invited buys Pro, instead of when they log on three days. You see whether they bought it, never what they paid.",
                    label: "Invites",
                },
                {
                    detail: "You can choose up to 5 screenshots at once, and each order on them becomes its own plan. Along with them we send the names of your cards and loans, so each plan goes into the right one, and Claude also reads each order's name.",
                    label: "Installment plan import",
                },
                {
                    detail: "With Smart fill on, a merchant Outlayr doesn't recognize is sent the moment you pay. If the answer takes a few seconds, it reaches your iPhone through Apple's push service, encrypted so Apple can't read it, and we keep your iPhone's push address until you turn Smart fill off, sign out, or delete your account.",
                    label: "Apple Pay purchases",
                },
            ],
            de: [
                {
                    detail: "Änderungen, die deine Daten oder Rechte betreffen, kündigen wir mindestens 30 Tage vorher in der App und per E-Mail an, mit höchstens einer E-Mail im Monat, außer eine Änderung kann nicht warten. Neue optionale Funktionen werden hier ab dem Tag ihrer Veröffentlichung beschrieben und in der nächsten E-Mail aufgeführt.",
                    label: "Wie wir dich über Änderungen informieren",
                },
                {
                    detail: "Wenn du die tägliche Erinnerung in einem Webbrowser einschaltest, prüfen unsere Server, ob du an diesem Tag etwas erfasst hast, und senden sie über den Push-Dienst dieses Browsers. Sie enthält keine Beträge oder Einträge.",
                    label: "Erinnerungen im Web",
                },
                {
                    detail: "Regeln, die du im Web anlegst, um Einträge zuzuordnen, werden mit deinem Journal synchronisiert: ihre Namen, wonach sie suchen und die Kategorie und Tags, die sie setzen.",
                    label: "Regeln im Web",
                },
                {
                    detail: "Wenn du im Web einen Link für einen Bericht einschaltest, bewahren unsere Server eine Kopie dieses Berichts auf, auf Wunsch mit Prozenten statt Beträgen, und zeigen sie jedem mit dem Link, bis du ihn ausschaltest, er abläuft oder du dein Konto löschst.",
                    label: "Bericht per Link teilen",
                },
                {
                    detail: "Wenn du im Web eine kostenlose Pro-Testphase startest, schreiben wir dir zwei Tage vor der ersten Abbuchung per E-Mail mit Datum, Betrag und dem Weg zur Kündigung.",
                    label: "Eine Erinnerung vor dem Ende einer Testphase",
                },
                {
                    detail: "Wiederkehrende Zahlungen, die du im Web pausierst, und bis wann, werden mit deinem Journal synchronisiert, ebenso Händler mit wiederholten Zahlungen, die du als nicht wiederkehrend markierst.",
                    label: "Wiederkehrendes im Web",
                },
                {
                    detail: "Nach deinem ersten Eintrag können die App und diese Website fragen, woher du Outlayr kennst. Die Antwort ist freiwillig und geht mit den übrigen Analysedaten an PostHog.",
                    label: "Woher du uns kennst",
                },
                {
                    detail: "Unsere Server bauen jede Seite der Website jetzt aus deinem synchronisierten Haushaltsbuch, daher behält dein Browser keine Kopie mehr davon. Ein Eintrag, den du speicherst, wartet nur so lange in deinem Browser, bis unsere Server ihn bestätigen, und beim Abmelden wird er gelöscht.",
                    label: "Dein Haushaltsbuch auf der Website",
                },
                {
                    detail: "Wenn du auf dieser Website Daten in dein Journal importierst, teilt sie PostHog die Art des Imports mit und wie viele Zeilen er gebracht hat, gerundet auf einen Bereich wie 10 bis 99, wie es die App schon tut.",
                    label: "Importe im Web",
                },
                {
                    detail: "Auf Android hat jetzt jeder Absender einen eigenen Schalter für Textnachrichten, statt eines einzigen für die ganze App. Kurznummern, von denen Banken senden, sind eingeschaltet, sobald du Bank-SMS einschaltest, und Namen und Telefonnummern bleiben aus, bis du jede einzeln einschaltest. Das Handy behält die neueste Nachricht jedes Absenders, und eine Nachricht wird ohne Namen oder Nummer des Absenders zum Lesen gesendet.",
                    label: "Bank-SMS auf Android",
                },
                {
                    detail: "Die Spracheingabe sendet das Audio jetzt schon beim Sprechen an ElevenLabs, über unseren Server bei Cloudflare, der nichts davon speichert. Der Text geht dann wie bisher mit deinen Konto- und Kategorienamen an unseren Server.",
                    label: "Spracheingabe während du sprichst",
                },
                {
                    detail: "In der Symbolauswahl kannst du einen Link zu einer Website oder einem Bild einfügen. Unser Logo-Server holt dieses Logo oder Bild und behält eine Kopie, und wenn du den Eintrag speicherst, kommen der Händlername und dieses Logo in die geteilte Händlerliste, damit andere Personen, die diesen Händler erfassen, es sehen. Es ist nicht mit dir verknüpft.",
                    label: "Logos aus einem Link",
                },
                {
                    detail: "Du bekommst einen Monat, wenn ein eingeladener Freund Pro kauft, statt wenn er an drei Tagen erfasst. Du siehst, ob er es gekauft hat, nie, was er bezahlt hat.",
                    label: "Einladungen",
                },
                {
                    detail: "Du kannst bis zu 5 Screenshots auf einmal wählen, und jede Bestellung darauf wird ein eigener Plan. Dazu senden wir die Namen deiner Karten und Kredite, damit jeder Plan im richtigen landet, und Claude liest auch den Namen jeder Bestellung.",
                    label: "Import von Ratenplänen",
                },
                {
                    detail: "Bei eingeschaltetem „Intelligentes Ausfüllen“ wird ein Händler, den Outlayr nicht kennt, sofort beim Bezahlen gesendet. Dauert die Antwort ein paar Sekunden, kommt sie über Apples Push-Dienst auf dein iPhone, verschlüsselt, sodass Apple sie nicht lesen kann, und wir speichern die Push-Adresse deines iPhones, bis du „Intelligentes Ausfüllen“ ausschaltest, dich abmeldest oder dein Konto löschst.",
                    label: "Apple-Pay-Käufe",
                },
            ],
            es: [
                {
                    detail: "Los cambios que afectan tus datos o derechos se avisan con al menos 30 días en la app y por correo, con un máximo de un correo al mes salvo que un cambio no pueda esperar. Las nuevas funciones opcionales se describen aquí desde el día en que se lanzan y se incluyen en el siguiente correo.",
                    label: "Cómo te avisamos de los cambios",
                },
                {
                    detail: "Si activas el recordatorio diario en un navegador web, nuestros servidores comprueban si registraste algo ese día y lo envían por el servicio push de ese navegador. No incluye montos ni movimientos.",
                    label: "Recordatorios en la web",
                },
                {
                    detail: "Las reglas que creas en la web para clasificar entradas se sincronizan con tu registro: su nombre, lo que buscan, y la categoría y las etiquetas que asignan.",
                    label: "Reglas en la web",
                },
                {
                    detail: "Si activas un enlace para un informe en la web, nuestros servidores guardan una copia de ese informe, con porcentajes en lugar de montos si lo prefieres, y la muestran a cualquiera que tenga el enlace hasta que lo desactives, caduque o borres tu cuenta.",
                    label: "Compartir un informe con un enlace",
                },
                {
                    detail: "Si empiezas una prueba gratis de Pro en la web, te enviamos un correo dos días antes del primer cobro con la fecha, el monto y cómo cancelar.",
                    label: "Un recordatorio antes de que termine la prueba",
                },
                {
                    detail: "Los cargos recurrentes que pausas en la web, y hasta cuándo, se sincronizan con tu registro, al igual que los comercios repetidos que marcas como no recurrentes.",
                    label: "Recurrentes en la web",
                },
                {
                    detail: "Después de tu primera entrada, la app y este sitio web pueden preguntarte dónde supiste de Outlayr. Responder es opcional, y tu respuesta va a PostHog con el resto de las analíticas.",
                    label: "Dónde supiste de nosotros",
                },
                {
                    detail: "Nuestros servidores ahora arman cada página del sitio web a partir de tu registro sincronizado, así que tu navegador ya no guarda una copia. Una entrada que guardas espera en tu navegador solo hasta que nuestros servidores la confirman, y al cerrar sesión se borra.",
                    label: "Tu registro en el sitio web",
                },
                {
                    detail: "Cuando importas datos a tu registro en este sitio web, le dice a PostHog el tipo de importación y cuántas filas trajo, redondeado a un rango como de 10 a 99, como ya lo hace la app.",
                    label: "Importaciones en la web",
                },
                {
                    detail: "En Android, los mensajes de texto ahora tienen un interruptor por remitente en vez de uno para toda la app. Cuando activas los mensajes del banco, los números cortos, como los que usan los bancos, vienen activados, y los nombres y números de teléfono quedan desactivados hasta que actives cada uno. El celular guarda el último mensaje de cada remitente, y el texto se envía a leer sin el nombre ni el número del remitente.",
                    label: "Mensajes de texto del banco en Android",
                },
                {
                    detail: "La entrada por voz ahora envía el audio a ElevenLabs mientras hablas, a través de nuestro servidor en Cloudflare, que no conserva nada. Luego el texto va a nuestro servidor con los nombres de tus cuentas y categorías, como antes.",
                    label: "Entrada por voz mientras hablas",
                },
                {
                    detail: "En el selector de ícono puedes pegar un enlace a un sitio web o a una imagen. Nuestro servidor de logos busca ese logo o esa imagen y guarda una copia, y al guardar la entrada, el nombre del comercio y ese logo se suman a la lista compartida de comercios para que otras personas que registren ese comercio lo vean. No se vincula contigo.",
                    label: "Logos desde un enlace",
                },
                {
                    detail: "Ganas un mes cuando un amigo que invitaste compra Pro, en lugar de cuando registra en tres días. Ves si lo compró, nunca cuánto pagó.",
                    label: "Invitaciones",
                },
                {
                    detail: "Puedes elegir hasta 5 capturas a la vez, y cada compra que aparece en ellas se vuelve su propio plan. Junto con ellas enviamos los nombres de tus tarjetas y préstamos, para que cada plan quede en la correcta, y Claude también lee el nombre de cada compra.",
                    label: "Importación de planes de cuotas",
                },
                {
                    detail: "Con Autocompletado activado, un comercio que Outlayr no reconoce se envía en el momento en que pagas. Si la respuesta tarda unos segundos, llega a tu iPhone por el servicio push de Apple, cifrada para que Apple no pueda leerla, y guardamos la dirección push de tu iPhone hasta que desactives Autocompletado, cierres sesión o borres tu cuenta.",
                    label: "Compras con Apple Pay",
                },
            ],
            fr: [
                {
                    detail: "Les modifications qui touchent vos données ou vos droits sont annoncées au moins 30 jours à l'avance dans l'app et par e-mail, avec au plus un e-mail par mois sauf si une modification ne peut pas attendre. Les nouvelles fonctions facultatives sont décrites ici dès leur sortie et mentionnées dans le prochain e-mail.",
                    label: "Comment nous vous informons des modifications",
                },
                {
                    detail: "Si vous activez le rappel quotidien dans un navigateur web, nos serveurs vérifient si vous avez saisi quelque chose ce jour-là et l'envoient via le service push de ce navigateur. Il ne contient ni montants ni opérations.",
                    label: "Rappels sur le web",
                },
                {
                    detail: "Les règles que vous créez sur le web pour classer vos opérations sont synchronisées avec votre journal : leur nom, ce qu'elles recherchent, ainsi que la catégorie et les étiquettes qu'elles attribuent.",
                    label: "Règles sur le web",
                },
                {
                    detail: "Si vous activez un lien pour un rapport sur le web, nos serveurs gardent une copie de ce rapport, avec des pourcentages à la place des montants si vous le choisissez, et la montrent à toute personne disposant du lien jusqu'à ce que vous le désactiviez, qu'il expire ou que vous supprimiez votre compte.",
                    label: "Partager un rapport avec un lien",
                },
                {
                    detail: "Si vous commencez un essai gratuit de Pro sur le web, nous vous écrivons deux jours avant le premier paiement avec sa date, le montant et comment résilier.",
                    label: "Un rappel avant la fin de l'essai",
                },
                {
                    detail: "Les paiements récurrents que vous mettez en pause sur le web, et jusqu'à quand, sont synchronisés avec votre journal, tout comme les commerçants répétés que vous marquez comme non récurrents.",
                    label: "Paiements récurrents sur le web",
                },
                {
                    detail: "Après votre première opération, l'app et ce site web peuvent vous demander comment vous avez connu Outlayr. Répondre est facultatif, et votre réponse est envoyée à PostHog avec le reste des analyses.",
                    label: "Comment vous nous avez connus",
                },
                {
                    detail: "Nos serveurs construisent désormais chaque page du site web à partir de votre journal synchronisé : votre navigateur n’en garde donc plus de copie. Une opération que vous enregistrez attend dans votre navigateur seulement jusqu’à ce que nos serveurs la confirment, et se déconnecter la supprime.",
                    label: "Votre journal sur le site web",
                },
                {
                    detail: "Quand vous importez des données dans votre journal sur ce site web, il indique à PostHog le type d'import et combien de lignes il a ajoutées, arrondi à une fourchette comme 10 à 99, comme le fait déjà l'app.",
                    label: "Imports sur le web",
                },
                {
                    detail: "Sur Android, les SMS ont désormais un interrupteur par expéditeur plutôt qu'un seul pour toute l'app. Une fois les SMS de la banque activés, les numéros courts, comme ceux qu'utilisent les banques, sont activés au départ, et les noms et numéros de téléphone restent désactivés jusqu'à ce que vous activiez chacun d'eux. Le téléphone conserve le dernier SMS de chaque expéditeur, et le texte est envoyé pour lecture sans le nom ni le numéro de l'expéditeur.",
                    label: "SMS de la banque sur Android",
                },
                {
                    detail: "La saisie vocale envoie désormais l'audio à ElevenLabs pendant que vous parlez, via notre serveur sur Cloudflare, qui n'en garde rien. Le texte part ensuite vers notre serveur avec les noms de vos comptes et catégories, comme avant.",
                    label: "Saisie vocale pendant que vous parlez",
                },
                {
                    detail: "Dans le sélecteur d'icône, vous pouvez coller un lien vers un site web ou une image. Notre serveur de logos récupère ce logo ou cette image et en garde une copie, et quand vous enregistrez l'opération, le nom du commerçant et ce logo rejoignent la liste partagée des commerçants pour que les autres personnes qui enregistrent ce commerçant le voient. Ce n'est pas lié à vous.",
                    label: "Des logos à partir d'un lien",
                },
                {
                    detail: "Vous gagnez un mois quand un ami que vous avez invité achète Pro, au lieu de quand il saisit des opérations trois jours. Vous voyez s'il l'a acheté, jamais ce qu'il a payé.",
                    label: "Invitations",
                },
                {
                    detail: "Vous pouvez choisir jusqu'à 5 captures d'écran à la fois, et chaque commande qui y figure devient son propre échéancier. Nous envoyons avec elles les noms de vos cartes et prêts, pour que chaque échéancier aille dans le bon, et Claude lit aussi le nom de chaque commande.",
                    label: "Import d'échéanciers",
                },
                {
                    detail: "Avec le Remplissage intelligent activé, un commerçant qu'Outlayr ne reconnaît pas est envoyé au moment où vous payez. Si la réponse prend quelques secondes, elle arrive sur votre iPhone via le service push d'Apple, chiffrée pour qu'Apple ne puisse pas la lire, et nous gardons l'adresse push de votre iPhone jusqu'à ce que vous désactiviez le Remplissage intelligent, vous déconnectiez ou supprimiez votre compte.",
                    label: "Achats Apple Pay",
                },
            ],
            pt: [
                {
                    detail: "Mudanças que afetam seus dados ou direitos são avisadas com pelo menos 30 dias no app e por e-mail, com no máximo um e-mail por mês, a menos que uma mudança não possa esperar. Novos recursos opcionais são descritos aqui desde o dia em que são lançados e incluídos no próximo e-mail.",
                    label: "Como avisamos sobre mudanças",
                },
                {
                    detail: "Se você ativar o lembrete diário em um navegador web, nossos servidores verificam se você registrou algo naquele dia e enviam pelo serviço push desse navegador. Não inclui valores nem lançamentos.",
                    label: "Lembretes na web",
                },
                {
                    detail: "As regras que você cria na web para classificar lançamentos são sincronizadas com os seus lançamentos: o nome, o que procuram, e a categoria e as tags que atribuem.",
                    label: "Regras na web",
                },
                {
                    detail: "Se você ativar um link para um relatório na web, nossos servidores guardam uma cópia desse relatório, com porcentagens no lugar dos valores se você preferir, e a mostram a qualquer pessoa com o link até você desativá-lo, ele expirar ou você excluir sua conta.",
                    label: "Compartilhar um relatório com um link",
                },
                {
                    detail: "Se você começar um teste grátis do Pro na web, enviamos um e-mail dois dias antes da primeira cobrança com a data, o valor e como cancelar.",
                    label: "Um lembrete antes do fim do teste",
                },
                {
                    detail: "As cobranças recorrentes que você pausa na web, e até quando, são sincronizadas com os seus lançamentos, assim como os estabelecimentos repetidos que você marca como não recorrentes.",
                    label: "Recorrentes na web",
                },
                {
                    detail: "Depois do seu primeiro lançamento, o app e este site podem perguntar onde você conheceu o Outlayr. Responder é opcional, e sua resposta vai para o PostHog com o resto das análises.",
                    label: "Onde você nos conheceu",
                },
                {
                    detail: "Nossos servidores agora montam cada página do site a partir dos seus lançamentos sincronizados, então seu navegador não guarda mais uma cópia deles. Um lançamento que você salva espera no seu navegador só até nossos servidores confirmá-lo, e sair da conta o apaga.",
                    label: "Seus lançamentos no site",
                },
                {
                    detail: "Quando você importa dados para seu livro-caixa neste site, ele informa ao PostHog o tipo de importação e quantas linhas ela trouxe, arredondado a uma faixa como de 10 a 99, como o app já faz.",
                    label: "Importações na web",
                },
                {
                    detail: "No Android, as mensagens de texto agora têm um interruptor por remetente em vez de um para o app inteiro. Quando você ativa as mensagens do banco, os números curtos, como os que os bancos usam, começam ativados, e nomes e números de telefone ficam desativados até você ativar cada um. O celular guarda a mensagem mais recente de cada remetente, e o texto é enviado para leitura sem o nome nem o número do remetente.",
                    label: "Mensagens de texto do banco no Android",
                },
                {
                    detail: "O lançamento por voz agora envia o áudio à ElevenLabs enquanto você fala, pelo nosso servidor na Cloudflare, que não guarda nada. Depois o texto vai ao nosso servidor com os nomes das suas contas e categorias, como antes.",
                    label: "Lançamento por voz enquanto você fala",
                },
                {
                    detail: "No seletor de ícone você pode colar um link para um site ou uma imagem. Nosso servidor de logos busca esse logo ou essa imagem e guarda uma cópia, e quando você salva o lançamento, o nome do estabelecimento e esse logo entram na lista compartilhada de estabelecimentos para que outras pessoas que registram esse estabelecimento o vejam. Não é vinculado a você.",
                    label: "Logos a partir de um link",
                },
                {
                    detail: "Você ganha um mês quando um amigo que você convidou compra o Pro, em vez de quando ele registra em três dias. Você vê se ele comprou, nunca quanto pagou.",
                    label: "Convites",
                },
                {
                    detail: "Você pode escolher até 5 capturas de tela de uma vez, e cada pedido nelas vira um parcelamento próprio. Junto com elas enviamos os nomes dos seus cartões e empréstimos, para que cada parcelamento vá para o certo, e o Claude também lê o nome de cada pedido.",
                    label: "Importação de parcelamentos",
                },
                {
                    detail: "Com o Preenchimento inteligente ativado, um estabelecimento que o Outlayr não reconhece é enviado no momento em que você paga. Se a resposta levar alguns segundos, ela chega ao seu iPhone pelo serviço push da Apple, criptografada para que a Apple não consiga ler, e guardamos o endereço push do seu iPhone até você desativar o Preenchimento inteligente, sair da conta ou excluir sua conta.",
                    label: "Compras com Apple Pay",
                },
            ],
        },
        document: "privacy",
        effectiveAtMs: NOVEMBER_NOTICE_AT_MS,
        postedAtMs: Date.UTC(2026, 10, 18),
    },
    {
        changes: {
            en: [
                {
                    detail: "A material change gets at least 30 days' notice in the app and by email. A new optional feature can apply from the day it ships, and a new account follows the version posted when it signs up.",
                    label: "How these terms change",
                },
                {
                    detail: "If you paste a link to an image, you confirm you have the right to share it. We show it to everyone who logs that merchant and may remove it at any time.",
                    label: "Images you paste",
                },
                {
                    detail: "You get a month when a friend you invited buys Pro, monthly, yearly or lifetime, instead of when they log on three days. A free trial, a refunded purchase, or a month from an invite doesn't count.",
                    label: "Months from invites",
                },
                {
                    detail: "One import of up to 5 screenshots counts as one capture.",
                    label: "Installment plan import",
                },
            ],
            de: [
                {
                    detail: "Eine wesentliche Änderung kündigen wir mindestens 30 Tage vorher in der App und per E-Mail an. Eine neue optionale Funktion kann ab dem Tag ihrer Veröffentlichung gelten, und ein neues Konto folgt der Fassung, die bei der Anmeldung veröffentlicht ist.",
                    label: "Wie sich diese Bedingungen ändern",
                },
                {
                    detail: "Wenn du einen Link zu einem Bild einfügst, bestätigst du, dass du das Recht hast, es zu teilen. Wir zeigen es allen, die diesen Händler erfassen, und können es jederzeit entfernen.",
                    label: "Eingefügte Bilder",
                },
                {
                    detail: "Du bekommst einen Monat, wenn ein eingeladener Freund Pro kauft, monatlich, jährlich oder auf Lebenszeit, statt wenn er an drei Tagen erfasst. Eine Testphase, ein erstatteter Kauf oder ein Monat aus einer Einladung zählt nicht.",
                    label: "Monate aus Einladungen",
                },
                {
                    detail: "Ein Import mit bis zu 5 Screenshots zählt als eine Erfassung.",
                    label: "Import von Ratenplänen",
                },
            ],
            es: [
                {
                    detail: "Un cambio sustancial se avisa con al menos 30 días en la app y por correo. Una nueva función opcional puede aplicarse desde el día en que se lanza, y una cuenta nueva se rige por la versión publicada al registrarse.",
                    label: "Cómo cambian estos términos",
                },
                {
                    detail: "Si pegas un enlace a una imagen, confirmas que tienes derecho a compartirla. La mostramos a todas las personas que registren ese comercio y podemos eliminarla en cualquier momento.",
                    label: "Imágenes que pegas",
                },
                {
                    detail: "Recibes un mes cuando un amigo que invitaste compra Pro, mensual, anual o de por vida, en lugar de cuando registra en tres días. Una prueba gratis, una compra reembolsada o un mes por invitación no cuenta.",
                    label: "Meses por invitaciones",
                },
                {
                    detail: "Una importación de hasta 5 capturas cuenta como una captura.",
                    label: "Importación de planes de cuotas",
                },
            ],
            fr: [
                {
                    detail: "Une modification importante est annoncée au moins 30 jours à l'avance dans l'app et par e-mail. Une nouvelle fonction facultative peut s'appliquer dès sa sortie, et un nouveau compte suit la version publiée au moment de son inscription.",
                    label: "Comment ces conditions changent",
                },
                {
                    detail: "Si vous collez un lien vers une image, vous confirmez avoir le droit de la partager. Nous la montrons à toutes les personnes qui enregistrent ce commerçant et pouvons la supprimer à tout moment.",
                    label: "Les images que vous collez",
                },
                {
                    detail: "Vous recevez un mois quand un ami que vous avez invité achète Pro, mensuel, annuel ou à vie, au lieu de quand il saisit des opérations trois jours. Un essai gratuit, un achat remboursé ou un mois obtenu par invitation ne compte pas.",
                    label: "Mois obtenus par invitation",
                },
                {
                    detail: "Un import d'au plus 5 captures d'écran compte comme une capture.",
                    label: "Import d'échéanciers",
                },
            ],
            pt: [
                {
                    detail: "Uma mudança relevante é avisada com pelo menos 30 dias no app e por e-mail. Um novo recurso opcional pode valer desde o dia em que é lançado, e uma conta nova segue a versão publicada ao ser criada.",
                    label: "Como estes termos mudam",
                },
                {
                    detail: "Se você colar um link para uma imagem, confirma que tem direito de compartilhá-la. Nós a mostramos a todos que registram esse estabelecimento e podemos removê-la a qualquer momento.",
                    label: "Imagens que você cola",
                },
                {
                    detail: "Você ganha um mês quando um amigo que você convidou compra o Pro, mensal, anual ou vitalício, em vez de quando ele registra em três dias. Um teste grátis, uma compra reembolsada ou um mês de convite não conta.",
                    label: "Meses por convites",
                },
                {
                    detail: "Uma importação de até 5 capturas de tela conta como uma captura.",
                    label: "Importação de parcelamentos",
                },
            ],
        },
        document: "terms",
        effectiveAtMs: NOVEMBER_NOTICE_AT_MS,
        postedAtMs: Date.UTC(2026, 10, 16),
    },
    {
        changes: {
            en: [
                {
                    detail: "With Pro, automation tools can add entries with a token you create, and they wait on our servers until your device collects them. Web addresses you add receive each new entry's amount, currency, date, note, and category and account names. Both are kept until you remove them.",
                    label: "Webhooks",
                },
                {
                    detail: "With Share analytics on: when the app sets the reminder for your second entry, and when you open the app from a reminder. Never amounts, names or notes.",
                    label: "Reminders in analytics",
                },
                {
                    detail: "With Share analytics on: which step of the app tour you reach, and whether you finish, skip or replay it. Never amounts, names or notes.",
                    label: "The app tour in analytics",
                },
                {
                    detail: "With Share analytics on: when you start setting up auto-log, whether auto-log can read your notifications or texts when you come back from your phone's settings or you skip the step, and when its shortcut first runs in each profile. Never amounts, merchants or notification text.",
                    label: "Auto-log setup in analytics",
                },
                {
                    detail: "With Share analytics on: during setup, which of the four goals you pick, whether you keep the suggested monthly budget or skip it, and when you finish. Never amounts, names or notes.",
                    label: "Setup in analytics",
                },
                {
                    detail: "Once you sign in on the web, while the PostHog cookie is on: when you sign in and how, when you add an entry (expense or income, typed or spoken), when Outlayr Pro opens, and which plan you pick when you start a checkout. From then until you sign out, that browser's events in the web app are linked to your account ID, starting from a new random ID so earlier visits stay unlinked. Never amounts, merchants or notes.",
                    label: "Web app analytics",
                },
                {
                    detail: "With Pro you can keep separate profiles, such as Work or Family. Each profile's name, icon, and color sync with its own ledger. The web app can open every profile. A connected AI assistant and Notion imports use only your Personal profile.",
                    label: "Profiles",
                },
                {
                    detail: "ElevenLabs also receives your account and category names while you speak an entry, so it spells them the way your ledger does.",
                    label: "Voice entry spelling",
                },
                {
                    detail: "With Pro, a profile's owner can invite up to 5 people to share it. Everyone in it sees and can change its ledger and photos, and sees the first names of the people in it, including on the entries they logged.",
                    label: "Shared profiles",
                },
                {
                    detail: "We no longer email you before a Pro free trial you started on the web turns paid.",
                    label: "A reminder before a trial ends",
                },
                {
                    detail: "A change that needs notice takes effect the day we email you about it.",
                    label: "How we tell you about changes",
                },
            ],
            de: [
                {
                    detail: "Mit Pro können Automatisierungsdienste mit einem Token, das du erstellst, Einträge hinzufügen, die auf unseren Servern warten, bis dein Gerät sie abholt. Webadressen, die du hinzufügst, erhalten von jedem neuen Eintrag Betrag, Währung, Datum, Notiz und die Namen von Kategorie und Konto. Beides bleibt gespeichert, bis du es entfernst.",
                    label: "Webhooks",
                },
                {
                    detail: "Mit eingeschaltetem „Analysedaten teilen“: wann die App die Erinnerung an deinen zweiten Eintrag plant und wann du die App über eine Erinnerung öffnest. Nie Beträge, Namen oder Notizen.",
                    label: "Erinnerungen in Analysen",
                },
                {
                    detail: "Mit eingeschaltetem „Analysedaten teilen“: welchen Schritt der App-Tour du erreichst und ob du sie beendest, überspringst oder neu startest. Nie Beträge, Namen oder Notizen.",
                    label: "Die App-Tour in Analysen",
                },
                {
                    detail: "Mit eingeschaltetem „Analysedaten teilen“: wann du mit dem Einrichten der Auto-Erfassung beginnst, ob die Auto-Erfassung deine Benachrichtigungen oder SMS lesen kann, wenn du aus den Einstellungen deines Telefons zurückkommst, oder ob du den Schritt überspringst, und wann ihr Kurzbefehl in jedem Profil zum ersten Mal läuft. Nie Beträge, Händler oder Benachrichtigungstexte.",
                    label: "Einrichten der Auto-Erfassung in Analysen",
                },
                {
                    detail: "Mit eingeschaltetem „Analysedaten teilen“: welches der vier Ziele du bei der Einrichtung wählst, ob du das vorgeschlagene Monatsbudget übernimmst oder überspringst und wann du fertig bist. Nie Beträge, Namen oder Notizen.",
                    label: "Die Einrichtung in Analysen",
                },
                {
                    detail: "Sobald du dich im Web anmeldest und solange das PostHog-Cookie aktiv ist: wann und wie du dich anmeldest, wann du einen Eintrag hinzufügst (Ausgabe oder Einnahme, getippt oder gesprochen), wann sich Outlayr Pro öffnet und welchen Plan du wählst, wenn du einen Kauf beginnst. Ab dann bis zur Abmeldung werden die Ereignisse dieses Browsers in der Web-App mit deiner Konto-ID verknüpft, beginnend mit einer neuen zufälligen ID, sodass frühere Besuche nicht verknüpft werden. Nie Beträge, Händler oder Notizen.",
                    label: "Analysen in der Web-App",
                },
                {
                    detail: "Mit Pro kannst du getrennte Profile führen, etwa Arbeit oder Familie. Name, Symbol und Farbe jedes Profils werden mit seinem eigenen Haushaltsbuch synchronisiert. Die Web-App kann jedes Profil öffnen. Ein verbundener KI-Assistent und Notion-Importe nutzen nur dein Profil „Privat“.",
                    label: "Profile",
                },
                {
                    detail: "ElevenLabs erhält bei der Spracheingabe auch deine Konto- und Kategorienamen, damit es sie so schreibt wie dein Haushaltsbuch.",
                    label: "Schreibweise bei der Spracheingabe",
                },
                {
                    detail: "Mit Pro kann der Eigentümer eines Profils bis zu 5 Personen einladen, es zu teilen. Alle darin sehen sein Haushaltsbuch und seine Fotos und können sie ändern, und sie sehen die Vornamen der Mitglieder, auch bei den Einträgen, die sie erfasst haben.",
                    label: "Geteilte Profile",
                },
                {
                    detail: "Wir senden dir keine E-Mail mehr, bevor eine im Web gestartete kostenlose Pro-Testphase kostenpflichtig wird.",
                    label: "Eine Erinnerung vor dem Ende einer Testphase",
                },
                {
                    detail: "Eine Änderung, die eine Mitteilung erfordert, tritt an dem Tag in Kraft, an dem wir dir die E-Mail dazu senden.",
                    label: "Wie wir dich über Änderungen informieren",
                },
            ],
            es: [
                {
                    detail: "Con Pro, las herramientas de automatización pueden agregar entradas con un token que creas, y esperan en nuestros servidores hasta que tu dispositivo las recoge. Las direcciones web que agregas reciben de cada entrada nueva el monto, la moneda, la fecha, la nota y los nombres de la categoría y la cuenta. Ambos se guardan hasta que los quites.",
                    label: "Webhooks",
                },
                {
                    detail: "Con Compartir analíticas activado: cuándo la app programa el recordatorio de tu segunda entrada y cuándo abres la app desde un recordatorio. Nunca montos, nombres ni notas.",
                    label: "Recordatorios en analíticas",
                },
                {
                    detail: "Con Compartir analíticas activado: a qué paso del recorrido por la app llegas y si lo terminas, lo saltas o lo repites. Nunca montos, nombres ni notas.",
                    label: "El recorrido por la app en analíticas",
                },
                {
                    detail: "Con Compartir analíticas activado: cuándo empiezas a configurar el registro automático, si el registro automático puede leer tus notificaciones o SMS cuando vuelves de los ajustes de tu teléfono o si saltas el paso, y cuándo su atajo se ejecuta por primera vez en cada perfil. Nunca montos, comercios ni el texto de las notificaciones.",
                    label: "Configuración del registro automático en analíticas",
                },
                {
                    detail: "Con Compartir analíticas activado: durante la configuración inicial, cuál de las cuatro metas eliges, si te quedas con el presupuesto mensual sugerido o lo saltas, y cuándo terminas. Nunca montos, nombres ni notas.",
                    label: "La configuración inicial en analíticas",
                },
                {
                    detail: "Cuando inicias sesión en la web y mientras la cookie de PostHog esté activada: cuándo inicias sesión y cómo, cuándo agregas una entrada (gasto o ingreso, escrita o dictada), cuándo se abre Outlayr Pro y qué plan eliges al empezar un pago. Desde ahí hasta que cierres sesión, los eventos de ese navegador en la app web se vinculan con el ID de tu cuenta, empezando con un ID aleatorio nuevo para que las visitas anteriores no queden vinculadas. Nunca montos, comercios ni notas.",
                    label: "Analíticas en la app web",
                },
                {
                    detail: "Con Pro puedes tener perfiles separados, como Trabajo o Familia. El nombre, el ícono y el color de cada perfil se sincronizan con su propio registro. La app web puede abrir todos los perfiles. Un asistente de IA conectado y las importaciones de Notion usan solo tu perfil Personal.",
                    label: "Perfiles",
                },
                {
                    detail: "ElevenLabs también recibe los nombres de tus cuentas y categorías mientras dictas una entrada, para escribirlos como están en tu registro.",
                    label: "Ortografía en la entrada por voz",
                },
                {
                    detail: "Con Pro, el propietario de un perfil puede invitar hasta 5 personas a compartirlo. Todos en él ven y pueden cambiar su registro y sus fotos, y ven el nombre de pila de quienes están en él, también en las entradas que registraron.",
                    label: "Perfiles compartidos",
                },
                {
                    detail: "Ya no te enviamos un correo antes de que una prueba gratis de Pro que empezaste en la web pase a ser de pago.",
                    label: "Un recordatorio antes de que termine la prueba",
                },
                {
                    detail: "Un cambio que requiere aviso entra en vigor el día en que te enviamos el correo sobre ese cambio.",
                    label: "Cómo te avisamos de los cambios",
                },
            ],
            fr: [
                {
                    detail: "Avec Pro, des outils d'automatisation peuvent ajouter des opérations avec un jeton que vous créez, et elles attendent sur nos serveurs que votre appareil les récupère. Les adresses web que vous ajoutez reçoivent, pour chaque nouvelle opération, le montant, la devise, la date, la note et les noms de la catégorie et du compte. Les deux sont conservés jusqu'à ce que vous les retiriez.",
                    label: "Webhooks",
                },
                {
                    detail: "Avec Partager les données d'analyse activé : quand l'app programme le rappel de votre deuxième opération, et quand vous ouvrez l'app depuis un rappel. Jamais de montants, de noms ni de notes.",
                    label: "Rappels dans les statistiques",
                },
                {
                    detail: "Avec Partager les données d'analyse activé : quelle étape de la visite de l'app vous atteignez, et si vous la terminez, la passez ou la relancez. Jamais de montants, de noms ni de notes.",
                    label: "La visite de l'app dans les statistiques",
                },
                {
                    detail: "Avec Partager les données d'analyse activé : quand vous commencez à configurer la saisie automatique, si la saisie automatique peut lire vos notifications ou SMS quand vous revenez des réglages de votre téléphone ou si vous passez l'étape, et quand son raccourci s'exécute pour la première fois dans chaque profil. Jamais de montants, de commerçants ni le texte des notifications.",
                    label: "Configuration de la saisie automatique dans les statistiques",
                },
                {
                    detail: "Avec Partager les données d'analyse activé : pendant la configuration, lequel des quatre objectifs vous choisissez, si vous gardez le budget mensuel proposé ou le passez, et quand vous terminez. Jamais de montants, de noms ni de notes.",
                    label: "La configuration dans les statistiques",
                },
                {
                    detail: "Une fois connecté sur le web, et tant que le cookie PostHog est activé : quand vous vous connectez et comment, quand vous ajoutez une opération (dépense ou revenu, saisie ou dictée), quand Outlayr Pro s'ouvre et quel forfait vous choisissez en lançant un paiement. Dès lors et jusqu'à votre déconnexion, les événements de ce navigateur dans l'app web sont liés à l'identifiant de votre compte, en partant d'un nouvel identifiant aléatoire pour que les visites précédentes ne soient pas liées. Jamais de montants, de commerçants ni de notes.",
                    label: "Les statistiques de l'app web",
                },
                {
                    detail: "Avec Pro, vous pouvez tenir des profils séparés, comme Travail ou Famille. Le nom, l'icône et la couleur de chaque profil se synchronisent avec son propre registre. L'app web peut ouvrir chaque profil. Un assistant IA connecté et les imports Notion n'utilisent que votre profil Personnel.",
                    label: "Profils",
                },
                {
                    detail: "ElevenLabs reçoit aussi les noms de vos comptes et catégories pendant que vous dictez une opération, pour les écrire comme dans votre journal.",
                    label: "Orthographe de la saisie vocale",
                },
                {
                    detail: "Avec Pro, le propriétaire d'un profil peut inviter jusqu'à 5 personnes à le partager. Tous ses membres voient et peuvent modifier son registre et ses photos, et voient le prénom des membres, y compris sur les opérations qu'ils ont saisies.",
                    label: "Profils partagés",
                },
                {
                    detail: "Nous ne vous envoyons plus d'e-mail avant qu'un essai gratuit de Pro commencé sur le web devienne payant.",
                    label: "Un rappel avant la fin de l'essai",
                },
                {
                    detail: "Une modification soumise à préavis entre en vigueur le jour où nous vous envoyons l'e-mail qui l'annonce.",
                    label: "Comment nous vous informons des modifications",
                },
            ],
            pt: [
                {
                    detail: "Com o Pro, ferramentas de automação podem adicionar lançamentos com um token que você cria, e eles esperam nos nossos servidores até o seu dispositivo buscá-los. Os endereços web que você adiciona recebem, de cada lançamento novo, o valor, a moeda, a data, a nota e os nomes da categoria e da conta. Os dois ficam guardados até você removê-los.",
                    label: "Webhooks",
                },
                {
                    detail: "Com Compartilhar análises ativado: quando o app agenda o lembrete do seu segundo lançamento e quando você abre o app a partir de um lembrete. Nunca valores, nomes ou notas.",
                    label: "Lembretes nas análises",
                },
                {
                    detail: "Com Compartilhar análises ativado: a qual etapa do tour do app você chega e se você o termina, pula ou refaz. Nunca valores, nomes ou notas.",
                    label: "O tour do app nas análises",
                },
                {
                    detail: "Com Compartilhar análises ativado: quando você começa a configurar o registro automático, se o registro automático consegue ler suas notificações ou SMS quando você volta dos ajustes do celular ou se você pula a etapa, e quando o atalho dele roda pela primeira vez em cada perfil. Nunca valores, estabelecimentos nem o texto das notificações.",
                    label: "Configuração do registro automático nas análises",
                },
                {
                    detail: "Com Compartilhar análises ativado: durante a configuração inicial, qual das quatro metas você escolhe, se você mantém o orçamento mensal sugerido ou pula essa etapa, e quando você termina. Nunca valores, nomes ou notas.",
                    label: "A configuração inicial nas análises",
                },
                {
                    detail: "Quando você entra pela web e enquanto o cookie do PostHog estiver ativado: quando você entra e como, quando adiciona um lançamento (despesa ou receita, digitado ou falado), quando o Outlayr Pro abre e qual plano você escolhe ao começar um pagamento. Dali até você sair, os eventos desse navegador no app web ficam vinculados ao ID da sua conta, começando com um novo ID aleatório para que as visitas anteriores não fiquem vinculadas. Nunca valores, estabelecimentos nem notas.",
                    label: "Análises no app web",
                },
                {
                    detail: "Com o Pro você pode manter perfis separados, como Trabalho ou Família. O nome, o ícone e a cor de cada perfil sincronizam com o registro próprio dele. O app web pode abrir todos os perfis. Um assistente de IA conectado e as importações do Notion usam só o seu perfil Pessoal.",
                    label: "Perfis",
                },
                {
                    detail: "A ElevenLabs também recebe os nomes das suas contas e categorias enquanto você dita um lançamento, para escrevê-los como estão nos seus lançamentos.",
                    label: "Grafia no lançamento por voz",
                },
                {
                    detail: "Com o Pro, o proprietário de um perfil pode convidar até 5 pessoas para compartilhá-lo. Todos nele veem e podem alterar o registro e as fotos, e veem o primeiro nome de quem participa, inclusive nos lançamentos que registrou.",
                    label: "Perfis compartilhados",
                },
                {
                    detail: "Não enviamos mais um e-mail antes de um teste grátis do Pro iniciado na web passar a ser pago.",
                    label: "Um lembrete antes do fim do teste",
                },
                {
                    detail: "Uma mudança que exige aviso entra em vigor no dia em que enviamos o e-mail sobre ela.",
                    label: "Como avisamos sobre mudanças",
                },
            ],
        },
        document: "privacy",
        effectiveAtMs: LATE_NOVEMBER_NOTICE_AT_MS,
        postedAtMs: Date.UTC(2026, 10, 28),
    },
    {
        changes: {
            en: [
                { label: "Profiles are part of Pro. The free plan keeps one ledger." },
                {
                    label: "Shared profiles: everyone in one can change its ledger, only the owner invites or removes people, members can leave once their changes sync, and it is deleted from our servers if the owner deletes their account.",
                },
                { label: "A material change takes effect the day we email you about it." },
            ],
            de: [
                { label: "Profile gehören zu Pro. Der kostenlose Plan behält ein Haushaltsbuch." },
                {
                    label: "Geteilte Profile: Alle darin können das Haushaltsbuch ändern, nur der Eigentümer lädt ein oder entfernt Personen, Mitglieder können austreten, sobald ihre Änderungen synchronisiert sind, und es wird von unseren Servern gelöscht, wenn der Eigentümer sein Konto löscht.",
                },
                {
                    label: "Eine wesentliche Änderung tritt an dem Tag in Kraft, an dem wir dir die E-Mail dazu senden.",
                },
            ],
            es: [
                { label: "Los perfiles son parte de Pro. El plan gratis mantiene un registro." },
                {
                    label: "Perfiles compartidos: todos en uno pueden cambiar su registro, solo el propietario invita o quita personas, los miembros pueden salirse cuando sus cambios se sincronicen, y se elimina de nuestros servidores si el propietario elimina su cuenta.",
                },
                { label: "Un cambio sustancial entra en vigor el día en que te enviamos el correo sobre ese cambio." },
            ],
            fr: [
                { label: "Les profils font partie de Pro. L'offre gratuite garde un registre." },
                {
                    label: "Profils partagés : tous les membres peuvent modifier le registre, seul le propriétaire invite ou retire des personnes, les membres peuvent partir une fois leurs modifications synchronisées, et il est supprimé de nos serveurs si le propriétaire supprime son compte.",
                },
                {
                    label: "Une modification importante entre en vigueur le jour où nous vous envoyons l'e-mail qui l'annonce.",
                },
            ],
            pt: [
                { label: "Os perfis fazem parte do Pro. O plano grátis mantém um registro." },
                {
                    label: "Perfis compartilhados: todos nele podem alterar o registro, só o proprietário convida ou remove pessoas, os membros podem sair quando as alterações sincronizarem, e ele é excluído dos nossos servidores se o proprietário excluir a conta.",
                },
                { label: "Uma mudança relevante entra em vigor no dia em que enviamos o e-mail sobre ela." },
            ],
        },
        document: "terms",
        effectiveAtMs: PROFILES_AT_MS,
        postedAtMs: Date.UTC(2026, 10, 28),
    },
    {
        changes: {
            en: [
                {
                    detail: "Our servers now run in the United States, hosted by OVHcloud, instead of Hetzner in Helsinki, Finland. They hold your account and synced data.",
                    label: "Where your data is stored",
                },
                {
                    detail: "The policy now names its safeguards: the EU-US Data Privacy Framework where a provider is certified, otherwise the European Commission's Standard Contractual Clauses.",
                    label: "Data from Europe and the UK",
                },
            ],
            de: [
                {
                    detail: "Unsere Server laufen jetzt in den Vereinigten Staaten bei OVHcloud statt bei Hetzner in Helsinki, Finnland. Dort liegen dein Konto und deine synchronisierten Daten.",
                    label: "Wo deine Daten gespeichert sind",
                },
                {
                    detail: "Die Erklärung nennt jetzt die Garantien: das EU-US Data Privacy Framework, wenn ein Anbieter zertifiziert ist, sonst die Standardvertragsklauseln der Europäischen Kommission.",
                    label: "Daten aus Europa und dem Vereinigten Königreich",
                },
            ],
            es: [
                {
                    detail: "Nuestros servidores ahora están en Estados Unidos, alojados por OVHcloud, en lugar de Hetzner en Helsinki, Finlandia. Ahí se guardan tu cuenta y tus datos sincronizados.",
                    label: "Dónde se guardan tus datos",
                },
                {
                    detail: "La política ahora nombra sus garantías: el Marco de Privacidad de Datos UE-EE. UU. si un proveedor está certificado y, si no, las Cláusulas Contractuales Tipo de la Comisión Europea.",
                    label: "Datos de Europa y el Reino Unido",
                },
            ],
            fr: [
                {
                    detail: "Nos serveurs fonctionnent désormais aux États-Unis, hébergés par OVHcloud, au lieu de Hetzner à Helsinki, en Finlande. Ils contiennent votre compte et vos données synchronisées.",
                    label: "Où vos données sont stockées",
                },
                {
                    detail: "La politique nomme désormais ses garanties : le cadre de protection des données UE-États-Unis si un prestataire est certifié, sinon les clauses contractuelles types de la Commission européenne.",
                    label: "Données d'Europe et du Royaume-Uni",
                },
            ],
            pt: [
                {
                    detail: "Nossos servidores agora ficam nos Estados Unidos, hospedados pela OVHcloud, em vez da Hetzner em Helsinque, Finlândia. Eles guardam sua conta e seus dados sincronizados.",
                    label: "Onde seus dados ficam guardados",
                },
                {
                    detail: "A política agora nomeia as salvaguardas: o EU-US Data Privacy Framework quando um provedor é certificado e, caso contrário, as Cláusulas Contratuais Padrão da Comissão Europeia.",
                    label: "Dados da Europa e do Reino Unido",
                },
            ],
        },
        document: "privacy",
        effectiveAtMs: US_HOSTING_AT_MS,
        postedAtMs: Date.UTC(2026, 10, 29),
    },
    {
        changes: {
            en: [
                {
                    detail: "With Pro + Banking, the bank sync add-on, or Pro bought before November 30, 2026, link accounts at banks in the US and Canada through Stripe. You sign in on Stripe's screen, and we never see your bank login. What you type to find your bank and your phone's region go to our server and aren't kept. We keep each account's bank, name, and last 4 digits until you unlink it, and file its transactions into your synced ledger as entries, until you delete them or your account.",
                    label: "Linking a bank",
                },
                {
                    detail: "With Share analytics on: when you try to link a bank, whether it worked, you canceled, or it failed, whether you were signing in to a bank again, and how many accounts it added. Never which bank or anything about its accounts.",
                    label: "Bank linking in analytics",
                },
                {
                    detail: "With Share analytics on: when you sign in and whether you used email, Google, or Apple, when you delete an entry, transfer, account, category, budget, savings goal, or installment purchase, or stop a recurring entry, and whether you allow notifications when the app asks. Never what you deleted.",
                    label: "Sign-ins, deletes and notifications in analytics",
                },
                {
                    detail: "Your phone works out a weekly recap and schedules it as a reminder: what you spent, your top category, and how it compares with the week before. Those figures stay on your phone. With Share analytics on, opening it counts like opening any other reminder. Turn it off in Settings › Notifications. The policy now also names the monthly recap that comes with the daily reminder.",
                    label: "Weekly recap",
                },
                {
                    detail: "On an iPhone, a notification when new bank entries wait for review, at most once a day. It says only how many, never a merchant or amount. Our server keeps your iPhone's push address for it until you turn it off in Settings › Notifications, sign out, or delete your account. If our server can't delete this data when you sign out, it keeps it until the app removes it after the next sign-in on that phone, or until you delete your account.",
                    label: "Bank entries to review",
                },
                {
                    detail: "On an iPhone, a notification when a budget that syncs reaches 80% and when it goes over, once each per budget period, also sent to people you share that profile with who have it on. It names the budget and shows what was spent and the limit unless Hide amounts is on, and Apple's push service can read it. Our server keeps your iPhone's push address, language and Hide amounts setting for it until you turn it off in Settings › Notifications, sign out, or delete your account. If our server can't delete this data when you sign out, it keeps it until the app removes it after the next sign-in on that phone, or until you delete your account.",
                    label: "Budget alerts",
                },
                {
                    detail: "An assistant you connect can also be allowed to read your savings goals and debt payoff plans. With Outlayr Pro, a separate permission lets it create or change categories, budgets, goals and merchant rules. Changes to categories, budgets and goals sync to your devices. Merchant rules stay on our servers until you remove the rule or delete your account, and the assistant’s company keeps the rules it reads under its own policies.",
                    label: "AI assistant permissions",
                },
            ],
            de: [
                {
                    detail: "Mit Pro + Banking, dem Bank-Sync-Zusatz oder Pro, das vor dem 30. November 2026 gekauft wurde, verknüpfst du Konten bei Banken in den USA und Kanada über Stripe. Du meldest dich auf dem Bildschirm von Stripe an, und wir sehen deine Bank-Zugangsdaten nie. Was du zur Banksuche eintippst und die Region deines Handys gehen an unseren Server und werden nicht gespeichert. Bank, Name und letzte 4 Ziffern jedes Kontos speichern wir, bis du die Verknüpfung aufhebst, und legen seine Umsätze als Einträge in deinem synchronisierten Haushaltsbuch ab, bis du sie oder dein Konto löschst.",
                    label: "Bank verknüpfen",
                },
                {
                    detail: "Mit eingeschaltetem „Analysedaten teilen“: wann du versuchst, eine Bank zu verknüpfen, ob es geklappt hat, ob du abgebrochen hast oder ob es fehlgeschlagen ist, ob du versucht hast, dich erneut bei einer Bank anzumelden, und wie viele Konten dazugekommen sind. Nie welche Bank oder etwas über ihre Konten.",
                    label: "Bankverknüpfung in Analysen",
                },
                {
                    detail: "Mit eingeschaltetem „Analysedaten teilen“: wann du dich anmeldest und ob per E-Mail, Google oder Apple, wann du einen Eintrag, eine Umbuchung, ein Konto, eine Kategorie, ein Budget, ein Sparziel oder einen Ratenkauf löschst oder einen wiederkehrenden Eintrag beendest, und ob du Mitteilungen erlaubst, wenn die App danach fragt. Nie, was du gelöscht hast.",
                    label: "Anmeldungen, Löschungen und Mitteilungen in Analysen",
                },
                {
                    detail: "Dein Handy erstellt einen Wochenrückblick und plant ihn als Erinnerung: was du ausgegeben hast, deine größte Kategorie und der Vergleich zur Woche davor. Diese Zahlen bleiben auf deinem Handy. Mit eingeschaltetem „Analysedaten teilen“ zählt das Öffnen wie bei jeder anderen Erinnerung. Schalte ihn unter Einstellungen › Benachrichtigungen aus. Die Richtlinie nennt jetzt auch den Monatsrückblick, der mit der täglichen Erinnerung kommt.",
                    label: "Wochenrückblick",
                },
                {
                    detail: "Auf einem iPhone eine Mitteilung, wenn neue Bankeinträge auf deine Prüfung warten, höchstens einmal am Tag. Sie nennt nur, wie viele, nie einen Händler oder Betrag. Unser Server speichert dafür die Push-Adresse deines iPhones, bis du sie unter Einstellungen › Benachrichtigungen ausschaltest, dich abmeldest oder dein Konto löschst. Kann unser Server diese Daten beim Abmelden nicht löschen, bleiben sie gespeichert, bis die App sie nach der nächsten Anmeldung auf diesem iPhone entfernt oder du dein Konto löschst.",
                    label: "Zu prüfende Bankeinträge",
                },
                {
                    detail: "Auf einem iPhone eine Mitteilung, wenn ein synchronisiertes Budget 80 % erreicht und wenn es überschritten wird, je einmal pro Budgetzeitraum, auch an Personen, mit denen du dieses Profil teilst und die sie eingeschaltet haben. Sie nennt das Budget und zeigt, was ausgegeben wurde, und das Limit, außer „Beträge ausblenden“ ist an, und Apples Push-Dienst kann sie lesen. Unser Server speichert dafür die Push-Adresse deines iPhones, deine Sprache und die Einstellung „Beträge ausblenden“, bis du sie unter Einstellungen › Benachrichtigungen ausschaltest, dich abmeldest oder dein Konto löschst. Kann unser Server diese Daten beim Abmelden nicht löschen, bleiben sie gespeichert, bis die App sie nach der nächsten Anmeldung auf diesem iPhone entfernt oder du dein Konto löschst.",
                    label: "Budget-Warnungen",
                },
                {
                    detail: "Ein verbundener Assistent kann auch deine Sparziele und Tilgungspläne lesen dürfen. Mit Outlayr Pro erlaubt ihm eine separate Berechtigung, Kategorien, Budgets, Ziele und Händlerregeln zu erstellen oder zu ändern. Änderungen an Kategorien, Budgets und Zielen werden mit deinen Geräten synchronisiert. Händlerregeln bleiben auf unseren Servern, bis du die Regel oder dein Konto löschst, und das Unternehmen des Assistenten speichert die Regeln, die er liest, nach seinen eigenen Richtlinien.",
                    label: "Berechtigungen für KI-Assistenten",
                },
            ],
            es: [
                {
                    detail: "Con Pro + Banking, el complemento de sincronización bancaria o Pro comprado antes del 30 de noviembre de 2026, vincula cuentas de bancos de Estados Unidos y Canadá a través de Stripe. Inicias sesión en la pantalla de Stripe, y nunca vemos tus datos de acceso al banco. Lo que escribes para buscar tu banco y la región de tu teléfono van a nuestro servidor y no se guardan. Guardamos el banco, el nombre y los últimos 4 dígitos de cada cuenta hasta que la desvincules, y registramos sus movimientos como entradas en tu registro sincronizado, hasta que las borres o borres tu cuenta.",
                    label: "Vincular un banco",
                },
                {
                    detail: "Con Compartir analíticas activado: cuándo intentas vincular un banco, si funcionó, si lo cancelaste o si falló, si estabas volviendo a iniciar sesión en un banco y cuántas cuentas agregó. Nunca qué banco ni nada sobre sus cuentas.",
                    label: "Vincular bancos en analíticas",
                },
                {
                    detail: "Con Compartir analíticas activado: cuándo inicias sesión y si usaste correo, Google o Apple, cuándo borras una entrada, transferencia, cuenta, categoría, presupuesto, meta de ahorro o compra en cuotas, o detienes una entrada recurrente, y si permites las notificaciones cuando la app te lo pide. Nunca lo que borraste.",
                    label: "Inicios de sesión, borrados y notificaciones en analíticas",
                },
                {
                    detail: "Tu teléfono arma un resumen semanal y lo programa como recordatorio: cuánto gastaste, tu categoría principal y cómo se compara con la semana anterior. Esas cifras se quedan en tu teléfono. Con Compartir analíticas activado, abrirlo cuenta como abrir cualquier otro recordatorio. Desactívalo en Configuración › Notificaciones. La política ahora también nombra el resumen mensual que viene con el recordatorio diario.",
                    label: "Resumen semanal",
                },
                {
                    detail: "En un iPhone, un aviso cuando hay entradas nuevas del banco por revisar, como máximo una vez al día. Solo dice cuántas, nunca un comercio ni un monto. Nuestro servidor guarda la dirección push de tu iPhone para esto hasta que lo desactives en Configuración › Notificaciones, cierres sesión o elimines tu cuenta. Si nuestro servidor no puede borrar estos datos al cerrar sesión, los guarda hasta que la app los borre tras el siguiente inicio de sesión en ese iPhone o elimines tu cuenta.",
                    label: "Entradas del banco por revisar",
                },
                {
                    detail: "En un iPhone, una notificación cuando un presupuesto que se sincroniza llega al 80% y cuando se supera, una vez cada una por período del presupuesto, que también reciben quienes comparten ese perfil contigo y la tienen activada. Nombra el presupuesto y muestra lo gastado y el límite, salvo que Ocultar montos esté activado, y el servicio push de Apple puede leerla. Nuestro servidor guarda la dirección push de tu iPhone, tu idioma y el ajuste de Ocultar montos hasta que la desactives en Configuración › Notificaciones, cierres sesión o elimines tu cuenta. Si nuestro servidor no puede borrar estos datos al cerrar sesión, los guarda hasta que la app los borre tras el siguiente inicio de sesión en ese iPhone o elimines tu cuenta.",
                    label: "Alertas de presupuesto",
                },
                {
                    detail: "También puedes permitir que un asistente conectado lea tus metas de ahorro y planes de pago de deudas. Con Outlayr Pro, un permiso aparte le deja crear o cambiar categorías, presupuestos, metas y reglas de comercios. Los cambios en categorías, presupuestos y metas se sincronizan con tus dispositivos. Las reglas de comercios se quedan en nuestros servidores hasta que eliminas la regla o tu cuenta, y la empresa del asistente guarda las reglas que lee según sus propias políticas.",
                    label: "Permisos del asistente de IA",
                },
            ],
            fr: [
                {
                    detail: "Avec Pro + Banking, le module complémentaire de synchronisation bancaire ou Pro acheté avant le 30 novembre 2026, liez des comptes de banques aux États-Unis et au Canada via Stripe. Vous vous connectez sur l'écran de Stripe, et nous ne voyons jamais vos identifiants bancaires. Ce que vous tapez pour trouver votre banque et la région de votre téléphone vont à notre serveur et ne sont pas conservés. Nous gardons la banque, le nom et les 4 derniers chiffres de chaque compte jusqu'à ce que vous retiriez le lien, et enregistrons ses transactions comme opérations dans votre registre synchronisé, jusqu'à ce que vous les supprimiez ou supprimiez votre compte.",
                    label: "Lier une banque",
                },
                {
                    detail: "Avec Partager les données d'analyse activé : quand vous essayez de lier une banque, si cela a fonctionné, si vous avez annulé ou si cela a échoué, si vous vous reconnectiez à une banque et combien de comptes ont été ajoutés. Jamais quelle banque ni rien sur ses comptes.",
                    label: "Liaison bancaire dans les analyses",
                },
                {
                    detail: "Avec Partager les données d'analyse activé : quand vous vous connectez et si vous avez utilisé l'e-mail, Google ou Apple, quand vous supprimez une opération, un virement, un compte, une catégorie, un budget, un objectif d'épargne ou un achat en plusieurs fois, ou arrêtez une opération récurrente, et si vous autorisez les notifications quand l'app le demande. Jamais ce que vous avez supprimé.",
                    label: "Connexions, suppressions et notifications dans les analyses",
                },
                {
                    detail: "Votre téléphone prépare un bilan de la semaine et le programme comme rappel : vos dépenses, votre catégorie principale et la comparaison avec la semaine d'avant. Ces chiffres restent sur votre téléphone. Avec Partager les données d'analyse activé, l'ouvrir compte comme l'ouverture de tout autre rappel. Désactivez-le dans Réglages › Notifications. La politique nomme aussi désormais le bilan mensuel qui accompagne le rappel quotidien.",
                    label: "Bilan de la semaine",
                },
                {
                    detail: "Sur un iPhone, une notification quand de nouvelles opérations bancaires attendent d'être vérifiées, au plus une fois par jour. Elle indique seulement leur nombre, jamais un commerçant ni un montant. Notre serveur garde pour cela l'adresse push de votre iPhone jusqu'à ce que vous la désactiviez dans Réglages › Notifications, vous déconnectiez ou supprimiez votre compte. Si notre serveur ne peut pas supprimer ces données lors de la déconnexion, il les conserve jusqu’à ce que l’app les supprime après la prochaine connexion sur cet iPhone ou que vous supprimiez votre compte.",
                    label: "Opérations bancaires à vérifier",
                },
                {
                    detail: "Sur un iPhone, une notification quand un budget synchronisé atteint 80 % et quand il est dépassé, une fois chacune par période du budget, envoyée aussi aux personnes avec qui vous partagez ce profil qui l’ont activée. Elle nomme le budget et indique le montant dépensé et la limite, sauf si Masquer les montants est activé, et le service push d’Apple peut la lire. Notre serveur conserve l’adresse push de votre iPhone, votre langue et le réglage Masquer les montants jusqu’à ce que vous la désactiviez dans Réglages › Notifications, vous déconnectiez ou supprimiez votre compte. Si notre serveur ne peut pas supprimer ces données lors de la déconnexion, il les conserve jusqu’à ce que l’app les supprime après la prochaine connexion sur cet iPhone ou que vous supprimiez votre compte.",
                    label: "Alertes de budget",
                },
                {
                    detail: "Vous pouvez aussi autoriser un assistant connecté à lire vos objectifs d’épargne et vos plans de remboursement. Avec Outlayr Pro, une autorisation distincte lui permet de créer ou modifier des catégories, des budgets, des objectifs et des règles de commerçants. Les changements apportés aux catégories, budgets et objectifs se synchronisent avec vos appareils. Les règles de commerçants restent sur nos serveurs jusqu’à la suppression de la règle ou de votre compte, et la société de l’assistant conserve les règles qu’il lit selon ses propres politiques.",
                    label: "Autorisations de l’assistant IA",
                },
            ],
            pt: [
                {
                    detail: "Com o Pro + Banking, o complemento de sincronização bancária ou o Pro comprado antes de 30 de novembro de 2026, vincule contas de bancos dos EUA e do Canadá pela Stripe. Você entra na tela da Stripe, e nunca vemos seus dados de acesso ao banco. O que você digita para procurar seu banco e a região do seu celular vão para o nosso servidor e não são guardados. Guardamos o banco, o nome e os últimos 4 dígitos de cada conta até você desvinculá-la, e registramos as transações como lançamentos no seu registro sincronizado, até você apagá-las ou apagar sua conta.",
                    label: "Vincular um banco",
                },
                {
                    detail: "Com Compartilhar análises ativado: quando você tenta vincular um banco, se deu certo, se você cancelou ou se falhou, se você estava entrando de novo em um banco e quantas contas foram adicionadas. Nunca qual banco nem nada sobre as contas dele.",
                    label: "Vínculo de bancos nas análises",
                },
                {
                    detail: "Com Compartilhar análises ativado: quando você entra e se usou e-mail, Google ou Apple, quando você apaga um lançamento, transferência, conta, categoria, orçamento, meta de economia ou compra parcelada, ou encerra um lançamento recorrente, e se você permite notificações quando o app pede. Nunca o que você apagou.",
                    label: "Entradas, exclusões e notificações nas análises",
                },
                {
                    detail: "Seu celular monta um resumo semanal e o programa como lembrete: quanto você gastou, sua categoria principal e a comparação com a semana anterior. Esses valores ficam no seu celular. Com Compartilhar análises ativado, abri-lo conta como abrir qualquer outro lembrete. Desative em Ajustes › Notificações. A política agora também nomeia o resumo mensal que vem com o lembrete diário.",
                    label: "Resumo semanal",
                },
                {
                    detail: "Num iPhone, um aviso quando houver lançamentos novos do banco para revisar, no máximo uma vez por dia. Diz só quantos, nunca um estabelecimento ou valor. Nosso servidor guarda o endereço push do seu iPhone para isso até você desativar em Ajustes › Notificações, sair da conta ou excluir sua conta. Se nosso servidor não conseguir apagar esses dados quando você sair, ele os guarda até o app apagá-los depois que alguém entrar de novo nesse iPhone, ou até você excluir sua conta.",
                    label: "Lançamentos do banco para revisar",
                },
                {
                    detail: "Num iPhone, uma notificação quando um orçamento sincronizado chega a 80% e quando é estourado, uma vez cada por período do orçamento, enviada também para quem compartilha esse perfil com você e a tem ativada. Ela nomeia o orçamento e mostra o gasto e o limite, a menos que Ocultar valores esteja ativado, e o serviço push da Apple consegue lê-la. Nosso servidor guarda o endereço push do seu iPhone, seu idioma e o ajuste de Ocultar valores até você desativar em Ajustes › Notificações, sair da conta ou excluir sua conta. Se nosso servidor não conseguir apagar esses dados quando você sair, ele os guarda até o app apagá-los depois que alguém entrar de novo nesse iPhone, ou até você excluir sua conta.",
                    label: "Alertas de orçamento",
                },
                {
                    detail: "Você também pode permitir que um assistente conectado leia suas metas de poupança e planos de quitação de dívidas. Com o Outlayr Pro, uma permissão separada permite que ele crie ou altere categorias, orçamentos, metas e regras de estabelecimentos. As alterações nas categorias, nos orçamentos e nas metas são sincronizadas com seus dispositivos. As regras de estabelecimentos ficam nos nossos servidores até você excluir a regra ou a conta, e a empresa do assistente guarda as regras que ele lê conforme as políticas dela.",
                    label: "Permissões do assistente de IA",
                },
            ],
        },
        document: "privacy",
        effectiveAtMs: END_OF_NOVEMBER_NOTICE_AT_MS,
        postedAtMs: Date.UTC(2026, 11, 1),
    },
    {
        changes: {
            en: [
                {
                    detail: "Pro bought before November 30, 2026 keeps them, and so does a bank sync add-on bought before December 1, 2026. They are disconnected when the plan ends, and entries already filed stay.",
                    label: "Linked banks come with Pro + Banking.",
                },
                { label: "Free trials are gone." },
                { label: "Months from invites are Pro without linked banks." },
            ],
            de: [
                {
                    detail: "Pro, das vor dem 30. November 2026 gekauft wurde, behält sie, ebenso ein vor dem 1. Dezember 2026 gekaufter Bank-Sync-Zusatz. Endet der Plan, werden sie getrennt, und bereits erfasste Einträge bleiben.",
                    label: "Verknüpfte Banken gibt es mit Pro + Banking.",
                },
                { label: "Kostenlose Testphasen gibt es nicht mehr." },
                { label: "Monate aus Einladungen sind Pro ohne verknüpfte Banken." },
            ],
            es: [
                {
                    detail: "El Pro comprado antes del 30 de noviembre de 2026 los conserva, igual que un complemento de sincronización bancaria comprado antes del 1 de diciembre de 2026. Se desconectan cuando termina el plan, y las entradas ya guardadas se quedan.",
                    label: "Los bancos vinculados vienen con Pro + Banking.",
                },
                { label: "Ya no hay pruebas gratis." },
                { label: "Los meses por invitación son Pro sin bancos vinculados." },
            ],
            fr: [
                {
                    detail: "Pro acheté avant le 30 novembre 2026 les conserve, tout comme un module complémentaire de synchronisation bancaire acheté avant le 1er décembre 2026. Elles sont déconnectées quand la formule prend fin, et les opérations déjà enregistrées restent.",
                    label: "Les banques liées sont incluses dans Pro + Banking.",
                },
                { label: "Les essais gratuits disparaissent." },
                { label: "Les mois obtenus par invitation sont Pro sans banques liées." },
            ],
            pt: [
                {
                    detail: "O Pro comprado antes de 30 de novembro de 2026 os mantém, assim como um complemento de sincronização bancária comprado antes de 1º de dezembro de 2026. Eles são desconectados quando o plano termina, e os lançamentos já registrados continuam.",
                    label: "Bancos vinculados vêm com o Pro + Banking.",
                },
                { label: "Os testes grátis acabaram." },
                { label: "Meses de convites são Pro sem bancos vinculados." },
            ],
        },
        document: "terms",
        effectiveAtMs: END_OF_NOVEMBER_NOTICE_AT_MS,
        postedAtMs: Date.UTC(2026, 11, 1),
    },
    {
        changes: {
            en: [
                {
                    detail: "If you buy or restore Pro signed out, the app creates an anonymous account on our servers: a random ID and a session, with no name or email. RevenueCat uses that ID. When you sign in, the purchase moves to your account and the anonymous one is deleted.",
                    label: "Buying Pro without an account",
                },
                {
                    detail: "Stripe also reads each linked account's balance as your bank reports it, when you link it and at most once a day after that. Our server keeps the latest balance until you unlink the account or delete your account, so the app can show what a linked credit card owes. Accounts linked before this share no balance until you sign in to the bank again.",
                    label: "Linked bank balances",
                },
                {
                    detail: "You can link many US banks through Plaid as well as Stripe. Plaid receives your bank login, unless your bank’s own page takes it, the data your bank shares, and your account ID. Our server keeps the access key Plaid issues for each bank sign-in until you unlink its last account or delete your account, and the key never reaches your devices.",
                    label: "Linking US banks through Plaid",
                },
                {
                    detail: "When the app shows you a Pro offer, it tells RevenueCat which one, so we can compare offers.",
                    label: "Pro offer views sent to RevenueCat",
                },
                {
                    detail: "An AI assistant connected to your account needs Outlayr Pro to read or change your ledger. After Pro ends, it can still list and remove your merchant rules.",
                    label: "AI assistants need Pro",
                },
                {
                    detail: "With Outlayr Pro, an assistant you connect can also read your tags, log repeating or tagged entries, and export your entries as a CSV file. A separate permission you approve lets it change or delete entries, add transfers, and create, rename or archive accounts. These changes sync to your devices.",
                    label: "AI assistants can edit your ledger",
                },
            ],
            de: [
                {
                    detail: "Wenn du Pro abgemeldet kaufst oder wiederherstellst, erstellt die App ein anonymes Konto auf unseren Servern: eine zufällige ID und eine Sitzung, ohne Namen oder E-Mail-Adresse. RevenueCat nutzt diese ID. Wenn du dich anmeldest, geht der Kauf auf dein Konto über und das anonyme Konto wird gelöscht.",
                    label: "Pro ohne Konto kaufen",
                },
                {
                    detail: "Stripe liest außerdem den Kontostand jedes verknüpften Kontos, wie deine Bank ihn meldet, wenn du es verknüpfst, und danach höchstens einmal am Tag. Unser Server speichert den neuesten Kontostand, bis du die Verknüpfung aufhebst oder dein Konto löschst, damit die App zeigen kann, was du auf einer verknüpften Kreditkarte schuldest. Konten, die vorher verknüpft wurden, teilen keinen Kontostand, bis du dich erneut bei der Bank anmeldest.",
                    label: "Kontostände verknüpfter Banken",
                },
                {
                    detail: "Du kannst viele US-Banken über Plaid und auch über Stripe verknüpfen. Plaid erhält deine Bank-Zugangsdaten, außer die Seite deiner Bank nimmt sie entgegen, die Daten, die deine Bank teilt, und deine Konto-ID. Unser Server speichert den Zugriffsschlüssel, den Plaid für jede Bankanmeldung ausstellt, bis du die Verknüpfung seines letzten Kontos aufhebst oder dein Konto löschst, und der Schlüssel erreicht deine Geräte nie.",
                    label: "US-Banken über Plaid verknüpfen",
                },
                {
                    detail: "Wenn die App dir ein Pro-Angebot zeigt, teilt sie RevenueCat mit, welches, damit wir Angebote vergleichen können.",
                    label: "Aufrufe von Pro-Angeboten an RevenueCat",
                },
                {
                    detail: "Ein mit deinem Konto verbundener KI-Assistent braucht Outlayr Pro, um dein Haushaltsbuch zu lesen oder zu ändern. Nach dem Ende von Pro kann er deine Händlerregeln weiterhin auflisten und entfernen.",
                    label: "KI-Assistenten brauchen Pro",
                },
                {
                    detail: "Mit Outlayr Pro kann ein verbundener Assistent auch deine Tags lesen, wiederkehrende oder getaggte Einträge erfassen und deine Einträge als CSV-Datei exportieren. Eine separate Berechtigung, die du erteilst, erlaubt ihm, Einträge zu ändern oder zu löschen, Umbuchungen hinzuzufügen und Konten zu erstellen, umzubenennen oder zu archivieren. Diese Änderungen werden mit deinen Geräten synchronisiert.",
                    label: "KI-Assistenten können dein Haushaltsbuch bearbeiten",
                },
            ],
            es: [
                {
                    detail: "Si compras o restauras Pro sin sesión, la app crea una cuenta anónima en nuestros servidores: un ID aleatorio y una sesión, sin nombre ni correo. RevenueCat usa ese ID. Cuando inicias sesión, la compra pasa a tu cuenta y la anónima se elimina.",
                    label: "Comprar Pro sin cuenta",
                },
                {
                    detail: "Stripe también lee el saldo de cada cuenta vinculada tal como lo reporta tu banco, cuando la vinculas y como máximo una vez al día después. Nuestro servidor guarda el saldo más reciente hasta que desvincules la cuenta o elimines tu cuenta, para que la app pueda mostrar cuánto debes en una tarjeta de crédito vinculada. Las cuentas vinculadas antes de esto no comparten su saldo hasta que vuelvas a iniciar sesión en el banco.",
                    label: "Saldos de bancos vinculados",
                },
                {
                    detail: "Puedes vincular muchos bancos de Estados Unidos a través de Plaid y también de Stripe. Plaid recibe tus datos de acceso al banco, salvo que la página de tu propio banco los reciba, los datos que tu banco comparte y tu ID de cuenta. Nuestro servidor guarda la clave de acceso que Plaid emite para cada inicio de sesión bancario hasta que desvincules su última cuenta o elimines tu cuenta, y la clave nunca llega a tus dispositivos.",
                    label: "Vincular bancos de Estados Unidos con Plaid",
                },
                {
                    detail: "Cuando la app te muestra una oferta de Pro, le indica a RevenueCat cuál, para que podamos comparar ofertas.",
                    label: "Vistas de ofertas de Pro enviadas a RevenueCat",
                },
                {
                    detail: "Un asistente de IA conectado a tu cuenta necesita Outlayr Pro para leer o cambiar tu registro. Cuando termina Pro, todavía puede listar y eliminar tus reglas de comercios.",
                    label: "Los asistentes de IA necesitan Pro",
                },
                {
                    detail: "Con Outlayr Pro, un asistente conectado también puede leer tus etiquetas, registrar entradas que se repiten o con etiquetas y exportar tus entradas como un archivo CSV. Un permiso aparte que apruebas le deja cambiar o eliminar entradas, agregar transferencias y crear, renombrar o archivar cuentas. Estos cambios se sincronizan con tus dispositivos.",
                    label: "Los asistentes de IA pueden editar tu registro",
                },
            ],
            fr: [
                {
                    detail: "Si vous achetez ou restaurez Pro sans être connecté, l'app crée un compte anonyme sur nos serveurs : un identifiant aléatoire et une session, sans nom ni adresse e-mail. RevenueCat utilise cet identifiant. Quand vous vous connectez, l'achat passe sur votre compte et le compte anonyme est supprimé.",
                    label: "Acheter Pro sans compte",
                },
                {
                    detail: "Stripe lit aussi le solde de chaque compte lié tel que votre banque l'indique, quand vous le liez, puis au plus une fois par jour. Notre serveur conserve le solde le plus récent jusqu'à ce que vous retiriez le lien ou supprimiez votre compte, pour que l'app puisse montrer ce que vous devez sur une carte de crédit liée. Les comptes liés avant ce changement ne partagent aucun solde tant que vous ne vous reconnectez pas à la banque.",
                    label: "Soldes des banques liées",
                },
                {
                    detail: "Vous pouvez lier de nombreuses banques américaines via Plaid ainsi que via Stripe. Plaid reçoit vos identifiants bancaires, sauf si la page de votre banque elle-même les prend, les données que votre banque partage et votre identifiant de compte. Notre serveur conserve la clé d’accès que Plaid délivre pour chaque connexion bancaire jusqu’à ce que vous retiriez le lien de son dernier compte ou supprimiez votre compte, et la clé ne parvient jamais à vos appareils.",
                    label: "Lier des banques américaines via Plaid",
                },
                {
                    detail: "Lorsque l’app vous présente une offre Pro, elle indique à RevenueCat laquelle, afin que nous puissions comparer les offres.",
                    label: "Affichages des offres Pro envoyés à RevenueCat",
                },
                {
                    detail: "Un assistant IA connecté à votre compte a besoin d’Outlayr Pro pour lire ou modifier vos comptes. Après la fin de Pro, il peut toujours lister et supprimer vos règles de commerçants.",
                    label: "Les assistants IA nécessitent Pro",
                },
                {
                    detail: "Avec Outlayr Pro, un assistant connecté peut aussi lire vos étiquettes, saisir des opérations récurrentes ou étiquetées et exporter vos opérations dans un fichier CSV. Une autorisation distincte que vous donnez lui permet de modifier ou supprimer des opérations, d’ajouter des virements et de créer, renommer ou archiver des comptes. Ces changements se synchronisent avec vos appareils.",
                    label: "Les assistants IA peuvent modifier vos comptes",
                },
            ],
            pt: [
                {
                    detail: "Se você comprar ou restaurar o Pro sem sessão, o app cria uma conta anônima nos nossos servidores: um ID aleatório e uma sessão, sem nome nem e-mail. A RevenueCat usa esse ID. Quando você inicia sessão, a compra passa para a sua conta e a anônima é excluída.",
                    label: "Comprar o Pro sem conta",
                },
                {
                    detail: "A Stripe também lê o saldo de cada conta vinculada como o seu banco o informa, quando você a vincula e no máximo uma vez por dia depois disso. Nosso servidor guarda o saldo mais recente até você desvincular a conta ou apagar sua conta, para que o app possa mostrar quanto você deve num cartão de crédito vinculado. Contas vinculadas antes disso não compartilham saldo até você entrar no banco de novo.",
                    label: "Saldos de bancos vinculados",
                },
                {
                    detail: "Você pode vincular muitos bancos dos EUA pela Plaid e também pela Stripe. A Plaid recebe seus dados de acesso ao banco, a menos que a página do seu próprio banco os receba, os dados que o seu banco compartilha e seu ID de conta. Nosso servidor guarda a chave de acesso que a Plaid emite para cada login bancário até você desvincular a última conta dele ou apagar sua conta, e a chave nunca chega aos seus dispositivos.",
                    label: "Vincular bancos dos EUA pela Plaid",
                },
                {
                    detail: "Quando o app mostra uma oferta do Pro, ele informa à RevenueCat qual, para que possamos comparar ofertas.",
                    label: "Visualizações de ofertas do Pro enviadas à RevenueCat",
                },
                {
                    detail: "Um assistente de IA conectado à sua conta precisa do Outlayr Pro para ler ou alterar seus lançamentos. Quando o Pro termina, ele ainda pode listar e remover suas regras de estabelecimentos.",
                    label: "Assistentes de IA precisam do Pro",
                },
                {
                    detail: "Com o Outlayr Pro, um assistente conectado também pode ler suas tags, registrar lançamentos recorrentes ou com tags e exportar seus lançamentos como um arquivo CSV. Uma permissão separada que você aprova deixa ele alterar ou excluir lançamentos, adicionar transferências e criar, renomear ou arquivar contas. Essas alterações são sincronizadas com seus dispositivos.",
                    label: "Assistentes de IA podem editar seus lançamentos",
                },
            ],
        },
        document: "privacy",
        effectiveAtMs: DECEMBER_6_NOTICE_AT_MS,
        postedAtMs: Date.UTC(2026, 11, 7),
    },
    {
        changes: {
            en: [
                {
                    detail: "You can buy Pro without an account. It works on that phone, including AI features, and moves to your account when you sign in. Sync, receipt photo backup, and Notion still need an account.",
                    label: "Pro without an account",
                },
                {
                    detail: "Linked banks still work with banks in the US and Canada.",
                    label: "Pro + Banking is sold in every country",
                },
                {
                    detail: "Lifetime Pro you already bought keeps working as before.",
                    label: "Lifetime Pro is no longer sold",
                },
                {
                    detail: "A bank sync add-on you already have keeps working as before.",
                    label: "The bank sync add-on is no longer sold",
                },
                {
                    detail: "Some US banks link through Plaid instead of Stripe. You sign in on Plaid’s screen or your bank’s own page, never in Outlayr, and the terms Plaid shows there also apply.",
                    label: "Linking US banks through Plaid",
                },
            ],
            de: [
                {
                    detail: "Du kannst Pro ohne Konto kaufen. Es funktioniert auf diesem Handy, auch mit KI-Funktionen, und geht bei der Anmeldung auf dein Konto über. Synchronisierung, Sicherung von Belegfotos und Notion brauchen weiterhin ein Konto.",
                    label: "Pro ohne Konto",
                },
                {
                    detail: "Verknüpfte Banken funktionieren weiterhin mit Banken in den USA und Kanada.",
                    label: "Pro + Banking ist in allen Ländern erhältlich",
                },
                {
                    detail: "Ein bereits gekaufter Lifetime-Kauf von Pro funktioniert weiter wie bisher.",
                    label: "Lifetime-Käufe von Pro werden nicht mehr verkauft",
                },
                {
                    detail: "Ein Bank-Sync-Zusatz, den du schon hast, funktioniert weiter wie bisher.",
                    label: "Der Bank-Sync-Zusatz wird nicht mehr verkauft",
                },
                {
                    detail: "Manche US-Banken werden über Plaid statt über Stripe verknüpft. Du meldest dich auf dem Bildschirm von Plaid oder auf der Seite deiner Bank an, nie in Outlayr, und die dort angezeigten Bedingungen von Plaid gelten ebenfalls.",
                    label: "US-Banken über Plaid verknüpfen",
                },
            ],
            es: [
                {
                    detail: "Puedes comprar Pro sin cuenta. Funciona en ese celular, incluidas las funciones de IA, y pasa a tu cuenta cuando inicias sesión. La sincronización, el respaldo de fotos de recibos y Notion siguen requiriendo una cuenta.",
                    label: "Pro sin cuenta",
                },
                {
                    detail: "Los bancos vinculados siguen funcionando con bancos de Estados Unidos y Canadá.",
                    label: "Pro + Banking se vende en todos los países",
                },
                {
                    detail: "Si ya compraste Pro de por vida, sigue funcionando igual.",
                    label: "Pro de por vida ya no se vende",
                },
                {
                    detail: "Si ya tienes el complemento de sincronización bancaria, sigue funcionando igual.",
                    label: "El complemento de sincronización bancaria ya no se vende",
                },
                {
                    detail: "Algunos bancos de Estados Unidos se vinculan a través de Plaid en lugar de Stripe. Inicias sesión en la pantalla de Plaid o en la página de tu propio banco, nunca en Outlayr, y también aplican los términos que Plaid muestra ahí.",
                    label: "Vincular bancos de Estados Unidos con Plaid",
                },
            ],
            fr: [
                {
                    detail: "Vous pouvez acheter Pro sans compte. Il fonctionne sur ce téléphone, fonctionnalités d'IA comprises, et passe sur votre compte quand vous vous connectez. La synchronisation, la sauvegarde des photos de tickets et Notion nécessitent toujours un compte.",
                    label: "Pro sans compte",
                },
                {
                    detail: "Les banques liées fonctionnent toujours avec les banques des États-Unis et du Canada.",
                    label: "Pro + Banking est vendu dans tous les pays",
                },
                {
                    detail: "Si vous avez déjà acheté Pro à vie, il continue de fonctionner comme avant.",
                    label: "Pro à vie n'est plus vendu",
                },
                {
                    detail: "Si vous avez déjà le module complémentaire de synchronisation bancaire, il continue de fonctionner comme avant.",
                    label: "Le module complémentaire de synchronisation bancaire n'est plus vendu",
                },
                {
                    detail: "Certaines banques américaines se lient via Plaid plutôt que Stripe. Vous vous connectez sur l’écran de Plaid ou sur la page de votre banque elle-même, jamais dans Outlayr, et les conditions que Plaid affiche à cet endroit s’appliquent aussi.",
                    label: "Lier des banques américaines via Plaid",
                },
            ],
            pt: [
                {
                    detail: "Você pode comprar o Pro sem conta. Ele funciona naquele celular, incluindo os recursos de IA, e passa para a sua conta quando você inicia sessão. A sincronização, o backup de fotos de recibos e o Notion continuam exigindo uma conta.",
                    label: "Pro sem conta",
                },
                {
                    detail: "Os bancos vinculados continuam funcionando com bancos dos Estados Unidos e do Canadá.",
                    label: "O Pro + Banking é vendido em todos os países",
                },
                {
                    detail: "Se você já comprou o Pro vitalício, ele continua funcionando como antes.",
                    label: "O Pro vitalício não é mais vendido",
                },
                {
                    detail: "Se você já tem o complemento de sincronização bancária, ele continua funcionando como antes.",
                    label: "O complemento de sincronização bancária não é mais vendido",
                },
                {
                    detail: "Alguns bancos dos EUA são vinculados pela Plaid em vez da Stripe. Você entra na tela da Plaid ou na página do seu próprio banco, nunca no Outlayr, e os termos que a Plaid mostra ali também se aplicam.",
                    label: "Vincular bancos dos EUA pela Plaid",
                },
            ],
        },
        document: "terms",
        effectiveAtMs: DECEMBER_6_NOTICE_AT_MS,
        postedAtMs: Date.UTC(2026, 11, 7),
    },
    {
        changes: {
            de: [
                {
                    detail: "Bei eingeschaltetem „Analysedaten teilen“ erhält PostHog, wenn ein verbundener Assistent Outlayr nutzt, deine Konto-ID, deinen Namen und deine E-Mail-Adresse, dazu, welches Werkzeug er nutzte, wie lange es dauerte und ob es fehlschlug. Nie, worum er gebeten hat oder was er gelesen hat. Wenn du das nicht möchtest, schalte „Analysedaten teilen“ in den Einstellungen der App aus.",
                    label: "Die Nutzung von KI-Assistenten wird mit deinem Konto verknüpft",
                },
            ],
            en: [
                {
                    detail: "With Share analytics on, when an assistant you connected uses Outlayr, PostHog gets your account ID, name and email along with which tool it used, how long it took and whether it failed. Never what it asked for or read. To keep it unlinked, turn off Share analytics in the app's Settings.",
                    label: "AI assistant use is linked to your account",
                },
            ],
            es: [
                {
                    detail: "Con Compartir analíticas activado, cuando un asistente que conectaste usa Outlayr, PostHog recibe tu ID de cuenta, tu nombre y tu correo electrónico, junto con qué herramienta usó, cuánto tardó y si falló. Nunca lo que pidió ni lo que leyó. Si no quieres que se vincule, desactiva Compartir analíticas en la Configuración de la app.",
                    label: "El uso de asistentes de IA queda vinculado a tu cuenta",
                },
            ],
            fr: [
                {
                    detail: "Avec Partager les données d’analyse activé, quand un assistant que vous avez connecté utilise Outlayr, PostHog reçoit votre identifiant de compte, votre nom et votre adresse e-mail, ainsi que l’outil utilisé, le temps qu’il a pris et s’il a échoué. Jamais ce qu’il a demandé ni ce qu’il a lu. Pour éviter ce lien, désactivez Partager les données d’analyse dans les Réglages de l’app.",
                    label: "L’utilisation des assistants IA est liée à votre compte",
                },
            ],
            pt: [
                {
                    detail: "Com Compartilhar análises ativado, quando um assistente que você conectou usa o Outlayr, o PostHog recebe seu ID de conta, nome e e-mail, junto com qual ferramenta ele usou, quanto tempo levou e se falhou. Nunca o que ele pediu ou leu. Se não quiser esse vínculo, desative Compartilhar análises nos Ajustes do app.",
                    label: "O uso de assistentes de IA fica vinculado à sua conta",
                },
            ],
        },
        document: "privacy",
        effectiveAtMs: DECEMBER_7_NOTICE_AT_MS,
        postedAtMs: Date.UTC(2026, 11, 8),
    },
    {
        changes: {
            de: [
                {
                    detail: "Absturzberichte sind jetzt von den Nutzungsanalysen getrennt. Sie enthalten den Fehler und die Stelle im Code, eine zufällige ID, die sich bei jedem Öffnen der App ändert, und werden nie mit dir oder deinem Konto verknüpft. Sie sind in jeder Region eingeschaltet, auch im EWR und im Vereinigten Königreich, gestützt auf unser berechtigtes Interesse, die App funktionsfähig zu halten. Schalte sie unter Einstellungen › Absturzberichte aus.",
                    label: "Anonyme Absturzberichte, auch im EWR und im Vereinigten Königreich",
                },
                {
                    detail: "Bei eingeschaltetem „Analysedaten teilen“ auf jedem Telefon, das bei deinem Konto angemeldet ist, teilt unser Server PostHog mit, ob du Pro hast und woher es kommt: der Store oder die Aktion, aus der es stammt, ob es ein Testkauf war, das Produkt und sein Zeitraum, ob es eine Testphase ist und wann es sich verlängert oder endet. Nie den Preis oder deine Zahlungsdetails. Wenn du das nicht möchtest, schalte „Analysedaten teilen“ in den Einstellungen der App aus.",
                    label: "Dein Tarif wird mit deinen Analysedaten verknüpft",
                },
                {
                    detail: "Mit Pro können Apps wie Zapier sich wie KI-Assistenten mit deinem Konto verbinden, nachdem du zugestimmt hast. Sie können Einträge lesen und erfassen und eine Webhook-Adresse hinzufügen, die deine neuen Einträge erhält. Wenn du die App trennst, endet das. Verbundene Apps und KI-Assistenten können außerdem die E-Mail-Adresse deines Kontos sehen, damit sie anzeigen können, mit welchem Konto sie verbunden sind.",
                    label: "Zapier und ähnliche Apps",
                },
                {
                    detail: "RevenueCat teilt Klibon Käufe im App Store mit, damit es bezahlen kann, wer dich geworben hat. Im Web setzt der Link eines Partners nach deiner Cookie-Erlaubnis ein 60 Tage gültiges Cookie, und beim Erstellen eines Kontos wird deine E-Mail-Adresse an Klibon gesendet, das sie als gesalzenen Hash behält.",
                    label: "Unser Partnerprogramm, bei Klibon",
                },
                {
                    detail: "Die Synchronisierung braucht kein Pro mehr. Angemeldet in jedem Plan hält Outlayr eine Kopie deines Haushaltsbuchs und deiner Fotos auf unseren Servern und sendet sie an deine anderen Geräte, bis du dein Konto löschst. Sie schaltet sich von selbst ein, außer im Gratis-Plan im EWR und im Vereinigten Königreich, wo sie wartet, bis du sie einschaltest. Fotos bekommen 500 MB im Gratis-Plan und 2 GB mit Pro. Schalte die Synchronisierung für ein Gerät unter Einstellungen › Synchronisierung aus.",
                    label: "Synchronisierung in jedem Plan",
                },
                {
                    detail: "Ein verbundener KI-Assistent braucht Outlayr Pro nicht mehr, um zu lesen, was deine Geräte synchronisiert haben. Zum Hinzufügen, Ändern oder Löschen braucht er weiterhin Pro, außer zum Entfernen einer Händlerregel.",
                    label: "KI-Assistenten lesen in jedem Plan",
                },
                {
                    detail: "Die Web-App braucht kein Pro mehr. Wenn du dein Haushaltsbuch unter app.tryoutlayr.com in einem beliebigen Plan öffnest, liest unser Server es, um jede Seite zu bauen, und ein Eintrag, den du speicherst, wartet in deinem Browser, bis unser Server ihn bestätigt. Die Grenzen des Gratis-Plans gelten auch dort.",
                    label: "Die Web-App in jedem Plan",
                },
            ],
            en: [
                {
                    detail: "Crash reports are now separate from usage analytics. They carry the error and where in the code it happened, a random ID that changes every time the app opens, and are never linked to you or your account. They're on in every region, including the EEA and UK, under our legitimate interest in keeping the app working. Turn them off in Settings › Crash reports.",
                    label: "Anonymous crash reports, including in the EEA and UK",
                },
                {
                    detail: "With Share analytics on for every phone signed in to your account, our server tells PostHog whether you have Pro and how you got it: the store or promotion it came from, whether it was a test purchase, the product and its period, whether it is a free trial, and when it renews or ends. Never the price or your payment details. If you don’t want this, turn off Share analytics in the app’s Settings.",
                    label: "Your plan is linked to your analytics",
                },
                {
                    detail: "With Pro, apps like Zapier can connect to your account the way AI assistants do, after you approve them. They can read and log entries, and add a webhook address that receives your new entries. Disconnecting the app ends it. Connected apps and AI assistants can also see your account's email address, so they can show which account they're connected to.",
                    label: "Zapier and similar apps",
                },
                {
                    detail: "RevenueCat tells Klibon about app store purchases, so it can pay whoever referred you. On the web, once you allow the cookie, an affiliate’s link sets a 60-day cookie, and creating an account sends Klibon your email, kept as a salted hash.",
                    label: "Our affiliate program, on Klibon",
                },
                {
                    detail: "Sync no longer needs Pro. Signed in on any plan, Outlayr keeps a copy of your ledger and its photos on our servers and sends it to your other devices, until you delete your account. It turns on by itself, except on the free plan in the EEA and UK, where it waits until you turn it on. Photos get 500 MB on the free plan and 2 GB with Pro. Turn sync off for a device in Settings › Sync.",
                    label: "Sync on every plan",
                },
                {
                    detail: "A connected AI assistant no longer needs Outlayr Pro to read what your devices synced. Adding, changing, or deleting anything still needs Pro, except removing a merchant rule.",
                    label: "AI assistants read on every plan",
                },
                {
                    detail: "The web app no longer needs Pro. When you open your ledger at app.tryoutlayr.com on any plan, our server reads it to build each page, and an entry you save waits in your browser until our server confirms it. The free plan’s limits apply there too.",
                    label: "The web app on every plan",
                },
            ],
            es: [
                {
                    detail: "Los reportes de fallas ahora están separados de las analíticas de uso. Llevan el error y el lugar del código donde ocurrió, un ID aleatorio que cambia cada vez que abres la app, y nunca se vinculan contigo ni con tu cuenta. Están activados en todas las regiones, incluidos el EEE y el Reino Unido, por nuestro interés legítimo en que la app funcione. Desactívalos en Configuración › Reportes de fallas.",
                    label: "Reportes de fallas anónimos, también en el EEE y el Reino Unido",
                },
                {
                    detail: "Con Compartir analíticas activado en todos los teléfonos con sesión iniciada en tu cuenta, nuestro servidor le informa a PostHog si tienes Pro y de dónde vino: la tienda o la promoción de la que salió, si fue una compra de prueba, el producto y su período, si es una prueba gratis y cuándo se renueva o termina. Nunca el precio ni tus datos de pago. Si no quieres esto, desactiva Compartir analíticas en la Configuración de la app.",
                    label: "Tu plan queda vinculado a tus analíticas",
                },
                {
                    detail: "Con Pro, apps como Zapier pueden conectarse a tu cuenta como los asistentes de IA, después de que las apruebes. Pueden leer y registrar entradas, y agregar una dirección de webhook que recibe tus entradas nuevas. Al desconectar la app, eso termina. Las apps conectadas y los asistentes de IA también pueden ver el correo electrónico de tu cuenta, para mostrar a qué cuenta están conectados.",
                    label: "Zapier y apps parecidas",
                },
                {
                    detail: "RevenueCat le informa a Klibon de las compras en la tienda de apps, para poder pagarle a quien te refirió. En la web, una vez que permites la cookie, el enlace de un afiliado instala una cookie de 60 días, y crear una cuenta le envía tu correo electrónico a Klibon, que lo guarda como un hash con sal.",
                    label: "Nuestro programa de afiliados, en Klibon",
                },
                {
                    detail: "La sincronización ya no necesita Pro. Con la sesión iniciada en cualquier plan, Outlayr guarda una copia de tu registro y sus fotos en nuestros servidores y la envía a tus otros dispositivos, hasta que elimines tu cuenta. Se activa sola, salvo en el plan gratis en el EEE y el Reino Unido, donde espera a que la actives. Las fotos tienen 500 MB en el plan gratis y 2 GB con Pro. Desactiva la sincronización de un dispositivo en Configuración › Sincronización.",
                    label: "Sincronización en todos los planes",
                },
                {
                    detail: "Un asistente de IA conectado ya no necesita Outlayr Pro para leer lo que tus dispositivos sincronizaron. Para agregar, cambiar o eliminar algo todavía necesita Pro, salvo para eliminar una regla de comercio.",
                    label: "Los asistentes de IA leen en todos los planes",
                },
                {
                    detail: "La app web ya no necesita Pro. Cuando abres tu registro en app.tryoutlayr.com en cualquier plan, nuestro servidor lo lee para armar cada página, y una entrada que guardas espera en tu navegador hasta que nuestro servidor la confirma. Los límites del plan gratis también se aplican ahí.",
                    label: "La app web en todos los planes",
                },
            ],
            fr: [
                {
                    detail: "Les rapports de plantage sont désormais séparés des statistiques d’utilisation. Ils contiennent l’erreur et l’endroit du code où elle s’est produite, un identifiant aléatoire qui change à chaque ouverture de l’app, et ne sont jamais liés à vous ni à votre compte. Ils sont activés dans toutes les régions, y compris l’EEE et le Royaume-Uni, au titre de notre intérêt légitime à faire fonctionner l’app. Désactivez-les dans Réglages › Rapports de plantage.",
                    label: "Rapports de plantage anonymes, y compris dans l’EEE et au Royaume-Uni",
                },
                {
                    detail: "Avec Partager les données d’analyse activé sur chaque téléphone connecté à votre compte, notre serveur indique à PostHog si vous avez Pro et d’où il vient : la boutique ou la promotion dont il provient, s’il s’agit d’un achat test, le produit et sa période, s’il s’agit d’un essai gratuit et quand il se renouvelle ou se termine. Jamais le prix ni vos informations de paiement. Si vous ne le souhaitez pas, désactivez Partager les données d’analyse dans les Réglages de l’app.",
                    label: "Votre formule est liée à vos données d’analyse",
                },
                {
                    detail: "Avec Pro, des apps comme Zapier peuvent se connecter à votre compte comme les assistants IA, une fois que vous les avez approuvées. Elles peuvent lire et enregistrer des entrées, et ajouter une adresse de webhook qui reçoit vos nouvelles entrées. Déconnecter l’app y met fin. Les apps connectées et les assistants IA peuvent aussi voir l’adresse e-mail de votre compte, pour indiquer à quel compte ils sont connectés.",
                    label: "Zapier et les apps similaires",
                },
                {
                    detail: "RevenueCat indique à Klibon les achats effectués sur la boutique d’applications, afin de rémunérer la personne qui vous a parrainé. Sur le web, une fois que vous autorisez le cookie, le lien d’un affilié dépose un cookie de 60 jours, et la création d’un compte envoie votre adresse e-mail à Klibon, qui la conserve sous forme de hachage salé.",
                    label: "Notre programme d’affiliation, sur Klibon",
                },
                {
                    detail: "La synchronisation n’a plus besoin de Pro. Une fois connecté, quelle que soit la formule, Outlayr conserve une copie de votre journal et de ses photos sur nos serveurs et l’envoie à vos autres appareils, jusqu’à ce que vous supprimiez votre compte. Elle s’active d’elle-même, sauf avec la formule gratuite dans l’EEE et au Royaume-Uni, où elle attend que vous l’activiez. Les photos disposent de 500 MB avec la formule gratuite et de 2 GB avec Pro. Désactivez la synchronisation d’un appareil dans Réglages › Synchronisation.",
                    label: "La synchronisation dans toutes les formules",
                },
                {
                    detail: "Un assistant IA connecté n’a plus besoin d’Outlayr Pro pour lire ce que vos appareils ont synchronisé. Ajouter, modifier ou supprimer quoi que ce soit nécessite toujours Pro, sauf supprimer une règle de commerçant.",
                    label: "Les assistants IA lisent avec toutes les formules",
                },
                {
                    detail: "L’app web n’a plus besoin de Pro. Quand vous ouvrez votre journal sur app.tryoutlayr.com, quelle que soit la formule, notre serveur le lit pour construire chaque page, et une opération que vous enregistrez attend dans votre navigateur jusqu’à ce que notre serveur la confirme. Les limites de la formule gratuite s’y appliquent aussi.",
                    label: "L’app web dans toutes les formules",
                },
            ],
            pt: [
                {
                    detail: "Os relatórios de falhas agora são separados das análises de uso. Eles levam o erro e o ponto do código em que aconteceu, um ID aleatório que muda cada vez que o app abre, e nunca são vinculados a você ou à sua conta. Ficam ativados em todas as regiões, incluindo o EEE e o Reino Unido, com base no nosso interesse legítimo em manter o app funcionando. Desative-os em Ajustes › Relatórios de falhas.",
                    label: "Relatórios de falhas anônimos, também no EEE e no Reino Unido",
                },
                {
                    detail: "Com Compartilhar análises ativado em todos os celulares com sessão iniciada na sua conta, nosso servidor informa ao PostHog se você tem o Pro e de onde ele veio: a loja ou a promoção de onde veio, se foi uma compra de teste, o produto e o período dele, se é um teste grátis e quando ele se renova ou termina. Nunca o preço ou seus dados de pagamento. Se não quiser isso, desative Compartilhar análises nos Ajustes do app.",
                    label: "Seu plano fica vinculado às suas análises",
                },
                {
                    detail: "Com o Pro, apps como o Zapier podem se conectar à sua conta como os assistentes de IA, depois que você os aprovar. Eles podem ler e registrar lançamentos e adicionar um endereço de webhook que recebe seus novos lançamentos. Desconectar o app encerra isso. Apps conectados e assistentes de IA também podem ver o e-mail da sua conta, para mostrar a qual conta estão conectados.",
                    label: "Zapier e apps parecidos",
                },
                {
                    detail: "A RevenueCat informa à Klibon as compras na loja de apps, para poder pagar quem indicou você. Na web, depois que você permite o cookie, o link de um afiliado define um cookie de 60 dias, e criar uma conta envia seu e-mail à Klibon, que o guarda como um hash com sal.",
                    label: "Nosso programa de afiliados, na Klibon",
                },
                {
                    detail: "A sincronização não precisa mais do Pro. Conectado em qualquer plano, o Outlayr mantém uma cópia dos seus lançamentos e das suas fotos nos nossos servidores e a envia para seus outros dispositivos, até você apagar sua conta. Ela se ativa sozinha, exceto no plano grátis no EEE e no Reino Unido, onde espera até você ativá-la. As fotos têm 500 MB no plano grátis e 2 GB com o Pro. Desative a sincronização de um dispositivo em Ajustes › Sincronização.",
                    label: "Sincronização em todos os planos",
                },
                {
                    detail: "Um assistente de IA conectado não precisa mais do Outlayr Pro para ler o que seus dispositivos sincronizaram. Para adicionar, alterar ou excluir qualquer coisa ainda precisa do Pro, exceto para remover uma regra de estabelecimento.",
                    label: "Assistentes de IA leem em todos os planos",
                },
                {
                    detail: "O app web não precisa mais do Pro. Quando você abre seus lançamentos em app.tryoutlayr.com em qualquer plano, nosso servidor os lê para montar cada página, e um lançamento que você salva espera no seu navegador até nosso servidor confirmá-lo. Os limites do plano grátis também valem lá.",
                    label: "O app web em todos os planos",
                },
            ],
        },
        document: "privacy",
        effectiveAtMs: DECEMBER_11_NOTICE_AT_MS,
        postedAtMs: Date.UTC(2026, 11, 11),
    },
];

// Emails dedupe on this key, and the December 11 privacy notice went out dated December 14, so it keeps that key.
const EMAILED_AS = new Map([[`privacy:${DECEMBER_11_NOTICE_AT_MS}`, `privacy:${Date.UTC(2026, 11, 14)}`]]);

export const noticeKey = ({ document, effectiveAtMs }: Pick<PolicyNotice, "document" | "effectiveAtMs">) => {
    const key = `${document}:${effectiveAtMs}`;
    return EMAILED_AS.get(key) ?? key;
};

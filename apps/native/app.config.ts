import "dotenv/config";
import * as Schema from "effect/Schema";
import type { ConfigContext, ExpoConfig } from "expo/config";

import type { AndroidShortcut } from "./plugins/with-android-shortcuts";
import type { AndroidWidgetCopy } from "./plugins/with-android-widgets";
import type { Language } from "./src/i18n/languages";

const buildProfile = process.env.EAS_BUILD_PROFILE;
const isProduction = buildProfile === "production";

// Set by `.github/workflows/eas-build.yml`. Local builds fall back to Expo's 1.
const buildNumber = process.env.BUILD_NUMBER;

const notes = Schema.NonEmptyString;

const decodeUpdateNotes = Schema.decodeUnknownSync(
    Schema.fromJsonString(
        Schema.Struct({
            en: notes,
            de: notes,
            es: notes,
            "es-ES": notes,
            fr: notes,
            pt: notes,
            "pt-PT": notes,
        } satisfies Record<Language, Schema.NonEmptyString>)
    )
);

function readUpdateNotes(json: string | undefined) {
    if (!json) {
        return null;
    }
    try {
        return decodeUpdateNotes(json);
    } catch (error) {
        throw new Error(`UPDATE_NOTES needs What's new lines for every app language. ${String(error)}`, {
            cause: error,
        });
    }
}

const updateNotes = readUpdateNotes(process.env.UPDATE_NOTES);

const PROJECT_ID = "f076a9e9-ec12-464d-85eb-772c4d0efce5";

const UPDATES_URL = "https://ota.hephaestus.sh/manifest";

const APP_GROUP = "group.com.tryoutlayr.app";

const IOS_DEPLOYMENT_TARGET = "18.0";

const ALTERNATE_ICONS = ["OutlayrInk", "OutlayrHairline", "OutlayrMono", "OutlayrEmboss"];

const ALTERNATE_IMAGE_ICONS = [
    "OutlayrOri",
    "OutlayrOriPeek",
    "OutlayrOriShades",
    "OutlayrOriAstronaut",
    "OutlayrOriCoin",
    "OutlayrOriMacaw",
    "OutlayrOriNap",
    "OutlayrOriHoliday",
    "OutlayrArepa",
    "OutlayrCoffee",
    "OutlayrPiggy",
    "OutlayrSushi",
    "OutlayrPlanet",
    "OutlayrReceipt",
    "OutlayrBalloon",
];

const WIDGETS = [
    {
        description: "Today's spending, and one tap to add an entry.",
        displayName: "Log an Expense",
        ios: {
            initialLayout: "src/widgets/log.tsx",
            supportedFamilies: ["systemSmall", "accessoryCircular", "accessoryRectangular", "accessoryInline"],
        },
        android: null,
        name: "Log",
    },
    {
        description: "What is left in your overall budget, and how far into the period you are.",
        displayName: "Budget",
        ios: {
            configuration: {
                parameters: {
                    budget: {
                        default: "auto",
                        title: "Budget",
                        type: "enum",
                        values: [
                            { name: "Automatic", value: "auto" },
                            { name: "Overall budget", value: "overall" },
                            { name: "Closest to its limit", value: "worst" },
                        ],
                    },
                },
                title: "Budget",
            },
            initialLayout: "src/widgets/budget.tsx",
            supportedFamilies: [
                "systemSmall",
                "systemMedium",
                "accessoryCircular",
                "accessoryRectangular",
                "accessoryInline",
            ],
        },
        android: null,
        name: "Budget",
    },
    {
        description: "Your most recent entries, newest first.",
        displayName: "Recent Entries",
        ios: {
            configuration: {
                parameters: {
                    measure: {
                        default: "spent",
                        title: "Figure",
                        type: "enum",
                        values: [
                            { name: "Spent", value: "spent" },
                            { name: "Income", value: "income" },
                            { name: "Net", value: "net" },
                        ],
                    },
                    period: {
                        default: "today",
                        title: "Period",
                        type: "enum",
                        values: [
                            { name: "Today", value: "today" },
                            { name: "This week", value: "week" },
                            { name: "This month", value: "month" },
                            { name: "This year", value: "year" },
                        ],
                    },
                },
                title: "Recent Entries",
            },
            initialLayout: "src/widgets/ledger.tsx",
            supportedFamilies: ["systemMedium", "systemLarge", "accessoryRectangular", "accessoryInline"],
        },
        android: null,
        name: "Ledger",
    },
    {
        description: "Spend, income and net for the period, with where the money went.",
        displayName: "Insights",
        ios: {
            configuration: {
                parameters: {
                    period: {
                        default: "app",
                        title: "Period",
                        type: "enum",
                        values: [
                            { name: "Match the app", value: "app" },
                            { name: "This week", value: "week" },
                            { name: "This month", value: "month" },
                            { name: "This year", value: "year" },
                        ],
                    },
                },
                title: "Insights",
            },
            initialLayout: "src/widgets/insights.tsx",
            supportedFamilies: ["systemSmall", "systemMedium"],
        },
        android: null,
        name: "Insights",
    },
];

const ANDROID_WIDGETS = [
    {
        description: {
            en: "Your balance, and one tap to log by amount, voice or receipt.",
            de: "Dein Kontostand und ein Tipp zum Erfassen per Betrag, Sprache oder Beleg.",
            es: "Tu saldo, y un toque para registrar por monto, voz o recibo.",
            fr: "Votre solde, et une touche pour saisir par montant, voix ou ticket.",
            pt: "Seu saldo, e um toque para registrar por valor, voz ou recibo.",
        },
        displayName: { en: "Balance", de: "Kontostand", es: "Saldo", fr: "Solde", pt: "Saldo" },
        name: "Wallet",
        size: { minHeight: 110, minWidth: 250, targetCellHeight: 2, targetCellWidth: 4 },
    },
    {
        description: {
            en: "What you spent today, with quick ways to log.",
            de: "Was du heute ausgegeben hast, mit schnellen Wegen zum Erfassen.",
            es: "Lo que gastaste hoy, con formas rápidas de registrar.",
            fr: "Vos dépenses du jour, avec des saisies rapides.",
            pt: "O que você gastou hoje, com formas rápidas de registrar.",
        },
        displayName: {
            en: "Spent Today",
            de: "Heute ausgegeben",
            es: "Gastado hoy",
            fr: "Dépensé aujourd'hui",
            pt: "Gasto hoje",
        },
        name: "Today",
        size: { minHeight: 110, minWidth: 110, targetCellHeight: 2, targetCellWidth: 2 },
    },
    {
        description: {
            en: "Balance, today's spending and what is left in your budget.",
            de: "Kontostand, heutige Ausgaben und was von deinem Budget übrig ist.",
            es: "Saldo, el gasto de hoy y lo que queda del presupuesto.",
            fr: "Solde, dépenses du jour et reste du budget.",
            pt: "Saldo, gasto de hoje e o que resta do orçamento.",
        },
        displayName: { en: "Overview", de: "Übersicht", es: "Resumen", fr: "Aperçu", pt: "Resumo" },
        name: "Overview",
        size: { minHeight: 110, minWidth: 250, targetCellHeight: 2, targetCellWidth: 4 },
    },
    {
        configurable: true,
        description: {
            en: "Your latest entries, with the period total you pick.",
            de: "Deine letzten Einträge, mit der Summe für den gewählten Zeitraum.",
            es: "Tus últimos registros, con el total del período que elijas.",
            fr: "Vos dernières opérations, avec le total de la période choisie.",
            pt: "Seus últimos lançamentos, com o total do período que escolher.",
        },
        displayName: {
            en: "Recent Entries",
            de: "Letzte Einträge",
            es: "Últimos registros",
            fr: "Opérations récentes",
            pt: "Últimos lançamentos",
        },
        name: "Entries",
        size: { minHeight: 110, minWidth: 250, targetCellHeight: 2, targetCellWidth: 4 },
    },
    {
        configurable: true,
        description: {
            en: "Spend, income and net for the period, with where the money went.",
            de: "Ausgaben, Einnahmen und Saldo des Zeitraums, und wohin das Geld geflossen ist.",
            es: "Gasto, ingresos y neto del período, y en qué se fue el dinero.",
            fr: "Dépenses, revenus et solde de la période, et où est allé l'argent.",
            pt: "Gastos, receitas e saldo do período, e para onde foi o dinheiro.",
        },
        displayName: { en: "Insights", de: "Auswertungen", es: "Estadísticas", fr: "Statistiques", pt: "Estatísticas" },
        name: "Trends",
        size: { minHeight: 110, minWidth: 110, targetCellHeight: 2, targetCellWidth: 2 },
    },
    {
        description: {
            en: "One tap opens a new expense.",
            de: "Ein Tipp öffnet eine neue Ausgabe.",
            es: "Un toque abre un gasto nuevo.",
            fr: "Une touche ouvre une nouvelle dépense.",
            pt: "Um toque abre uma nova despesa.",
        },
        displayName: {
            en: "Quick Add",
            de: "Schnell hinzufügen",
            es: "Registro rápido",
            fr: "Ajout rapide",
            pt: "Adicionar rápido",
        },
        name: "QuickAdd",
        size: { minHeight: 40, minWidth: 40, targetCellHeight: 1, targetCellWidth: 1 },
    },
] satisfies (AndroidWidgetCopy & { configurable?: boolean; size: object })[];

type QuickAction = AndroidShortcut & { readonly iosIcon: string };

const QUICK_ACTIONS = [
    {
        glyph: "add",
        href: "outlayr://new",
        id: "log-expense",
        iosIcon: "symbol:plus.circle.fill",
        title: {
            en: "Log Expense",
            de: "Ausgabe erfassen",
            es: "Registrar gasto",
            fr: "Saisir une dépense",
            pt: "Registrar despesa",
            "pt-PT": "Registar despesa",
        },
    },
    {
        glyph: "income",
        href: "outlayr://new?income=1",
        id: "log-income",
        iosIcon: "symbol:arrow.down.circle.fill",
        title: {
            en: "Log Income",
            de: "Einnahme erfassen",
            es: "Registrar ingreso",
            fr: "Saisir un revenu",
            pt: "Registrar receita",
            "pt-PT": "Registar receita",
        },
    },
    {
        glyph: "search",
        href: "outlayr://search",
        id: "search",
        iosIcon: "symbol:magnifyingglass",
        title: {
            en: "Search Entries",
            de: "Suchen",
            es: "Buscar",
            fr: "Rechercher",
            pt: "Buscar",
            "pt-PT": "Pesquisar",
        },
    },
    {
        glyph: "budgets",
        href: "outlayr://budgets",
        id: "budgets",
        iosIcon: "symbol:chart.pie.fill",
        title: { en: "Balances", de: "Kontostände", es: "Saldos", fr: "Solde", pt: "Saldos", "pt-PT": "Saldos" },
    },
] as const satisfies readonly QuickAction[];

const GOOGLE_CLIENT_SUFFIX = /\.apps\.googleusercontent\.com$/i;

function googleIosUrlScheme(clientId: string | undefined): string {
    if (!clientId) {
        return "com.googleusercontent.apps.placeholder";
    }
    if (clientId.startsWith("com.googleusercontent.apps.")) {
        return clientId;
    }
    return `com.googleusercontent.apps.${clientId.replace(GOOGLE_CLIENT_SUFFIX, "")}`;
}

const MONEY_MANAGER_BACKUP_TYPE = "com.tryoutlayr.money-manager-backup";
// Android's pathPattern stops at the first dot it can match, so each extra dot in the path needs its own pattern; it
// is ignored without a host, hence the `host: "*"` beside it.
const MONEY_MANAGER_BACKUP_PATHS = [".*\\.mmbackup", ".*\\..*\\.mmbackup", ".*\\..*\\..*\\.mmbackup"];

const getConfig = ({ config }: ConfigContext): ExpoConfig => ({
    ...config,
    android: {
        adaptiveIcon: {
            backgroundColor: "#f2f0ea",
            foregroundImage: "./assets/images/adaptive-icon.png",
            monochromeImage: "./assets/images/adaptive-icon-monochrome.png",
        },
        // WRITE_EXTERNAL_STORAGE is not blocked: the camera needs it below Android 10,
        // so `with-android-capture` caps it instead.
        blockedPermissions: [
            "android.permission.SYSTEM_ALERT_WINDOW",
            "android.permission.READ_EXTERNAL_STORAGE",
            "android.permission.READ_MEDIA_IMAGES",
            "android.permission.READ_MEDIA_VIDEO",
            "com.google.android.c2dm.permission.RECEIVE",
        ],
        // "Open with Outlayr" for a `.mmbackup` from a file manager. Matched on the extension, not the generic MIME
        // type, so Outlayr does not offer itself for every binary file.
        intentFilters: [
            {
                action: "VIEW",
                category: ["DEFAULT", "BROWSABLE"],
                data: MONEY_MANAGER_BACKUP_PATHS.flatMap((pathPattern) =>
                    ["content", "file"].map((scheme) => ({ host: "*", mimeType: "*/*", pathPattern, scheme }))
                ),
            },
        ],
        package: "com.tryoutlayr.app",
        versionCode: buildNumber ? Number(buildNumber) : undefined,
    },
    experiments: {
        inlineModules: {
            watchedDirectories: ["app-intents"],
        },
        reactCompiler: true,
        typedRoutes: true,
    },
    extra: {
        appGroup: APP_GROUP,
        eas: {
            projectId: PROJECT_ID,
        },
        primaryAppIcon: isProduction ? "Outlayr" : "OutlayrTesting",
        whatsNew: updateNotes?.en ?? null,
        whatsNewByLanguage: updateNotes,
    },
    ios: {
        appleTeamId: "8ZB3YXDU7V",
        // Plaid's OAuth banks return on this universal link, which only the SDK reads.
        associatedDomains: ["applinks:tryoutlayr.com"],
        buildNumber,
        bundleIdentifier: "com.tryoutlayr.app",
        deploymentTarget: IOS_DEPLOYMENT_TARGET,
        entitlements: {
            "com.apple.security.application-groups": [APP_GROUP],
        },
        icon: isProduction ? "./assets/Outlayr.icon" : "./assets/OutlayrTesting.icon",
        infoPlist: {
            // Puts Outlayr in the share sheet for a Money Manager backup; the import reads and vets the file itself.
            CFBundleDocumentTypes: [
                {
                    CFBundleTypeName: "Money Manager backup",
                    LSHandlerRank: "Alternate",
                    LSItemContentTypes: [MONEY_MANAGER_BACKUP_TYPE],
                },
            ],
            ITSAppUsesNonExemptEncryption: false,
            LSSupportsOpeningDocumentsInPlace: false,
            UTImportedTypeDeclarations: [
                {
                    UTTypeConformsTo: ["public.data"],
                    UTTypeDescription: "Money Manager backup",
                    UTTypeIdentifier: MONEY_MANAGER_BACKUP_TYPE,
                    UTTypeTagSpecification: { "public.filename-extension": ["mmbackup"] },
                },
            ],
        },
        supportsTablet: true,
        usesAppleSignIn: true,
    },
    locales: {
        de: "./locales/de.json",
        es: "./locales/es.json",
        "es-ES": "./locales/es-ES.json",
        fr: "./locales/fr.json",
        pt: "./locales/pt.json",
        "pt-PT": "./locales/pt-PT.json",
    },
    name: "Outlayr",
    owner: "danestves-llc",
    platforms: ["ios", "android"],
    plugins: [
        "expo-router",
        ["expo-localization", { supportedLocales: ["en", "de", "es", "es-ES", "fr", "pt", "pt-PT"] }],
        "expo-image",
        "expo-sqlite",
        [
            "expo-build-properties",
            {
                android: {
                    // Plaid Link's sdk-core declares minSdk 25.
                    minSdkVersion: 25,
                    enableMinifyInReleaseBuilds: true,
                    enableShrinkResourcesInReleaseBuilds: true,
                    // Stripe compiles against push provisioning without packaging it (see with-android-no-tapandpay).
                    extraProguardRules: "-dontwarn com.stripe.android.pushProvisioning.**",
                },
                ios: {
                    deploymentTarget: IOS_DEPLOYMENT_TARGET,
                },
            },
        ],
        [
            "expo-widgets",
            {
                enableAndroid: true,
                groupIdentifier: APP_GROUP,
                widgets: [
                    ...WIDGETS,
                    ...ANDROID_WIDGETS.map(({ description, displayName, name, size, ...widget }) => ({
                        android: {
                            ...size,
                            ...widget,
                            initialLayout: `src/widgets/glance/${name.toLowerCase()}.tsx`,
                            previewLayout: `widget_${name.toLowerCase()}_preview`,
                            resizeMode: "both",
                        },
                        description: description.en,
                        displayName: displayName.en,
                        ios: null,
                        name,
                    })),
                ],
            },
        ],
        "@bacons/apple-targets",
        [
            "expo-quick-actions",
            {
                iosActions: QUICK_ACTIONS.map((action) => ({
                    icon: action.iosIcon,
                    id: action.id,
                    params: { href: action.href },
                    title: action.title.en,
                })),
            },
        ],
        ["./plugins/with-android-shortcuts.ts", { shortcuts: QUICK_ACTIONS }],
        ["./plugins/with-android-widgets.ts", { widgets: ANDROID_WIDGETS }],
        [
            "expo-splash-screen",
            {
                // Must equal `--background`: the splash hands off without a crossfade, so a near miss flashes.
                backgroundColor: "#f2f0ea",
                dark: {
                    backgroundColor: "#17150f",
                    image: "./assets/images/splash-icon-dark.png",
                },
                image: "./assets/images/splash-icon.png",
                imageWidth: 200,
            },
        ],
        "expo-system-ui",
        "expo-apple-authentication",
        "expo-secure-store",
        "expo-web-browser",
        ["@stripe/stripe-react-native", { disableSPM: true }],
        [
            "react-native-nitro-google-signin",
            {
                iosUrlScheme: googleIosUrlScheme(process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_IOS),
            },
        ],
        [
            "expo-image-picker",
            {
                cameraPermission:
                    "Outlayr uses the camera to scan a receipt or attach a photo to a transaction. Scanned photos go to Anthropic to read them. Attached photos don't.",
                photosPermission:
                    "Outlayr uses your photos to set a transaction's logo, attach a photo to it, or scan a receipt or installment plan. Scanned photos go to Anthropic to read them. The others don't.",
            },
        ],
        [
            "expo-local-authentication",
            {
                faceIDPermission: "Outlayr uses Face ID to unlock your ledger.",
            },
        ],
        [
            "expo-audio",
            {
                // The default adds the `audio` background mode, which App Review rejects as unused (2.5.4).
                enableBackgroundPlayback: false,
                microphonePermission:
                    "Outlayr listens while you speak an entry. The recording goes to ElevenLabs to write it down for you.",
                recordAudioAndroid: true,
            },
        ],
        [
            "expo-notifications",
            {
                // Android's status bar draws only the alpha, so the asset is the mark in white.
                color: "#c2371b",
                icon: "./assets/images/notification-icon.png",
            },
        ],
        [
            "./plugins/with-alternate-icons.ts",
            {
                icons: ALTERNATE_ICONS.map((name) => `./assets/${name}.icon`),
                images: ALTERNATE_IMAGE_ICONS.map((name) => `./assets/app-icons/${name}.png`),
            },
        ],
        "./plugins/with-android-capture.ts",
        ["posthog-react-native/expo", { skipOnConflict: true }],
        "./plugins/with-android-material-theme.ts",
        [
            "react-native-nano-icons",
            {
                symbolSets: ["tab-symbols", "toolbar-symbols", "menu-symbols"].map((dir) => ({
                    inputDir: `./assets/${dir}`,
                })),
            },
        ],
        "./plugins/with-android-keep-nano-icons.ts",
        "./plugins/with-android-no-tapandpay.ts",
    ],
    // Fingerprint, not appVersion: config plugins change native code without a version bump,
    // and an update served to a binary with a different native side crashes at launch.
    runtimeVersion: { policy: "fingerprint" },
    scheme: "outlayr",
    slug: "outlayr",
    updates: buildProfile
        ? {
              codeSigningCertificate: "./certs/certificate.pem",
              codeSigningMetadata: { alg: "rsa-v1_5-sha256", keyid: "main" },
              requestHeaders: { "expo-app-id": PROJECT_ID, "expo-channel-name": buildProfile },
              url: UPDATES_URL,
          }
        : { url: UPDATES_URL },
    userInterfaceStyle: "automatic",
    version: process.env.APP_VERSION ?? "1.0.0",
});

export default getConfig;

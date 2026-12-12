import { getIntlayer } from "intlayer";
import { intlayerPolyfill } from "react-native-intlayer";

import type { Language } from "./languages";
import { platformCopy } from "./platform-copy";
import type { Catalog } from "./translate";

/**
 * Type-only: Intlayer blocklists `*.content.*` in Metro (`react-native-intlayer/metro`), so a value import resolves
 * under tsx and tsc and then fails to bundle.
 */
type Accounts = typeof import("@/content/accounts.content").default;
type AiConsent = typeof import("@/content/ai-consent.content").default;
type Alerts = typeof import("@/content/alerts.content").default;
type Auth = typeof import("@/content/auth.content").default;
type Budgets = typeof import("@/content/budgets.content").default;
type Categories = typeof import("@/content/categories.content").default;
type Common = typeof import("@/content/common.content").default;
type Debts = typeof import("@/content/debts.content").default;
type Domain = typeof import("@/content/domain.content").default;
type Goals = typeof import("@/content/goals.content").default;
type IconNames = typeof import("@/content/icon-names.content").default;
type ImportSheet = typeof import("@/content/import.content").default;
type Insights = typeof import("@/content/insights.content").default;
type Installments = typeof import("@/content/installments.content").default;
type Log = typeof import("@/content/log.content").default;
type AppImport = typeof import("@/content/app-import.content").default;
type Onboarding = typeof import("@/content/onboarding.content").default;
type PolicyNotice = typeof import("@/content/policy-notice.content").default;
type Pro = typeof import("@/content/pro.content").default;
type Profiles = typeof import("@/content/profiles.content").default;
type Receipt = typeof import("@/content/receipt.content").default;
type Referrals = typeof import("@/content/referrals.content").default;
type Search = typeof import("@/content/search.content").default;
type Settings = typeof import("@/content/settings.content").default;
type SettingsAccount = typeof import("@/content/settings-account.content").default;
type SettingsAccountPanel = typeof import("@/content/settings-account-panel.content").default;
type SettingsControls = typeof import("@/content/settings-controls.content").default;
type SettingsData = typeof import("@/content/settings-data.content").default;
type SettingsFeatureLab = typeof import("@/content/settings-feature-lab.content").default;
type SettingsIntegrations = typeof import("@/content/settings-integrations.content").default;
type SettingsNotifications = typeof import("@/content/settings-notifications.content").default;
type SettingsBanks = typeof import("@/content/settings-banks.content").default;
type SettingsWallet = typeof import("@/content/settings-wallet.content").default;
type SettingsWebhooks = typeof import("@/content/settings-webhooks.content").default;
type Sharing = typeof import("@/content/sharing.content").default;
type Subscriptions = typeof import("@/content/subscriptions.content").default;
type Tour = typeof import("@/content/tour.content").default;
type Transaction = typeof import("@/content/transaction.content").default;
type Transfers = typeof import("@/content/transfers.content").default;
type Update = typeof import("@/content/update.content").default;
type Voice = typeof import("@/content/voice.content").default;
type Watch = typeof import("@/content/watch.content").default;

/** The flat map and the parity guard enumerate this, so a new `.content.ts` file must be added here. */
export const DICTIONARY_KEYS = [
    "accounts",
    "ai-consent",
    "alerts",
    "auth",
    "budgets",
    "categories",
    "common",
    "debts",
    "domain",
    "goals",
    "iconNames",
    "import",
    "insights",
    "installments",
    "log",
    "app-import",
    "onboarding",
    "policy-notice",
    "pro",
    "profiles",
    "receipt",
    "referrals",
    "search",
    "settings",
    "settings-account",
    "settings-account-panel",
    "settings-banks",
    "settings-controls",
    "settings-data",
    "settings-feature-lab",
    "settings-integrations",
    "settings-notifications",
    "settings-wallet",
    "settings-webhooks",
    "sharing",
    "subscriptions",
    "tour",
    "transaction",
    "transfers",
    "update",
    "voice",
    "watch",
] as const;

type Content =
    | Accounts["content"]
    | AiConsent["content"]
    | Alerts["content"]
    | Auth["content"]
    | Budgets["content"]
    | Categories["content"]
    | Common["content"]
    | Debts["content"]
    | Domain["content"]
    | Goals["content"]
    | IconNames["content"]
    | ImportSheet["content"]
    | Insights["content"]
    | Installments["content"]
    | Log["content"]
    | AppImport["content"]
    | Onboarding["content"]
    | PolicyNotice["content"]
    | Pro["content"]
    | Profiles["content"]
    | Receipt["content"]
    | Referrals["content"]
    | Search["content"]
    | Settings["content"]
    | SettingsAccount["content"]
    | SettingsAccountPanel["content"]
    | SettingsControls["content"]
    | SettingsData["content"]
    | SettingsFeatureLab["content"]
    | SettingsIntegrations["content"]
    | SettingsNotifications["content"]
    | SettingsBanks["content"]
    | SettingsWallet["content"]
    | SettingsWebhooks["content"]
    | Sharing["content"]
    | Subscriptions["content"]
    | Tour["content"]
    | Transaction["content"]
    | Transfers["content"]
    | Update["content"]
    | Voice["content"]
    | Watch["content"];

export type TranslationKey = keyof UnionToIntersection<Content>;

type UnionToIntersection<U> = (U extends unknown ? (k: U) => void : never) extends (k: infer I) => void ? I : never;

type PluralStem<K extends string> = K extends `${infer Stem}_other` ? Stem : never;

/** A plural is called by its stem (`t("budgets.days", { count })`), which is not a key of its own. */
export type TranslatableKey = TranslationKey | PluralStem<TranslationKey & string>;

/**
 * `@intlayer/core` reads `document.cookie` and `localStorage`, which React Native lacks. The polyfill only stubs
 * them when called, and `@/i18n` loads this module before `./context`, so the provider's call is too late.
 */
intlayerPolyfill();

function catalogFor(locale: Language): Catalog {
    const flat: Record<string, string> = {};
    for (const key of DICTIONARY_KEYS) {
        Object.assign(flat, getIntlayer(key, locale));
    }
    return platformCopy(flat);
}

export const EN = catalogFor("en");

let german: Catalog | undefined;
let spanish: Catalog | undefined;
let spainSpanish: Catalog | undefined;
let french: Catalog | undefined;
let portuguese: Catalog | undefined;
let portugalPortuguese: Catalog | undefined;

export const CATALOGS = {
    en: EN,
    get de() {
        german ??= catalogFor("de");
        return german;
    },
    get es() {
        spanish ??= catalogFor("es");
        return spanish;
    },
    get "es-ES"() {
        spainSpanish ??= catalogFor("es-ES");
        return spainSpanish;
    },
    get fr() {
        french ??= catalogFor("fr");
        return french;
    },
    get pt() {
        portuguese ??= catalogFor("pt");
        return portuguese;
    },
    get "pt-PT"() {
        portugalPortuguese ??= catalogFor("pt-PT");
        return portugalPortuguese;
    },
} satisfies Record<Language, Catalog>;

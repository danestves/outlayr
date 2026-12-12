import type { Href } from "expo-router";

import type { RootStackGroup } from "@/domain/auth-gate";
import type { TranslationKey } from "@/i18n/catalog";
import type { StackChrome } from "@/navigation/stack-chrome";

import {
    ACCOUNT_DETENT,
    ASSISTANT_DETENT,
    BANK_SEARCH_DETENT,
    CATEGORY_DETENT,
    INSTALLMENT_PAY_DETENT,
    JOIN_DETENT,
    SUBCATEGORY_DETENT,
    SUBSCRIPTION_SUGGESTIONS_DETENT,
} from "./sheet-detents";

type Row<Kind extends keyof StackChrome, Fields = unknown> = Fields & {
    chrome: Kind;
    name: string;
    /** No swipe back and no back button: the screen writes or has written the ledger, or has nothing behind it. */
    locked?: true;
};

export type RootScreen =
    | Row<"bareModal" | "entrySheet" | "firstRunStep" | "headless" | "paywall" | "pushed">
    | Row<"fitSheet" | "modal" | "search" | "titled", { titleKey: TranslationKey }>
    | Row<"sheet", { detent: number | "guide"; titleKey: TranslationKey }>
    /** Sized from the window height when the stack renders. */
    | Row<"identityPicker" | "pickerSheet">;

/**
 * Registered in both the ledger and the onboarding groups (prefixed `onboarding/` there): a guard group can only push
 * its own routes, and the import runs from Settings and from the first-run cover alike.
 */
const IMPORT_SCREENS: readonly RootScreen[] = [
    { chrome: "titled", name: "import/index", titleKey: "appImport.nav.bringDataIn" },
    { chrome: "titled", name: "import/money-manager/index", titleKey: "appImport.nav.moneyManager" },
    { chrome: "titled", name: "import/money-manager/open", titleKey: "appImport.nav.moneyManager" },
    { chrome: "titled", name: "import/money-manager/overview", titleKey: "appImport.nav.moneyManager" },
    { chrome: "titled", name: "import/money-manager/accounts", titleKey: "accounts.title" },
    { chrome: "titled", name: "import/money-manager/categories", titleKey: "nav.categories" },
    { chrome: "titled", name: "import/money-manager/uncategorized", titleKey: "appImport.nav.uncategorized" },
    { chrome: "titled", name: "import/money-manager/balances", titleKey: "appImport.nav.balances" },
    {
        chrome: "titled",
        name: "import/money-manager/current-balances",
        titleKey: "appImport.nav.currentBalances",
    },
    { chrome: "titled", name: "import/money-manager/budgets", titleKey: "appImport.nav.budgets" },
    { chrome: "titled", name: "import/money-manager/start", titleKey: "appImport.nav.start" },
    { chrome: "titled", locked: true, name: "import/money-manager/importing", titleKey: "appImport.nav.importing" },
    { chrome: "titled", locked: true, name: "import/money-manager/done", titleKey: "appImport.nav.moneyManager" },
    { chrome: "titled", name: "import/money-manager/wrong-file", titleKey: "appImport.nav.moneyManager" },
];

/**
 * Every root screen sits in exactly one group: one outside them all survives a guard flip and strands the stack on
 * it, with no tab bar and no way back. Order is the declaration order: the router falls back to the first screen.
 */
export const ROOT_STACK: readonly { group: RootStackGroup; screens: readonly RootScreen[] }[] = [
    {
        group: "onboarding",
        screens: [
            { chrome: "headless", name: "onboarding/index" },
            // Transparent: the stock theme card differs from `--fr-ground`, so an opaque bar bands the top.
            { chrome: "firstRunStep", name: "onboarding/goal" },
            { chrome: "firstRunStep", name: "onboarding/money" },
            { chrome: "firstRunStep", name: "onboarding/first-entry" },
            { chrome: "firstRunStep", name: "onboarding/auto-log" },
            { chrome: "firstRunStep", name: "onboarding/analytics" },
            { chrome: "firstRunStep", name: "onboarding/scan" },
            { chrome: "firstRunStep", name: "onboarding/spend" },
            { chrome: "firstRunStep", name: "onboarding/plan" },
            { chrome: "firstRunStep", name: "onboarding/email" },
            { chrome: "firstRunStep", locked: true, name: "onboarding/pro" },
            { chrome: "firstRunStep", locked: true, name: "onboarding/bank" },
            {
                chrome: "sheet",
                detent: "guide",
                name: "onboarding/auto-log-guide",
                titleKey: "settings.wallet.guide.title",
            },
            { chrome: "titled", name: "onboarding/bank-link", titleKey: "settings.banks.linkTitle" },
            { chrome: "firstRunStep", locked: true, name: "onboarding/bank-linked" },
            ...IMPORT_SCREENS.map((screen) => ({ ...screen, name: `onboarding/${screen.name}` })),
        ],
    },
    // Behind onboarding: only the currency step writes `currencyChosen`, and canonicalization declines every row on
    // a ledger that lacks it (`data/canonicalize-backfill.ts`).
    {
        group: "sign-in",
        screens: [
            { chrome: "headless", name: "auth/sign-in" },
            { chrome: "firstRunStep", name: "auth/email" },
        ],
    },
    {
        group: "adopt",
        screens: [{ chrome: "headless", locked: true, name: "auth/adopt" }],
    },
    {
        group: "ledger",
        screens: [
            { chrome: "headless", name: "(tabs)" },
            { chrome: "search", name: "search", titleKey: "nav.search" },
            { chrome: "modal", name: "review", titleKey: "log.review.sheetTitle" },
            { chrome: "modal", name: "autolog-backlog", titleKey: "log.autolog.title" },
            { chrome: "paywall", name: "paywall" },
            // Outside `(tabs)` so pushing one drops the tab bar, and on the root stack so they keep a back button.
            { chrome: "titled", name: "accounts/index", titleKey: "accounts.title" },
            { chrome: "titled", name: "settings/about", titleKey: "nav.settings.about" },
            { chrome: "titled", name: "settings/account", titleKey: "nav.settings.account" },
            { chrome: "titled", name: "settings/app-icon", titleKey: "nav.settings.appIcon" },
            { chrome: "titled", name: "settings/categories/index", titleKey: "nav.categories" },
            { chrome: "titled", name: "settings/currency", titleKey: "nav.settings.currency" },
            { chrome: "titled", name: "settings/deleted", titleKey: "settings.deleted.navTitle" },
            { chrome: "titled", name: "settings/erase", titleKey: "nav.settings.erase" },
            { chrome: "titled", name: "settings/export", titleKey: "nav.settings.export" },
            { chrome: "titled", name: "settings/feature-lab", titleKey: "nav.settings.featureLab" },
            {
                chrome: "sheet",
                detent: ASSISTANT_DETENT,
                name: "settings/integrations/assistant/[id]",
                titleKey: "settings.assistants.title",
            },
            { chrome: "titled", name: "settings/integrations/bank", titleKey: "settings.wallet.bankSection" },
            { chrome: "titled", name: "settings/integrations/banks/index", titleKey: "nav.settings.banks" },
            {
                chrome: "sheet",
                detent: BANK_SEARCH_DETENT,
                name: "settings/integrations/banks/link",
                titleKey: "settings.banks.linkTitle",
            },
            {
                chrome: "sheet",
                detent: "guide",
                name: "settings/integrations/guide",
                titleKey: "settings.wallet.guide.title",
            },
            { chrome: "titled", name: "settings/integrations/index", titleKey: "nav.settings.integrations" },
            { chrome: "titled", name: "settings/integrations/messages", titleKey: "settings.wallet.messages" },
            { chrome: "titled", name: "settings/integrations/wallet", titleKey: "nav.settings.wallet" },
            {
                chrome: "titled",
                name: "settings/integrations/webhooks",
                titleKey: "nav.settings.webhooks",
            },
            { chrome: "titled", name: "settings/invite", titleKey: "referrals.title" },
            { chrome: "titled", name: "settings/licenses/index", titleKey: "settings.about.openSourceLicenses" },
            { chrome: "titled", name: "settings/notifications", titleKey: "nav.settings.notifications" },
            { chrome: "titled", name: "settings/restore", titleKey: "nav.settings.restore" },
            { chrome: "titled", name: "settings/sync", titleKey: "settings.sync.navTitle" },
            { chrome: "titled", name: "settings/time", titleKey: "nav.settings.time" },
            { chrome: "titled", name: "settings/upcoming", titleKey: "nav.settings.upcoming" },
            { chrome: "titled", name: "settings/usage", titleKey: "nav.settings.usage" },
            ...IMPORT_SCREENS,
            { chrome: "pushed", name: "accounts/reorder" },
            { chrome: "pushed", name: "accounts/archived" },
            { chrome: "pushed", name: "accounts/[accountId]/index" },
            { chrome: "headless", name: "i/[code]" },
            { chrome: "pushed", name: "installments/[planId]" },
            { chrome: "bareModal", name: "installments/scan" },
            { chrome: "pushed", name: "settings/categories/reorder" },
            { chrome: "pushed", name: "settings/licenses/[name]" },
            { chrome: "sheet", detent: ACCOUNT_DETENT, name: "accounts/create", titleKey: "accounts.nav.new" },
            {
                chrome: "sheet",
                detent: ACCOUNT_DETENT,
                name: "accounts/[accountId]/edit",
                titleKey: "accounts.nav.edit",
            },
            {
                chrome: "sheet",
                detent: ACCOUNT_DETENT,
                name: "profiles/new",
                titleKey: "profiles.new",
            },
            {
                chrome: "sheet",
                detent: ACCOUNT_DETENT,
                name: "profiles/edit",
                titleKey: "profiles.edit",
            },
            {
                chrome: "sheet",
                detent: ACCOUNT_DETENT,
                name: "profiles/members",
                titleKey: "sharing.members.title",
            },
            { chrome: "sheet", detent: JOIN_DETENT, name: "join/[code]", titleKey: "sharing.join.title" },
            {
                chrome: "sheet",
                detent: INSTALLMENT_PAY_DETENT,
                name: "installments/apply",
                titleKey: "installments.apply.title",
            },
            {
                chrome: "sheet",
                detent: INSTALLMENT_PAY_DETENT,
                name: "installments/pay",
                titleKey: "installments.pay.title",
            },
            {
                chrome: "sheet",
                detent: SUBSCRIPTION_SUGGESTIONS_DETENT,
                name: "subscriptions/suggested",
                titleKey: "subscriptions.sheet.title",
            },
            {
                chrome: "sheet",
                detent: CATEGORY_DETENT,
                name: "settings/categories/create",
                titleKey: "nav.newCategory",
            },
            {
                chrome: "sheet",
                detent: CATEGORY_DETENT,
                name: "settings/categories/[categoryId]/index",
                titleKey: "nav.editCategory",
            },
            {
                chrome: "sheet",
                detent: SUBCATEGORY_DETENT,
                name: "settings/categories/[categoryId]/subcategories/create",
                titleKey: "nav.newSubcategory",
            },
            {
                chrome: "sheet",
                detent: SUBCATEGORY_DETENT,
                name: "settings/categories/[categoryId]/subcategories/[subcategoryId]",
                titleKey: "nav.subcategory",
            },
            { chrome: "pickerSheet", name: "settings/category-symbol" },
            { chrome: "firstRunStep", name: "settings/email" },
            { chrome: "modal", name: "debts/new", titleKey: "debts.new.title" },
            { chrome: "modal", name: "debts/owe", titleKey: "debts.owe.title" },
            { chrome: "modal", name: "recap/index", titleKey: "insights.recap.title" },
            { chrome: "modal", name: "recap/share", titleKey: "insights.recap.title" },
            { chrome: "modal", name: "recap/week", titleKey: "insights.recap.title" },
            { chrome: "fitSheet", name: "installments/new", titleKey: "accounts.add.installments" },
            { chrome: "modal", name: "transactions/create", titleKey: "nav.newTransaction" },
            { chrome: "modal", name: "transactions/transfers/create", titleKey: "transfers.title" },
            { chrome: "modal", name: "year", titleKey: "pro.year.title" },
            { chrome: "modal", name: "recap-offer", titleKey: "insights.recap.title" },
            { chrome: "modal", name: "heard-from", titleKey: "onboarding.heardFrom.title" },
            { chrome: "entrySheet", name: "transactions/[id]" },
            { chrome: "entrySheet", name: "transactions/transfers/[id]" },
            { chrome: "bareModal", name: "transactions/voice" },
            { chrome: "bareModal", name: "transactions/scan" },
            { chrome: "identityPicker", name: "transactions/identity" },
            { chrome: "headless", name: "dev/sheets" },
        ],
    },
];

/** Declared by hand in `app/_layout.tsx`: a headerless sheet sized to its content, which no chrome kind says. */
export const SUGGEST_SCREEN = "settings/suggest";

// expo-router's own fallback goes by file order, not declaration order.
export const GROUP_ENTRY = {
    adopt: "/auth/adopt",
    ledger: "/",
    onboarding: "/onboarding",
    "sign-in": "/auth/sign-in",
} as const satisfies Record<RootStackGroup, Href>;

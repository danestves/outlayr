import type { Href } from "expo-router";

import type { SettingsIconName } from "@/components/settings/settings-icons";
import { paywallHref } from "@/domain/paywall-trigger";
import { matchSettings } from "@/domain/settings-search";
import type { TranslationKey } from "@/i18n/catalog";
import type { TranslateFn } from "@/i18n/context";
import { alternateIconsSupported } from "@/lib/app-icon";
import { hasSystemLanguageSettings } from "@/lib/language-settings";

interface SettingsSearchEntryFields {
    /** A `"row"` target scrolls to the main-list `RowAnchor` with this id. */
    id: string;
    title: TranslationKey;
    icon: SettingsIconName;
    /** The main-list section header the result groups under. */
    section: TranslationKey;
    /** Page names between the section and the row, shown as the result's breadcrumb. */
    trail?: readonly TranslationKey[];
    keywords?: TranslationKey;
    target: { page: Href } | "row";
    /** Rows the main list hides on this device. */
    available?: boolean;
}

export const SETTINGS_SEARCH_INDEX = [
    {
        id: "account",
        title: "settings.account.rowTitle",
        icon: "UserCircle",
        section: "nav.settings.account",
        keywords: "settings.search.keywords.account",
        target: { page: "/settings/account" },
    },
    {
        id: "plan",
        title: "settings.proPlan.title",
        icon: "CreditCard",
        section: "nav.settings.account",
        target: { page: paywallHref("settings") },
    },
    {
        id: "sync",
        title: "settings.row.sync",
        icon: "ComputerPhoneSync",
        section: "nav.settings.account",
        target: { page: "/settings/sync" },
    },
    {
        id: "currency",
        title: "settings.row.currency",
        icon: "Coins01",
        section: "settings.section.money",
        keywords: "settings.search.keywords.currency",
        target: { page: "/settings/currency" },
    },
    {
        id: "goal",
        title: "settings.row.goal",
        icon: "Star",
        section: "settings.section.money",
        target: "row",
    },
    {
        id: "numberEntry",
        title: "settings.row.numberEntry",
        icon: "Calculator01",
        section: "settings.section.money",
        keywords: "settings.search.keywords.numberEntry",
        target: "row",
    },
    {
        id: "incomeTracking",
        title: "settings.row.incomeTracking",
        icon: "Banknote",
        section: "settings.section.money",
        target: "row",
    },
    {
        id: "displayCents",
        title: "settings.row.displayCents",
        icon: "BadgeCent",
        section: "settings.section.money",
        keywords: "settings.search.keywords.displayCents",
        target: "row",
    },
    {
        id: "colorScheme",
        title: "settings.section.appearance",
        icon: "Moon02",
        section: "settings.section.appearance",
        keywords: "settings.search.keywords.colorScheme",
        target: "row",
    },
    {
        id: "accent",
        title: "settings.row.theme",
        icon: "SwatchBook",
        section: "settings.section.appearance",
        keywords: "settings.search.keywords.accent",
        target: "row",
    },
    {
        id: "appIcon",
        title: "settings.row.appIcon",
        icon: "Smartphone",
        section: "settings.section.appearance",
        keywords: "settings.search.keywords.appIcon",
        target: { page: "/settings/app-icon" },
        available: alternateIconsSupported,
    },
    {
        id: "language",
        title: "settings.row.language",
        icon: "Languages",
        section: "settings.section.appearance",
        keywords: "settings.search.keywords.language",
        target: "row",
        available: hasSystemLanguageSettings(),
    },
    {
        id: "animatedCharts",
        title: "settings.row.animatedCharts",
        icon: "ChartLine",
        section: "settings.section.appearance",
        target: "row",
    },
    {
        id: "accounts",
        title: "settings.row.accounts",
        icon: "Landmark",
        section: "settings.section.ledger",
        target: "row",
    },
    {
        id: "categories",
        title: "settings.row.categories",
        icon: "DashboardSquare01",
        section: "settings.section.ledger",
        keywords: "settings.search.keywords.categories",
        target: { page: "/settings/categories" },
    },
    {
        id: "timeFrames",
        title: "settings.row.timeFrames",
        icon: "Calendar01",
        section: "settings.section.ledger",
        keywords: "settings.search.keywords.timeFrames",
        target: { page: "/settings/time" },
    },
    {
        id: "timeFramesWeek",
        title: "settings.time.week",
        icon: "Calendar01",
        section: "settings.section.ledger",
        trail: ["settings.row.timeFrames"],
        target: { page: "/settings/time" },
    },
    {
        id: "timeFramesMonth",
        title: "settings.time.month",
        icon: "Calendar03",
        section: "settings.section.ledger",
        trail: ["settings.row.timeFrames"],
        target: { page: "/settings/time" },
    },
    {
        id: "timeFramesClock",
        title: "clock.section",
        icon: "Clock01",
        section: "settings.section.ledger",
        trail: ["settings.row.timeFrames"],
        target: { page: "/settings/time" },
    },
    {
        id: "upcoming",
        title: "settings.row.upcoming",
        icon: "Sunrise",
        section: "settings.section.ledger",
        keywords: "settings.search.keywords.upcoming",
        target: { page: "/settings/upcoming" },
    },
    {
        id: "upcomingAlert",
        title: "settings.upcoming.alertToggle",
        icon: "Bell",
        section: "settings.section.ledger",
        trail: ["settings.row.upcoming"],
        keywords: "settings.search.keywords.upcomingAlert",
        target: { page: "/settings/upcoming" },
    },
    {
        id: "upcomingDisplay",
        title: "settings.upcoming.displayOnLog",
        icon: "Sunrise",
        section: "settings.section.ledger",
        trail: ["settings.row.upcoming"],
        target: { page: "/settings/upcoming" },
    },
    {
        id: "upcomingLimit",
        title: "settings.upcoming.limitToSoon",
        icon: "CalendarClock",
        section: "settings.section.ledger",
        trail: ["settings.row.upcoming"],
        target: { page: "/settings/upcoming" },
    },
    {
        id: "integrations",
        title: "settings.row.integrations",
        icon: "Plug",
        section: "settings.section.ledger",
        keywords: "settings.search.keywords.integrations",
        target: { page: "/settings/integrations" },
    },
    {
        id: "smartFill",
        title: "settings.smartFill.title",
        icon: "WandSparkles",
        section: "settings.section.ledger",
        keywords: "settings.search.keywords.smartFill",
        target: "row",
    },
    {
        id: "authentication",
        title: "settings.row.authentication",
        icon: "ScanFace",
        section: "settings.section.privacy",
        keywords: "settings.search.keywords.authentication",
        target: "row",
    },
    {
        id: "shareAnalytics",
        title: "settings.row.shareAnalytics",
        icon: "ChartBarIncreasing",
        section: "settings.section.privacy",
        keywords: "settings.search.keywords.shareAnalytics",
        target: "row",
    },
    {
        id: "shareCrashReports",
        title: "settings.row.shareCrashReports",
        icon: "Bug01",
        section: "settings.section.privacy",
        keywords: "settings.search.keywords.shareCrashReports",
        target: "row",
    },
    {
        id: "sendToAi",
        title: "settings.row.sendToAi",
        icon: "Sparkles",
        section: "settings.section.privacy",
        keywords: "settings.search.keywords.sendToAi",
        target: "row",
    },
    {
        id: "notifications",
        title: "settings.row.notifications",
        icon: "Bell",
        section: "settings.section.general",
        keywords: "settings.search.keywords.notifications",
        target: { page: "/settings/notifications" },
    },
    {
        id: "notificationsToggle",
        title: "settings.notifications.toggle",
        icon: "Notification03",
        section: "settings.section.general",
        trail: ["settings.row.notifications"],
        target: { page: "/settings/notifications" },
    },
    {
        id: "notificationsWeekly",
        title: "settings.notifications.weeklyToggle",
        icon: "Calendar03",
        section: "settings.section.general",
        trail: ["settings.row.notifications"],
        target: { page: "/settings/notifications" },
    },
    {
        id: "notificationsSubscription",
        title: "settings.notifications.subscriptionToggle",
        icon: "CalendarClock",
        section: "settings.section.general",
        trail: ["settings.row.notifications"],
        target: { page: "/settings/notifications" },
    },
    {
        id: "notificationsInstallment",
        title: "settings.notifications.installmentToggle",
        icon: "CreditCard",
        section: "settings.section.general",
        trail: ["settings.row.notifications"],
        target: { page: "/settings/notifications" },
    },
    {
        id: "haptics",
        title: "settings.row.haptics",
        icon: "Hand",
        section: "settings.section.general",
        keywords: "settings.search.keywords.haptics",
        target: "row",
    },
    {
        id: "featureLab",
        title: "settings.row.featureLab",
        icon: "FlaskConical",
        section: "settings.section.general",
        keywords: "settings.search.keywords.featureLab",
        target: { page: "/settings/feature-lab" },
    },
    {
        id: "featureLabConfetti",
        title: "settings.featureLab.confetti",
        icon: "Sparkles",
        section: "settings.section.general",
        trail: ["settings.row.featureLab"],
        target: { page: "/settings/feature-lab" },
    },
    {
        id: "featureLabLineGraph",
        title: "settings.featureLab.lineGraph",
        icon: "ChartLineData01",
        section: "settings.section.general",
        trail: ["settings.row.featureLab"],
        target: { page: "/settings/feature-lab" },
    },
    {
        id: "featureLabBudgetRows",
        title: "settings.featureLab.budgetRows",
        icon: "LayoutTable01",
        section: "settings.section.general",
        trail: ["settings.row.featureLab"],
        target: { page: "/settings/feature-lab" },
    },
    {
        id: "featureLabSwapTime",
        title: "settings.featureLab.swapTime",
        icon: "TextFont",
        section: "settings.section.general",
        trail: ["settings.row.featureLab"],
        target: { page: "/settings/feature-lab" },
    },
    {
        id: "suggest",
        title: "settings.row.suggest",
        icon: "Lightbulb",
        section: "settings.section.general",
        target: { page: "/settings/suggest" },
    },
    {
        id: "contactSupport",
        title: "settings.row.contactSupport",
        icon: "Lifebuoy",
        section: "settings.section.general",
        keywords: "settings.search.keywords.contactSupport",
        target: "row",
    },
    {
        id: "tour",
        title: "settings.row.tour",
        icon: "Tap01",
        section: "settings.section.general",
        keywords: "settings.search.keywords.tour",
        target: "row",
    },
    {
        id: "import",
        title: "settings.controls.import",
        icon: "FileInput",
        section: "settings.section.data",
        keywords: "settings.search.keywords.import",
        target: "row",
    },
    {
        id: "export",
        title: "settings.controls.export",
        icon: "FileExport",
        section: "settings.section.data",
        keywords: "settings.search.keywords.export",
        target: { page: "/settings/export" },
    },
    {
        id: "restore",
        title: "settings.controls.restore",
        icon: "ArchiveRestore",
        section: "settings.section.data",
        keywords: "settings.search.keywords.restore",
        target: { page: "/settings/restore" },
    },
    {
        id: "deleted",
        title: "settings.row.deleted",
        icon: "History",
        section: "settings.section.data",
        keywords: "settings.search.keywords.deleted",
        target: { page: "/settings/deleted" },
    },
    {
        id: "erase",
        title: "settings.row.erase",
        icon: "Trash",
        section: "settings.section.data",
        keywords: "settings.search.keywords.erase",
        target: { page: "/settings/erase" },
    },
    {
        id: "credits",
        title: "settings.controls.credits",
        icon: "InformationCircle",
        section: "nav.settings.about",
        keywords: "settings.search.keywords.about",
        target: { page: "/settings/about" },
    },
    {
        id: "privacy",
        title: "settings.row.privacy",
        icon: "LegalDocument01",
        section: "nav.settings.about",
        target: "row",
    },
    {
        id: "terms",
        title: "settings.row.terms",
        icon: "LegalDocument01",
        section: "nav.settings.about",
        target: "row",
    },
    {
        id: "aboutRate",
        title: "settings.row.rate",
        icon: "Star",
        section: "nav.settings.about",
        trail: ["settings.controls.credits"],
        target: { page: "/settings/about" },
    },
    {
        id: "aboutShare",
        title: "settings.row.share",
        icon: "Share08",
        section: "nav.settings.about",
        trail: ["settings.controls.credits"],
        target: { page: "/settings/about" },
    },
    {
        id: "aboutWeb",
        title: "settings.row.useWeb",
        icon: "Globe",
        section: "nav.settings.about",
        trail: ["settings.controls.credits"],
        target: { page: "/settings/about" },
    },
    {
        id: "aboutFollow",
        title: "settings.row.followX",
        icon: "NewTwitter",
        section: "nav.settings.about",
        trail: ["settings.controls.credits"],
        target: { page: "/settings/about" },
    },
    {
        id: "aboutOutlayrRepo",
        title: "settings.about.outlayrRepo",
        icon: "SourceCode",
        section: "nav.settings.about",
        trail: ["settings.controls.credits"],
        target: { page: "/settings/about" },
    },
    {
        id: "aboutDimeRepo",
        title: "settings.about.dimeRepo",
        icon: "Favourite",
        section: "nav.settings.about",
        trail: ["settings.controls.credits"],
        target: { page: "/settings/about" },
    },
    {
        id: "aboutGpl",
        title: "settings.about.gplLink",
        icon: "License",
        section: "nav.settings.about",
        trail: ["settings.controls.credits"],
        target: { page: "/settings/about" },
    },
    {
        id: "aboutLicenses",
        title: "settings.about.openSourceLicenses",
        icon: "LegalDocument01",
        section: "nav.settings.about",
        trail: ["settings.controls.credits"],
        target: { page: "/settings/about" },
    },
] as const satisfies readonly SettingsSearchEntryFields[];

export type SettingsSearchEntry = (typeof SETTINGS_SEARCH_INDEX)[number] & SettingsSearchEntryFields;

/** The literal tuple widened for iteration: optional fields must read on every entry, not only where they are set. */
export const SETTINGS_SEARCH_ENTRIES: readonly SettingsSearchEntry[] = SETTINGS_SEARCH_INDEX;

export function settingsSearchEntry(id: string): SettingsSearchEntry | undefined {
    return SETTINGS_SEARCH_ENTRIES.find((entry) => entry.id === id);
}

export function matchingSettings(t: TranslateFn, query: string): SettingsSearchEntry[] {
    if (!query.trim()) {
        return [];
    }
    const searchable = SETTINGS_SEARCH_ENTRIES.filter((entry) => entry.available !== false).map((entry) => ({
        context: [
            ...(entry.trail ?? []).map((key) => t(key)),
            t(entry.section),
            entry.keywords === undefined ? "" : t(entry.keywords),
        ]
            .filter((part) => part.length > 0)
            .join(" "),
        id: entry.id,
        title: t(entry.title),
    }));
    return matchSettings(searchable, query).flatMap((id) => {
        const entry = settingsSearchEntry(id);
        return entry === undefined ? [] : [entry];
    });
}

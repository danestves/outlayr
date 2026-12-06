import * as Cause from "effect/Cause";
import type { Href } from "expo-router";
import { useRouter } from "expo-router";
import type { ComponentType } from "react";
import { useState } from "react";
import { Platform, View } from "react-native";

import { AiConsentPromptSheet } from "@/components/ai-consent";
import { UndoImportRow } from "@/components/import-flow/undo-import-row";
import { LinkRow, PickerRow, SettingsSection, ToggleRow } from "@/components/list/list-row";
import { AccentSwatches } from "@/components/settings/accent-swatches";
import { AccountPanel } from "@/components/settings/account-panel";
import { DataActions } from "@/components/settings/data-actions";
import { FreePlanSection } from "@/components/settings/free-plan-section";
import { InviteFriendsRow } from "@/components/settings/invite-row";
import { ProPlanSection } from "@/components/settings/pro-plan-section";
import { SegmentedRow } from "@/components/settings/segmented-row";
import { SettingsFooterLinks } from "@/components/settings/settings-footer-links";
import type { SettingsIconName } from "@/components/settings/settings-icons";
import { SettingsScreen } from "@/components/settings/settings-screen";
import { ThemePicker } from "@/components/settings/theme-picker";
import { Text } from "@/components/text";
import { useAppSettings, useDisplaySettings } from "@/contexts/display-settings-context";
import { useDatabase } from "@/contexts/local-data-context";
import { useBankAccounts } from "@/data/accounts";
import { useGlobalCurrency } from "@/data/app-meta";
import {
    HAPTICS_OPTIONS,
    NUMBER_ENTRY_OPTIONS,
    onOffLabel,
    remoteEnrichmentOn,
    shownHiddenLabel,
    WEEKDAY_OPTIONS,
} from "@/data/settings-core";
import { useCategoryCount, useDeletedCount } from "@/data/settings-counts";
import { useValuationCoverage } from "@/data/use-valuation-coverage";
import { appIconLabel } from "@/domain/app-icons";
import { BALANCES_ACCOUNTS } from "@/domain/balances";
import { offeredAccentValue } from "@/domain/material-accent";
import { formatAmount, minorUnitsFor } from "@/domain/money";
import type { MoneyGoal } from "@/domain/money-goal";
import { coverageNote } from "@/domain/valuation-coverage";
import type { TranslationKey } from "@/i18n/catalog";
import { useLanguage, useTranslation } from "@/i18n/context";
import { languageLabel } from "@/i18n/languages";
import { translateNow } from "@/i18n/runtime";
import { ACCENT_OPTIONS, DEFAULT_ACCENT_VALUE } from "@/lib/accent-options";
import { expectHandoff, openInAppBrowser } from "@/lib/app-handoff";
import { alternateIconsSupported, useAppIcon } from "@/lib/app-icon";
import { APP_BUILD, APP_VERSION } from "@/lib/app-version";
import { hasSystemLanguageSettings } from "@/lib/language-settings";
import { legalUrl } from "@/lib/legal-url";
import { notifyFailure } from "@/lib/notify";
import { emailSupport } from "@/lib/support-link";
import { ListDetail } from "@/navigation/list-detail";
import { selectedOrFirst, useWideSplit } from "@/navigation/wide-split";
import { About } from "@/screens/settings/about";
import { AppIcon } from "@/screens/settings/app-icon";
import { Currency } from "@/screens/settings/currency";
import { RecentlyDeleted } from "@/screens/settings/deleted";
import { EraseData } from "@/screens/settings/erase";
import { ExportData } from "@/screens/settings/export";
import { FeatureLab } from "@/screens/settings/feature-lab";
import { Integrations } from "@/screens/settings/integrations";
import { Notifications } from "@/screens/settings/notifications";
import { RestoreData } from "@/screens/settings/restore";
import { TimeFrames } from "@/screens/settings/time";
import { Upcoming } from "@/screens/settings/upcoming";
import { SILENT } from "@/state/atom-command";
import { appAtomRegistry } from "@/state/atom-registry";
import { openLanguageSettingsCommand } from "@/state/link-commands";
import { setMoneyGoalCommand } from "@/state/onboarding-commands";
import { saveAiConsentCommand, setBoolSettingCommand, setNumberSettingCommand } from "@/state/settings-commands";
import { toggleAppLockCommand } from "@/state/settings-flow-commands";
import { fireAtomCommand, useAtomAction } from "@/state/use-atom-action";
import { THEME_DISPLAY_OPTIONS } from "@/theme/theme-preference";
import { useIsDark } from "@/theme/use-is-dark";
import { useTour } from "@/tour/tour-context";
import { useTourAutoStart } from "@/tour/use-tour-auto-start";
import { useTourScrollReveal } from "@/tour/use-tour-scroll-reveal";
import { useTourTarget } from "@/tour/use-tour-target";

import { useIntegrationsOn } from "./integrations-on";

const SAMPLE_AMOUNT = 1284.5;
// Matches the 1284 the `settings.numberEntry.type1Note` copy says to type.
const CENTS_LAST_KEYS = 1284;
const BIOMETRIC_ICON: SettingsIconName = Platform.OS === "android" ? "FingerprintPattern" : "ScanFace";
const HAPTICS_ICON: SettingsIconName = Platform.OS === "android" ? "Vibrate" : "Hand";

const UNSET_GOAL = "unset";

const GOAL_OPTIONS = [
    { label: "onboarding.goal.option.track", value: "track" },
    { label: "onboarding.goal.option.spendLess", value: "spendLess" },
    { label: "onboarding.goal.option.save", value: "save" },
    { label: "onboarding.goal.option.payDebt", value: "payDebt" },
] as const satisfies readonly { label: TranslationKey; value: MoneyGoal }[];

// Every page here is a single standalone screen. Categories is missing: its income picker and actions live in
// toolbars a detail pane cannot host, and their icons are asset images DetailActions cannot draw.
/** Pages the list opens beside itself on a wide screen, in the order the list draws their rows. */
const EMBEDDED = [
    { Component: Currency, page: "/settings/currency" },
    { Component: AppIcon, page: "/settings/app-icon" },
    { Component: TimeFrames, page: "/settings/time" },
    { Component: Upcoming, page: "/settings/upcoming" },
    { Component: Integrations, page: "/settings/integrations" },
    { Component: Notifications, page: "/settings/notifications" },
    { Component: FeatureLab, page: "/settings/feature-lab" },
    { Component: ExportData, page: "/settings/export" },
    { Component: RestoreData, page: "/settings/restore" },
    { Component: RecentlyDeleted, page: "/settings/deleted" },
    { Component: EraseData, page: "/settings/erase" },
    { Component: About, page: "/settings/about" },
] as const satisfies readonly { Component: ComponentType; page: Href }[];

type SettingsPage = (typeof EMBEDDED)[number]["page"];

const EMBEDDED_PAGES: readonly SettingsPage[] = EMBEDDED.map((entry) => entry.page);

function dataCellSelected(page: string | null): "export" | "restore" | undefined {
    if (page === "/settings/export") {
        return "export";
    }
    if (page === "/settings/restore") {
        return "restore";
    }
    return undefined;
}

export function Settings() {
    const db = useDatabase();
    const setBool = useAtomAction(setBoolSettingCommand);
    const setNumber = useAtomAction(setNumberSettingCommand);
    const saveAiConsent = useAtomAction(saveAiConsentCommand);
    const setMoneyGoal = useAtomAction(
        setMoneyGoalCommand,
        {
            onFailure: (cause) => console.error("Saving the money goal failed", Cause.squash(cause)),
        },
        SILENT
    );
    const router = useRouter();
    const t = useTranslation();
    const wide = useWideSplit();
    // Which page sits in the detail pane, not which screen is pushed: a pick survives a rotation back to narrow.
    const [page, setPage] = useState<string | null>(null);
    const [lockPending, setLockPending] = useState<boolean | null>(null);
    const [consentFor, setConsentFor] = useState<"smartFill" | "sendToAi" | null>(null);
    const toggleAppLock = useAtomAction(toggleAppLockCommand, {
        onSettled: () => setLockPending(null),
        onSuccess: (messageKey) => {
            if (messageKey) {
                notifyFailure({
                    body: translateNow(messageKey),
                    title: translateNow("settings.lock.alertTitle"),
                });
            }
        },
    });
    const { language } = useLanguage();

    const currency = useGlobalCurrency(db);
    const accountCount = useBankAccounts(db).length;
    const categoryCount = useCategoryCount(db);
    const deletedCount = useDeletedCount(db);
    const coverage = useValuationCoverage(db);
    const integrationsOn = useIntegrationsOn(db);
    const { state: settings } = useAppSettings();
    const { showCents } = useDisplaySettings().state;
    const moneyGoal = settings.get("moneyGoal");
    const goalOptions: readonly { label: string; value: MoneyGoal | typeof UNSET_GOAL }[] = [
        ...(moneyGoal === null ? ([{ label: t("settings.goal.notSet"), value: UNSET_GOAL }] as const) : []),
        ...GOAL_OPTIONS.map((option) => ({ label: t(option.label), value: option.value })),
    ];
    const showNotifications = settings.get("showNotifications");
    const biometricLock = settings.get("biometricLock");
    const shareAnalytics = settings.get("shareAnalytics");
    const aiConsent = settings.get("aiConsentV2");
    const smartFill = remoteEnrichmentOn(settings.get);
    const incomeTracking = settings.get("incomeTracking");
    const showUpcoming = settings.get("showUpcoming");
    const animatedCharts = settings.get("animatedCharts");
    const numberEntryType = settings.get("numberEntryType");
    const haptics = settings.get("haptics");
    const accentColor = settings.get("accentColor");
    const firstWeekday = settings.get("firstWeekday");
    const weekdayOption = WEEKDAY_OPTIONS.find((option) => option.value === firstWeekday);
    const colorScheme = settings.get("colorScheme");
    const scheme = useIsDark() ? "dark" : "light";

    const previewAmount = formatAmount(SAMPLE_AMOUNT, currency, showCents, language);
    const centsLastAmount = formatAmount(CENTS_LAST_KEYS / 10 ** minorUnitsFor(currency), currency, true, language);

    const { onScroll, reveal, scrollRef } = useTourScrollReveal();
    const integrations = useTourTarget("settings.integrations", 0, reveal);
    const { replay } = useTour();
    useTourAutoStart("settings", true);

    const selected = wide ? selectedOrFirst(page, EMBEDDED_PAGES) : null;
    const Detail = selected === null ? undefined : EMBEDDED.find((entry) => entry.page === selected)?.Component;
    const open = (next: SettingsPage) => {
        if (wide) {
            setPage(next);
            return;
        }
        router.push(next);
    };
    const pageSelected = (next: SettingsPage) => selected === next;

    const list = (
        <SettingsScreen onScroll={onScroll} scrollRef={scrollRef}>
            <AccountPanel />
            <FreePlanSection />
            <ProPlanSection />
            <InviteFriendsRow />

            <SettingsSection
                accessory={
                    <View className="flex-row items-baseline gap-2">
                        <Text className="text-muted text-subtitle">{t("settings.controls.preview")}</Text>
                        <Text className="text-foreground text-callout font-mono-medium tabular-nums">
                            {previewAmount}
                        </Text>
                    </View>
                }
                footer={coverageNote(coverage, t) ?? undefined}
                title={t("settings.section.money")}
            >
                <LinkRow
                    icon="Coins01"
                    onPress={() => open("/settings/currency")}
                    selected={pageSelected("/settings/currency")}
                    title={t("settings.row.currency")}
                    value={currency}
                />
                <PickerRow
                    icon="Star"
                    onChange={(next: MoneyGoal | typeof UNSET_GOAL) => {
                        if (next === UNSET_GOAL) {
                            return;
                        }
                        setMoneyGoal({ db, goal: next, source: "settings" });
                    }}
                    options={goalOptions}
                    title={t("settings.row.goal")}
                    value={moneyGoal ?? UNSET_GOAL}
                />
                <SegmentedRow
                    icon="Calculator01"
                    onChange={(next) => {
                        setNumber({ db, key: "numberEntryType", value: next });
                    }}
                    options={NUMBER_ENTRY_OPTIONS.map((option) => ({
                        label: t(option.label),
                        note: t(option.note, { amount: centsLastAmount }),
                        value: option.value,
                    }))}
                    title={t("settings.row.numberEntry")}
                    value={numberEntryType}
                />
                <ToggleRow
                    icon="Banknote"
                    onValueChange={(next) => {
                        setBool({ db, key: "incomeTracking", value: next });
                    }}
                    title={t("settings.row.incomeTracking")}
                    value={incomeTracking}
                />
                <ToggleRow
                    icon="BadgeCent"
                    onValueChange={(next) => {
                        setBool({ db, key: "showCents", value: next });
                    }}
                    testID="toggle-display-cents"
                    title={t("settings.row.displayCents")}
                    value={showCents}
                />
            </SettingsSection>

            <SettingsSection title={t("settings.section.appearance")}>
                <ThemePicker
                    onChange={(next) => {
                        setNumber({ db, key: "colorScheme", value: next });
                    }}
                    options={THEME_DISPLAY_OPTIONS.map((option) => ({
                        label: t(option.label),
                        value: option.value,
                    }))}
                    value={colorScheme}
                />
                <AccentSwatches
                    icon="SwatchBook"
                    onChange={(next) => {
                        setNumber({ db, key: "accentColor", value: next });
                    }}
                    options={ACCENT_OPTIONS.map((accent) => ({
                        label: t(accent.label),
                        swatch: accent[scheme],
                        value: accent.value,
                    }))}
                    title={t("settings.row.theme")}
                    value={offeredAccentValue(accentColor, ACCENT_OPTIONS, DEFAULT_ACCENT_VALUE)}
                />
                {alternateIconsSupported ? (
                    <AppIconRow
                        onOpen={() => open("/settings/app-icon")}
                        selected={pageSelected("/settings/app-icon")}
                    />
                ) : null}
                {hasSystemLanguageSettings() ? (
                    <LinkRow
                        external
                        icon="Languages"
                        onPress={() => {
                            expectHandoff();
                            fireAtomCommand(appAtomRegistry, openLanguageSettingsCommand, undefined, {}, SILENT);
                        }}
                        title={t("settings.row.language")}
                        value={languageLabel(language)}
                    />
                ) : null}
                <ToggleRow
                    icon="ChartLine"
                    onValueChange={(next) => {
                        setBool({ db, key: "animatedCharts", value: next });
                    }}
                    title={t("settings.row.animatedCharts")}
                    value={animatedCharts}
                />
            </SettingsSection>

            <SettingsSection
                footer={t("settings.smartFill.note")}
                footerLink={{
                    label: t("settings.smartFill.learnMore"),
                    onPress: () => openInAppBrowser(legalUrl("privacy", language, "smartFill")),
                }}
                title={t("settings.section.ledger")}
            >
                <LinkRow
                    icon="Landmark"
                    onPress={() => router.navigate(BALANCES_ACCOUNTS)}
                    title={t("settings.row.accounts")}
                    value={String(accountCount)}
                />
                <LinkRow
                    icon="DashboardSquare01"
                    onPress={() => router.push("/settings/categories")}
                    title={t("settings.row.categories")}
                    value={String(categoryCount)}
                />
                <LinkRow
                    icon="Calendar01"
                    onPress={() => open("/settings/time")}
                    selected={pageSelected("/settings/time")}
                    title={t("settings.row.timeFrames")}
                    value={weekdayOption ? t(weekdayOption.label) : undefined}
                />
                <LinkRow
                    icon="Sunrise"
                    onPress={() => open("/settings/upcoming")}
                    selected={pageSelected("/settings/upcoming")}
                    title={t("settings.row.upcoming")}
                    value={t(shownHiddenLabel(showUpcoming))}
                />
                <View ref={integrations} collapsable={false}>
                    <LinkRow
                        icon="Plug"
                        onPress={() => open("/settings/integrations")}
                        selected={pageSelected("/settings/integrations")}
                        title={t("settings.row.integrations")}
                        value={
                            integrationsOn > 0
                                ? t("settings.integrations.onCount", { count: integrationsOn })
                                : t(onOffLabel(false))
                        }
                    />
                </View>
                <ToggleRow
                    icon="WandSparkles"
                    onValueChange={(next) => {
                        if (next && !aiConsent) {
                            setConsentFor("smartFill");
                            return;
                        }
                        setBool({ db, key: "aiEnrichment", value: next });
                        setBool({ db, key: "groundedLookup", value: next });
                    }}
                    title={t("settings.smartFill.title")}
                    value={smartFill || consentFor === "smartFill"}
                />
            </SettingsSection>

            <SettingsSection title={t("settings.section.privacy")}>
                <ToggleRow
                    icon={BIOMETRIC_ICON}
                    onValueChange={(next) => {
                        setLockPending(next);
                        toggleAppLock({
                            db,
                            next,
                            promptMessage: translateNow(next ? "settings.lock.promptOn" : "settings.lock.promptOff"),
                        });
                    }}
                    title={t("settings.row.authentication")}
                    value={lockPending ?? biometricLock}
                />
                <ToggleRow
                    icon="ChartBarIncreasing"
                    onValueChange={(next) => {
                        setBool({ db, key: "shareAnalytics", value: next });
                    }}
                    title={t("settings.row.shareAnalytics")}
                    value={shareAnalytics}
                />
                <ToggleRow
                    icon="Sparkles"
                    onValueChange={(next) => {
                        if (next) {
                            setConsentFor("sendToAi");
                        } else {
                            saveAiConsent({ allowed: false, db });
                        }
                    }}
                    title={t("settings.row.sendToAi")}
                    value={aiConsent || consentFor === "sendToAi"}
                />
            </SettingsSection>

            <SettingsSection title={t("settings.section.general")}>
                <LinkRow
                    icon="Bell"
                    onPress={() => open("/settings/notifications")}
                    selected={pageSelected("/settings/notifications")}
                    title={t("settings.row.notifications")}
                    value={t(onOffLabel(showNotifications))}
                />
                <SegmentedRow
                    icon={HAPTICS_ICON}
                    onChange={(next) => {
                        setNumber({ db, key: "haptics", value: next });
                    }}
                    options={HAPTICS_OPTIONS.map((option) => ({
                        label: t(option.label),
                        note: t(option.note),
                        value: option.value,
                    }))}
                    title={t("settings.row.haptics")}
                    value={haptics}
                />
                <LinkRow
                    icon="FlaskConical"
                    onPress={() => open("/settings/feature-lab")}
                    selected={pageSelected("/settings/feature-lab")}
                    title={t("settings.row.featureLab")}
                />
                <LinkRow
                    icon="Lightbulb"
                    onPress={() => router.push("/settings/suggest")}
                    title={t("settings.row.suggest")}
                />
                <LinkRow
                    icon="Lifebuoy"
                    onPress={() => emailSupport(t("settings.support.subject"))}
                    title={t("settings.row.contactSupport")}
                />
                <LinkRow
                    icon="Tap01"
                    onPress={() => {
                        replay();
                        router.navigate("/");
                    }}
                    title={t("settings.row.tour")}
                />
            </SettingsSection>

            <SettingsSection title={t("settings.section.data")}>
                <DataActions
                    onExport={() => open("/settings/export")}
                    onImport={() => router.push("/import")}
                    onRestore={() => open("/settings/restore")}
                    selected={dataCellSelected(selected)}
                />
                <UndoImportRow />
                <LinkRow
                    icon="History"
                    onPress={() => open("/settings/deleted")}
                    selected={pageSelected("/settings/deleted")}
                    title={t("settings.row.deleted")}
                    value={deletedCount > 0 ? String(deletedCount) : undefined}
                />
                <LinkRow
                    destructive
                    icon="Trash"
                    noChevron
                    onPress={() => open("/settings/erase")}
                    selected={pageSelected("/settings/erase")}
                    title={t("settings.row.erase")}
                />
            </SettingsSection>

            <SettingsFooterLinks
                creditsSelected={pageSelected("/settings/about")}
                onCredits={() => open("/settings/about")}
                onPrivacy={() => openInAppBrowser(legalUrl("privacy", language))}
                onTerms={() => openInAppBrowser(legalUrl("terms", language))}
                version={`Outlayr ${APP_VERSION} (${APP_BUILD})`}
            />
            <AiConsentPromptSheet
                onAnswer={(allowed) => {
                    if (allowed) {
                        saveAiConsent({ allowed, db });
                        if (consentFor === "smartFill") {
                            setBool({ db, key: "aiEnrichment", value: true });
                            setBool({ db, key: "groundedLookup", value: true });
                        }
                    }
                    setConsentFor(null);
                }}
                open={consentFor !== null}
            />
        </SettingsScreen>
    );

    if (Detail === undefined) {
        return list;
    }
    return (
        <ListDetail
            detail={<Detail key={selected} />}
            list={list}
            selection={{ select: setPage, selectedId: selected }}
        />
    );
}

function AppIconRow({ onOpen, selected }: { onOpen: () => void; selected: boolean }) {
    const t = useTranslation();
    const { active } = useAppIcon();
    return (
        <LinkRow
            icon="Smartphone"
            onPress={onOpen}
            selected={selected}
            title={t("settings.row.appIcon")}
            value={t(appIconLabel(active))}
        />
    );
}

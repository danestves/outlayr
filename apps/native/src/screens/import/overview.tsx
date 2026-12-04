import { buildImportPlan, skipMatchCount, writtenBalanceGaps } from "@outlayr/importer/plan";
import { Stack, useRouter } from "expo-router";
import { View } from "react-native";

import { CategoryIconTile } from "@/components/category-icon-tile";
import { SettingsSection } from "@/components/list/list-row";
import { SettingsAction } from "@/components/settings/settings-action";
import { SettingsScreen } from "@/components/settings/settings-screen";
import { Text } from "@/components/text";
import { useDatabase } from "@/contexts/local-data-context";
import { tc } from "@/domain/app-import/count-labels";
import { importCapsPassed } from "@/domain/app-import/pro-caps";
import type { ImportCap } from "@/domain/app-import/pro-caps";
import { balanceAccounts } from "@/domain/app-import/stated-balance";
import { formatTargetDate, formatTargetMonth } from "@/domain/dates";
import { IMPORT_APP_EXPORTS_BALANCES, IMPORT_APP_NAMES } from "@/domain/import-apps";
import { useOpenPaywall } from "@/hooks/use-pro-gate";
import { useProLocked } from "@/hooks/use-pro-locked";
import type { TranslationKey } from "@/i18n/catalog";
import { useTranslation } from "@/i18n/context";
import { appImportSession, useAppImportSession } from "@/lib/app-import-session";
import type { AppImportDraft } from "@/lib/app-import-session";
import { applyAppImportCommand } from "@/state/app-import-commands";
import { SILENT } from "@/state/atom-command";
import { useAtomAction } from "@/state/use-atom-action";

import { ImportRow } from "./components/import-row";
import { ImportHero, YearBars } from "./components/parts";
import { categoryTally, grouped, money } from "./labels";
import { useImportPaths } from "./paths";

const ATTENTION = "#B56858";
const ACCOUNTS = "#4487B8";
const CATEGORIES = "#8D71B2";
const BUDGETS = "#339475";
const CURRENCIES = "#A17830";
const CALENDAR = "#6C7BBD";

const CAP_LABEL = {
    accounts: "accounts.title",
    budgets: "appImport.nav.budgets",
    currencies: "appImport.overview.currencies",
    installmentApps: "pro.row.installmentApps",
} as const satisfies Record<ImportCap, TranslationKey>;

function dayDate(day: string): Date {
    return new Date(`${day}T12:00:00`);
}

export function AppImportOverview() {
    const { draft } = useAppImportSession();
    if (draft === null) {
        return <SettingsScreen>{null}</SettingsScreen>;
    }
    return <Overview draft={draft} />;
}

function Overview({ draft }: { draft: AppImportDraft }) {
    const db = useDatabase();
    const router = useRouter();
    const t = useTranslation();
    const { onboarding, paths } = useImportPaths();
    const locked = useProLocked();
    const openPaywall = useOpenPaywall();
    const { analysis, choices } = draft;
    const appName = IMPORT_APP_NAMES[draft.source.app];
    const plan = buildImportPlan(draft.snapshot, analysis, choices, draft.ledger);
    const total = plan.entries.length + plan.transfers.length;
    const apply = useAtomAction(
        applyAppImportCommand,
        {
            onFailure: () => appImportSession.markFailed(),
            onSuccess: () => router.replace(paths.done),
        },
        SILENT
    );

    const open = analysis.accounts.filter((account) => account.group === "open").length;
    const hidden = analysis.accounts.filter((account) => account.group === "hidden").length;
    const { matched, created } = categoryTally(draft);
    const uncategorized = analysis.uncategorized.expense + analysis.uncategorized.income;
    const gaps = writtenBalanceGaps(draft.snapshot, analysis, choices, draft.ledger);
    const exportsBalances = IMPORT_APP_EXPORTS_BALANCES[draft.source.app];
    // Balances typed on the current-balances screen are stated, not the app's, so they are not a "Needs a look" gap.
    const hasGaps = exportsBalances && gaps.length > 0;
    const balances = balanceAccounts(draft);
    const balanceNames = balances.map((account) => account.title);
    const balancesSet = balances.filter((account) => account.storedBalance != null).length;
    const budgetNames = plan.budgets.map((budget) => {
        const planned = plan.categories.find((category) => category.key === budget.categoryKey);
        return planned?.name ?? "";
    });
    const from = analysis.firstDay ? formatTargetMonth(dayDate(analysis.firstDay)) : null;
    const to = analysis.lastDay ? formatTargetMonth(dayDate(analysis.lastDay)) : null;
    let range: string | undefined;
    if (from !== null && to !== null) {
        range = from === to ? from : t("appImport.overview.caption", { from, to });
    }

    const startDetail = () => {
        if (analysis.overlap === null) {
            return t("appImport.overview.startAll");
        }
        if (choices.start.kind === "cutoff") {
            return t("appImport.overview.startCutoff", {
                day: formatTargetDate(dayDate(analysis.overlap.outlayrFirstDay)),
            });
        }
        if (choices.start.kind === "skipMatches") {
            if (draft.unresolvedAccounts.length > 0) {
                return t("appImport.start.skipMatchesPending");
            }
            return tc(
                t,
                "appImport.overview.startSkipMatches",
                skipMatchCount(draft.snapshot, analysis, choices, draft.ledger)
            );
        }
        return t("appImport.overview.startAll");
    };

    const passed = locked ? importCapsPassed(plan, draft.ledger) : [];
    const [firstPassed] = passed;
    const unresolved = draft.unresolvedAccounts.length;

    const goPro = () => {
        if (onboarding) {
            appImportSession.resumeInLedger(draft.source);
            router.push("/onboarding/currency");
            return;
        }
        // The account caps' own paywall counts what the ledger holds today, which says nothing about this backup.
        openPaywall("import");
    };

    const runImport = () => {
        if (!appImportSession.claimApply(total)) {
            return;
        }
        apply({ db, draft });
        router.push(paths.importing);
    };

    const [firstGap] = gaps;
    const gapTitle =
        gaps.length === 1 && firstGap
            ? t("appImport.overview.gapOne", { account: accountName(draft, firstGap.accountUid) })
            : t("appImport.overview.gapMany", { shown: grouped(gaps.length) });

    return (
        <SettingsScreen>
            <Stack.Screen options={{ title: appName }} />
            <View className="flex-row items-end justify-between gap-4">
                <View className="flex-1">
                    <ImportHero
                        caption={range}
                        eyebrow={t("appImport.overview.comingOver")}
                        value={tc(t, "appImport.count.entries", analysis.entryCount)}
                    />
                </View>
                <View className="pb-1">
                    <YearBars years={analysis.perYear} />
                </View>
            </View>

            {uncategorized > 0 || hasGaps ? (
                <SettingsSection title={t("appImport.overview.needsALook")}>
                    {uncategorized > 0 ? (
                        <ImportRow
                            detail={
                                analysis.uncategorized.pairs.length > 0
                                    ? tc(t, "appImport.overview.pairs", analysis.uncategorized.pairs.length)
                                    : t("appImport.uncategorized.caption", {
                                          expense: grouped(analysis.uncategorized.expense),
                                          income: grouped(analysis.uncategorized.income),
                                      })
                            }
                            leading={<CategoryIconTile color={ATTENTION} icon="MoreHorizontalCircle01" size={32} />}
                            onPress={() => router.push(paths.uncategorized)}
                            testID="mm-overview-uncategorized"
                            title={t("appImport.overview.uncategorized", { shown: grouped(uncategorized) })}
                        />
                    ) : null}
                    {hasGaps && firstGap ? (
                        <ImportRow
                            detail={
                                gaps.length === 1
                                    ? t("appImport.overview.gapDetail", {
                                          amount: money(
                                              Math.abs(firstGap.stored - firstGap.computed),
                                              firstGap.currency
                                          ),
                                      })
                                    : undefined
                            }
                            leading={<CategoryIconTile color={ATTENTION} icon="BalanceScale" size={32} />}
                            onPress={() => router.push(paths.balances)}
                            testID="mm-overview-balances"
                            title={gapTitle}
                        />
                    ) : null}
                </SettingsSection>
            ) : null}

            <SettingsSection title={t("appImport.overview.setUp")}>
                <ImportRow
                    detail={
                        hidden > 0
                            ? t("appImport.overview.accountsDetail", { hidden, open })
                            : t("appImport.overview.accountsDetailOpen", { open })
                    }
                    leading={<CategoryIconTile color={ACCOUNTS} icon="Wallet01" size={32} />}
                    onPress={() => router.push(paths.accounts)}
                    target={unresolved > 0 ? { label: t("appImport.target.chooseDestination"), loud: true } : undefined}
                    testID="mm-overview-accounts"
                    title={t("accounts.title")}
                    value={String(plan.accounts.length)}
                />
                <ImportRow
                    detail={t("appImport.overview.categoriesDetail", { created, matched })}
                    leading={<CategoryIconTile color={CATEGORIES} icon="Tag01" size={32} />}
                    onPress={() => router.push(paths.categories)}
                    testID="mm-overview-categories"
                    title={t("nav.categories")}
                    value={String(matched + created)}
                />
                {analysis.categories.some((category) => category.limit !== null) ? (
                    <ImportRow
                        detail={budgetSummary(budgetNames, t)}
                        leading={<CategoryIconTile color={BUDGETS} icon="Target01" size={32} />}
                        onPress={() => router.push(paths.budgets)}
                        testID="mm-overview-budgets"
                        title={t("appImport.nav.budgets")}
                        value={String(plan.budgets.length)}
                    />
                ) : null}
                <ImportRow
                    detail={t("appImport.overview.currenciesDetail", {
                        app: appName,
                        codes: analysis.currencies.join(", "),
                    })}
                    leading={<CategoryIconTile color={CURRENCIES} icon="Coins01" size={32} />}
                    title={t("appImport.overview.currencies")}
                    value={String(analysis.currencies.length)}
                />
                {analysis.overlap === null ? null : (
                    <ImportRow
                        detail={startDetail()}
                        leading={<CategoryIconTile color={CALENDAR} icon="Calendar01" size={32} />}
                        onPress={() => router.push(paths.start)}
                        testID="mm-overview-start"
                        title={t("appImport.nav.start")}
                    />
                )}
            </SettingsSection>

            {exportsBalances || balances.length === 0 ? null : (
                <SettingsSection title={t("appImport.overview.optional")}>
                    <ImportRow
                        detail={balancesDetail(balanceNames, t)}
                        leading={<CategoryIconTile color={ACCOUNTS} icon="MoneyBag01" size={32} />}
                        onPress={() => router.push(paths.currentBalances)}
                        testID="mm-overview-current-balances"
                        title={t("appImport.overview.currentBalances")}
                        value={
                            balancesSet === 0
                                ? t("appImport.overview.balancesNotSet")
                                : t("appImport.overview.balancesSet", {
                                      set: grouped(balancesSet),
                                      total: grouped(balances.length),
                                  })
                        }
                    />
                </SettingsSection>
            )}

            {analysis.removedEntryCount +
                analysis.removedAccountCount +
                analysis.reminderCount +
                analysis.unreadRowCount >
            0 ? (
                <SettingsSection title={t("appImport.overview.leftBehind")}>
                    {analysis.removedEntryCount > 0 ? (
                        <LeftBehind
                            label={t("appImport.overview.deletedEntries")}
                            value={String(analysis.removedEntryCount)}
                        />
                    ) : null}
                    {analysis.removedAccountCount > 0 ? (
                        <LeftBehind
                            label={t("appImport.overview.deletedAccounts")}
                            value={String(analysis.removedAccountCount)}
                        />
                    ) : null}
                    {analysis.reminderCount > 0 ? (
                        <LeftBehind
                            label={t("appImport.overview.reminders")}
                            value={t("appImport.overview.remindersValue")}
                        />
                    ) : null}
                    {analysis.unreadRowCount > 0 ? (
                        <LeftBehind
                            label={t("appImport.overview.unreadRows")}
                            value={String(analysis.unreadRowCount)}
                        />
                    ) : null}
                </SettingsSection>
            ) : null}

            {firstPassed ? (
                <SettingsSection
                    footer={t(onboarding ? "appImport.pro.laterNote" : "appImport.pro.note")}
                    title={t("appImport.pro.section")}
                >
                    {passed.map(({ cap, count, free }) => (
                        <ImportRow
                            detail={t("appImport.pro.freeKeeps", { shown: grouped(free) })}
                            key={cap}
                            testID={`mm-overview-pro-${cap}`}
                            title={t(CAP_LABEL[cap])}
                            value={grouped(count)}
                        />
                    ))}
                </SettingsSection>
            ) : null}

            <ImportAction
                onPress={firstPassed ? goPro : runImport}
                onboarding={onboarding}
                paywall={firstPassed !== undefined}
                total={total}
                unresolved={unresolved}
            />
        </SettingsScreen>
    );
}

function ImportAction({
    onboarding,
    onPress,
    paywall,
    total,
    unresolved,
}: {
    onboarding: boolean;
    onPress: () => void;
    /** A Pro cap passed, so the action leads to the paywall instead of importing. */
    paywall: boolean;
    total: number;
    unresolved: number;
}) {
    const t = useTranslation();
    const note = unresolved > 0 ? tc(t, "appImport.overview.unresolved", unresolved) : null;
    return (
        <View className="gap-3 pt-10">
            <SettingsAction
                busy={false}
                busyLabel=""
                disabled={total === 0 || unresolved > 0}
                label={
                    paywall
                        ? t(onboarding ? "appImport.pro.later" : "appImport.pro.continue")
                        : tc(t, "appImport.overview.import", total)
                }
                onPress={onPress}
            />
            {note === null && !paywall ? (
                <Text className="text-muted text-footnote text-center">{t("appImport.overview.undo")}</Text>
            ) : null}
            {note === null ? null : <Text className="text-muted text-footnote text-center">{note}</Text>}
        </View>
    );
}

function LeftBehind({ label, value }: { label: string; value: string }) {
    return (
        <View className="border-border flex-row items-center justify-between gap-3 border-b py-3">
            <Text className="text-muted text-subtitle">{label}</Text>
            <Text className="text-muted text-subtitle tabular-nums">{value}</Text>
        </View>
    );
}

function accountName(draft: AppImportDraft, uid: string): string {
    return draft.analysis.accounts.find((account) => account.uid === uid)?.title ?? "";
}

const NAMES_SHOWN = 2;

function balancesDetail(names: readonly string[], t: ReturnType<typeof useTranslation>): string {
    if (names.length <= NAMES_SHOWN) {
        return names.join(", ");
    }
    return t("appImport.overview.currentBalancesDetail", {
        count: names.length - NAMES_SHOWN,
        first: names[0] ?? "",
        second: names[1] ?? "",
    });
}

function budgetSummary(names: readonly string[], t: ReturnType<typeof useTranslation>): string {
    if (names.length <= NAMES_SHOWN) {
        return names.join(", ");
    }
    return t("appImport.overview.andMore", {
        shown: grouped(names.length - NAMES_SHOWN),
        first: names.slice(0, NAMES_SHOWN).join(", "),
    });
}

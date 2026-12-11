import { SectionList } from "@legendapp/list/section-list";
import { addDays, addMonths, startOfDay } from "@outlayr/money/calendar";
import { countBucket } from "@outlayr/money/count-bucket";
import { isUsdValued } from "@outlayr/money/currency";
import { RECURRING_TYPE } from "@outlayr/money/recurrence";
import type { RateTable } from "@outlayr/money/valuation";
import { useRouter } from "expo-router";
import { useState } from "react";
import type { ReactElement, ReactNode } from "react";
import { ScrollView, View } from "react-native";

import type { ActionMenuItem } from "@/components/action-menu";
import { useRecordAiConsent } from "@/components/ai-consent";
import { AmountsHiddenContext } from "@/components/amount-text";
import { DaySectionHeader } from "@/components/day-section-header";
import { FloatingAddButton } from "@/components/floating-add-button";
import type { RowTransaction } from "@/components/transaction-row";
import { useDisplaySettings, useSetting } from "@/contexts/display-settings-context";
import { useDatabase } from "@/contexts/local-data-context";
import { useBankAccounts } from "@/data/accounts";
import { useGlobalCurrency } from "@/data/app-meta";
import { useAutologUsage } from "@/data/autolog-cap";
import { useCurrentMainBudget } from "@/data/budgets";
import { goesWithPendingDelete } from "@/data/card-fees-core";
import type { PendingDeleteRow } from "@/data/card-fees-core";
import { useCategoryMeta } from "@/data/categories";
import { useLogOverviewIn } from "@/data/debts";
import { useFavouriteCurrencies } from "@/data/favourite-currencies";
import { usePendingCuotas, usePendingPurchaseRows } from "@/data/installment-reads";
import { useFilteredTransactions, useUpcomingTransactions } from "@/data/log-filtered";
import {
    logPeriodFromStored,
    storedLogPeriod,
    useLogInsights,
    usePreviousLogInsights,
    useSparklineRows,
} from "@/data/log-totals";
import type { LogPeriod } from "@/data/log-totals";
import { useReviewQueue } from "@/data/review-queue";
import { useAiConsent } from "@/data/settings";
import type { AiConsent } from "@/data/settings-core";
import { useSubscriptionSuggestions } from "@/data/subscription-suggestions";
import { useLoggedTransactions } from "@/data/transactions";
import type { TransactionWithCategory } from "@/data/transactions";
import { LOG_PAGE_DAYS } from "@/data/transactions-core";
import { logTransferBounds, useLogTransfers } from "@/data/transfer-log";
import { useDeferredDelete } from "@/data/use-deferred-delete";
import { useNow } from "@/data/use-now";
import { useValuationIn } from "@/data/use-valuation";
import { useValuedCurrencies } from "@/data/valued-currencies";
import type { Database } from "@/db/client";
import type { AuthGate } from "@/domain/auth-gate";
import { BALANCES_ACCOUNTS } from "@/domain/balances";
import { formatMonthTitle } from "@/domain/dates";
import { groupByDay, groupByDayAsItGrows, groupByMonth, joinDaySections } from "@/domain/day-sections";
import type { DayGroupable } from "@/domain/day-sections";
import { logCurrencyOptions } from "@/domain/log-currency-options";
import type { LogFilter, LogMenuFilter } from "@/domain/log-filter";
import { filterDetail, filterPeriodUnit } from "@/domain/log-filter";
import { logMeasureFromStored, storedLogMeasure } from "@/domain/log-measure";
import type { LogMeasure, NarrowedMeasure } from "@/domain/log-measure";
import { cursorStart } from "@/domain/log-period-cursor";
import type { CursorUnit } from "@/domain/log-period-cursor";
import { scopeHasFigures, scopeTotals } from "@/domain/log-scope-figures";
import { sparklineSeries } from "@/domain/log-sparkline";
import type { AutologAccess } from "@/domain/meta-values";
import { paywallHref } from "@/domain/paywall-trigger";
import { mergeByRecency } from "@/domain/transfer-log-rows";
import type { TransferLogRow } from "@/domain/transfer-log-rows";
import { useAiGate } from "@/hooks/use-ai-gate";
import { useReviewAsk } from "@/hooks/use-review-ask";
import { useLanguage, useTranslation } from "@/i18n/context";
import { isPad } from "@/lib/is-pad";
import { posthog } from "@/lib/posthog";
import { useDayCardShare } from "@/lib/use-day-card-share";
import { useTransactionRowActions } from "@/lib/use-transaction-row-actions";
import { useScreenSize, useTablet, useWideScreen } from "@/navigation/screen-frame";
import { selectedOrFirst } from "@/navigation/wide-split";
import { markReviewedCommand } from "@/state/review-commands";
import { setNumberSettingCommand } from "@/state/settings-commands";
import { useAtomCommand } from "@/state/use-atom-command";
import { useColors } from "@/theme/use-colors";
import { useTourAutoStart } from "@/tour/use-tour-auto-start";

import { AccountsBlock } from "./components/accounts-block";
import { AmountsEyeButton } from "./components/amounts-eye-button";
import { EntryDetail } from "./components/entry-detail";
import { LogAutologBacklog } from "./components/log-autolog-backlog";
import { LogAutologNudge } from "./components/log-autolog-nudge";
import { LogAutologPaused } from "./components/log-autolog-paused";
import { LogBankRelink } from "./components/log-bank-relink";
import { LogEmptyState } from "./components/log-empty-state";
import { LogFilterChip } from "./components/log-filter-chip";
import type { SparklineData } from "./components/log-insights";
import { LogInsights } from "./components/log-insights";
import { LogNoResults } from "./components/log-no-results";
import { LogPanes } from "./components/log-panes";
import { LogReview } from "./components/log-review";
import { LogListRow, LogSelectedIdContext } from "./components/log-selection";
import { LogShelf } from "./components/log-shelf";
import { LogSuggestPrompt } from "./components/log-suggest-prompt";
import { LogToolbar } from "./components/log-toolbar";
import { UpcomingList, valueUpcoming } from "./components/log-upcoming";
import { ProfileChip } from "./components/profile-chip";
import { ProfileTitle } from "./components/profile-title";
import { logEntriesEqual } from "./entries-equal";
import { filterScopeLabel } from "./labels";
import { useEntryAuthors } from "./use-entry-authors";

// Clears the floating add button and tab bar.
const FAB_CLEARANCE = 100;
/** An iPad with room for the read-only detail beside the list. */
const THREE_COLUMN_MIN_WIDTH = 1100;
const LIST_BOTTOM_PADDING = 24;
const FAB_SCROLL_CONTENT = { flexGrow: 1, paddingBottom: FAB_CLEARANCE, paddingHorizontal: 20 };
const PANE_SCROLL_CONTENT = { flexGrow: 1, paddingHorizontal: 20 };

function useSparkline(
    db: Database,
    nowMs: number,
    enabled: boolean,
    measure: LogMeasure,
    period: LogPeriod,
    displayCurrency: string,
    rates: RateTable
): SparklineData | null {
    const today = startOfDay(new Date(nowMs));
    const floor = period === "month" ? addMonths(today, -1) : addDays(today, -7);
    const rows = useSparklineRows(
        db,
        nowMs,
        enabled && period !== "all",
        measure === "net",
        // A year samples twelve months, which the daily floor would cut short.
        period === "year" ? null : floor,
        displayCurrency,
        rates
    );

    if (!enabled || period === "all") {
        return null;
    }
    return { byMonth: period === "year", points: sparklineSeries(rows, measure, period, new Date(nowMs)) };
}

/** Starts under the name: the 32 tile plus the 12 gap. */
function RowHairline() {
    return <View className="bg-border ml-11 h-px" />;
}

/** Pro keeps the held captures out of the ledger until the person picks them; Free still offers the upgrade. */
function AutologBanner({ access, waiting }: { access: AutologAccess; waiting: number }) {
    const router = useRouter();
    if (access !== "open") {
        return (
            <LogAutologPaused
                onPress={() => {
                    posthog?.capture("autolog_held_tapped", { waiting: countBucket(waiting) });
                    router.push(paywallHref("autolog"));
                }}
                waiting={waiting}
            />
        );
    }
    return <LogAutologBacklog onPress={() => router.push("/autolog-backlog")} waiting={waiting} />;
}

function headListRows(
    filter: LogFilter,
    head: readonly TransactionWithCategory[],
    filteredRows: readonly TransactionWithCategory[],
    transferRows: readonly TransferLogRow[],
    splitMs: number
) {
    if (filter === "transfers") {
        return transferRows;
    }
    if (filter === "all") {
        return mergeByRecency(
            head,
            transferRows.filter((transfer) => transfer.day.getTime() >= splitMs)
        );
    }
    return mergeByRecency(filteredRows, transferRows);
}

function useTailGrouping<T extends DayGroupable>(currency: string, rates: RateTable) {
    const [grouping, setGrouping] = useState(() => ({
        currency,
        group: groupByDayAsItGrows<T>(currency, rates),
        rates,
    }));
    if (grouping.currency === currency && grouping.rates === rates) {
        return grouping.group;
    }
    const next = { currency, group: groupByDayAsItGrows<T>(currency, rates), rates };
    setGrouping(next);
    return next.group;
}

function noRowsToShow(filter: LogFilter, listCount: number, tailCount: number): boolean {
    return filter === "all" && listCount === 0 && tailCount === 0;
}

function nothingToList(sectionCount: number, filter: LogMenuFilter, upcomingCount: number) {
    return sectionCount === 0 && (filter !== "upcoming" || upcomingCount === 0);
}

function listScope(filter: LogMenuFilter, narrowed: NarrowedMeasure | null) {
    const listFilter: LogFilter = narrowed ? "type" : filter;
    const headMeasure: LogMeasure = narrowed ?? "net";
    return { headMeasure, income: narrowed === "in", listFilter, monthly: narrowed !== null };
}

/** A Log with nothing to list: the empty state takes the list's place. */
function LogEmptyScreen({
    amountsHidden,
    paneChip,
    separator,
    summary,
    wide,
}: {
    amountsHidden: boolean;
    /** The profile chip is in the summary pane, so the native title must stay empty. */
    paneChip: boolean;
    separator: string;
    summary: ReactNode;
    wide: boolean;
}) {
    if (wide) {
        return (
            <AmountsHiddenContext value={amountsHidden}>
                <LogPanes separator={separator} summary={summary}>
                    <ScrollView
                        className="bg-background"
                        contentContainerStyle={PANE_SCROLL_CONTENT}
                        contentInsetAdjustmentBehavior="automatic"
                    >
                        <LogEmptyState />
                    </ScrollView>
                </LogPanes>
                <ProfileTitle inPane={paneChip} />
            </AmountsHiddenContext>
        );
    }
    return (
        <AmountsHiddenContext value={amountsHidden}>
            <ScrollView
                className="bg-background"
                contentContainerStyle={FAB_SCROLL_CONTENT}
                contentInsetAdjustmentBehavior="automatic"
            >
                {summary}
                <LogEmptyState />
            </ScrollView>
            <FloatingAddButton />
            <ProfileTitle inPane={paneChip} />
        </AmountsHiddenContext>
    );
}

function layoutFor(screenWidth: number, wide: boolean, tablet: boolean) {
    const padWide = tablet && wide;
    // Android's app bar sits over the summary pane and keeps the chip; iPad's bar spans every pane, so it moves down.
    const paneChip = isPad && wide;
    return { padWide, paneChip, threeColumn: padWide && screenWidth >= THREE_COLUMN_MIN_WIDTH };
}

type LogRow = TransactionWithCategory | TransferLogRow;

/** The newest row the AI could suggest a category for: an expense, not a transfer leg, still uncategorized. */
function suggestTargetId(rows: readonly LogRow[], consent: AiConsent, gate: AuthGate): string | null {
    if (consent !== "unanswered" || gate !== "signed-in") {
        return null;
    }
    for (const row of rows) {
        if ("transferId" in row && row.transferId === null && row.categoryId === null && !row.income) {
            return row.id;
        }
    }
    return null;
}

interface DetailPickInput {
    sections: readonly { data: readonly LogRow[] }[];
    selectedId: string | null;
    threeColumn: boolean;
    /** Called under the upcoming filter, where these rows are the list. */
    upcoming: () => readonly TransactionWithCategory[];
    upcomingOnly: boolean;
}

/** What the three-column detail shows, out of the rows the list draws. */
function detailPick({ sections, selectedId, threeColumn, upcoming, upcomingOnly }: DetailPickInput) {
    const byId = new Map<string, LogRow>();
    if (!threeColumn) {
        return { byId, future: false, id: null, row: null };
    }
    const rows = upcomingOnly ? upcoming() : sections.flatMap((section) => section.data);
    for (const row of rows) {
        byId.set(row.id, row);
    }
    const id = selectedOrFirst(selectedId, [...byId.keys()]);
    return {
        byId,
        future: upcomingOnly,
        id,
        row: id === null ? null : (byId.get(id) ?? null),
    };
}

function PadProfileChip({ show }: { show: boolean }) {
    return show ? <ProfileChip /> : null;
}

interface LogDetailPaneProps {
    currency: string;
    future: boolean;
    isPending: (row: PendingDeleteRow) => boolean;
    nowMs: number;
    onDelete: (id: string) => void;
    onEdit: (id: string) => void;
    onPressRow: (id: string) => void;
    rates: RateTable;
    row: RowTransaction | null;
    rowMenu: (transaction: TransactionWithCategory, scheduled: boolean) => readonly ActionMenuItem[];
    showCents: boolean;
}

function LogDetailPane({
    currency,
    future,
    isPending,
    nowMs,
    onDelete,
    onEdit,
    onPressRow,
    rates,
    row,
    rowMenu,
    showCents,
}: LogDetailPaneProps) {
    if (row === null) {
        return null;
    }
    return (
        <EntryDetail
            actions={rowMenu(row, future)}
            currency={currency}
            future={future}
            isPending={isPending}
            key={row.id}
            nowMs={nowMs}
            onDelete={onDelete}
            onEdit={onEdit}
            onPressRow={onPressRow}
            rates={rates}
            row={row}
            showCents={showCents}
        />
    );
}

export function Log() {
    const db = useDatabase();
    useReviewAsk(db);
    const aiConsent = useAiConsent(db);
    const aiGate = useAiGate();
    const recordAiConsent = useRecordAiConsent();
    const setNumberSetting = useAtomCommand(setNumberSettingCommand);
    const markReviewed = useAtomCommand(markReviewedCommand);
    const { access, waiting } = useAutologUsage(db);
    const router = useRouter();
    const wide = useWideScreen();
    const { width: screenWidth } = useScreenSize();
    const tablet = useTablet();
    const { padWide, paneChip, threeColumn } = layoutFor(screenWidth, wide, tablet);
    const { separator } = useColors();
    const t = useTranslation();
    const { language } = useLanguage();
    // Screen state: an `appMeta` setting would change the currency new transactions record in.
    const [displayOverride, setDisplayOverride] = useState<string | null>(null);
    const globalCurrency = useGlobalCurrency(db);
    const favouriteCurrencies = useFavouriteCurrencies(db);
    const valuation = useValuationIn(db, displayOverride ?? globalCurrency);
    const { displayCurrency: currency, rates } = valuation;
    // An account in its undo window must not linger here.
    const { pendingId: pendingAccountId } = useDeferredDelete("account");
    const nowMs = useNow();
    const {
        banks: accountsOverview,
        debts: debtsOverview,
        dues,
    } = useLogOverviewIn(db, valuation, nowMs, pendingAccountId);
    const accountRows = useBankAccounts(db);
    const debts =
        debtsOverview.youOwe.length + debtsOverview.owedToYou.length + debtsOverview.settled.length > 0
            ? {
                  currency,
                  due: debtsOverview.due,
                  owedToYou: debtsOverview.owedToYouTotal,
                  youOwe: debtsOverview.youOweTotal,
              }
            : null;
    const valued = useValuedCurrencies(db);
    const { showCents, swapTimeLabel, use24Hour } = useDisplaySettings().state;
    const showUpcoming = useSetting("showUpcoming");
    const showUpcomingSoon = useSetting("showUpcomingSoon");
    const logViewLineGraph = useSetting("logViewLineGraph");
    const amountsHidden = useSetting("hideAmounts");
    const firstWeekday = useSetting("firstWeekday");
    const period = logPeriodFromStored(useSetting("logInsightsTimeFrame"));
    const measure = logMeasureFromStored(useSetting("logInsightsType"));

    const [filter, setFilter] = useState<LogMenuFilter>("all");
    const [categoryId, setCategoryId] = useState<string | null>(null);
    // Only the three-column layout reads it; the other layouts keep pushing the editor.
    const [selectedId, setSelectedId] = useState<string | null>(null);
    // Screen state, not a setting: a Log that reopens narrowed looks like it lost the other half of the money.
    const [narrowed, setNarrowed] = useState<NarrowedMeasure | null>(null);
    const { headMeasure, income, listFilter, monthly } = listScope(filter, narrowed);
    // Seeded once: re-seeding as the clock ticks would step the calendar filters out from under the user.
    const [cursors, setCursors] = useState<Record<CursorUnit, Date>>(() => ({
        day: new Date(nowMs),
        month: new Date(nowMs),
        week: new Date(nowMs),
    }));

    const [days, setDays] = useState(LOG_PAGE_DAYS);
    // One flag behind every `not all` branch: the head/tail reads are Log's money, and filters read none of them.
    const readingHead = listFilter === "all";

    const categoryMeta = useCategoryMeta(db);
    const filterableCategories = [...categoryMeta]
        .filter(([, meta]) => meta.parentId == null)
        .map(([id, meta]) => ({ id, meta }));
    const activeCategoryId = categoryId ?? filterableCategories[0]?.id ?? null;

    const cursorUnit: CursorUnit = filter === "week" || filter === "month" ? filter : "day";
    const cursor = cursors[cursorUnit];
    const detail = filterPeriodUnit(filter)
        ? filterDetail(filter, { cursor, firstWeekday })
        : filterScopeLabel(t, filter, activeCategoryId ? categoryMeta.get(activeCategoryId)?.name : null);

    const { head, reachedEnd, splitMs, tail } = useLoggedTransactions(db, nowMs, days, readingHead);
    const transferBounds = logTransferBounds({
        cursor,
        filter: listFilter,
        firstWeekday,
        page: { floor: (tail.at(-1) ?? head.at(-1))?.day ?? null, reachedEnd },
    });
    const transferRows = useLogTransfers(db, nowMs, transferBounds);
    const filteredRows = useFilteredTransactions(db, nowMs, {
        categoryId: activeCategoryId,
        cursor,
        filter: listFilter,
        firstWeekday,
        income,
    });
    // The section renders only under its own filter or the all view's setting, so the scan waits for either.
    const showUpcomingSection = filter === "upcoming" || (listFilter === "all" && showUpcoming);
    const upcoming = useUpcomingTransactions(db, nowMs, showUpcomingSoon, showUpcomingSection);
    const subscriptions = useSubscriptionSuggestions(db, nowMs);
    const insights = useLogInsights(db, nowMs, period, firstWeekday, currency, rates);
    const previousInsights = usePreviousLogInsights(db, nowMs, period, firstWeekday, currency, rates);
    const mainBudget = useCurrentMainBudget(db, nowMs, period === "month");
    const currencyOptions = logCurrencyOptions({
        // `rates` holds only the on-screen currency (#237); a USD value needs no table.
        convertible: (code) => isUsdValued(code) || valued.has(code),
        favourites: favouriteCurrencies,
        global: globalCurrency,
        produced: insights.perCurrency.map((figures) => figures.currencyCode),
    });
    const sparkline = useSparkline(db, nowMs, logViewLineGraph, headMeasure, period, currency, rates);
    const pendingPurchase = usePendingPurchaseRows(db, useDeferredDelete("purchase").pendingId);
    const transferIds = new Set(transferRows.map((transfer) => transfer.id));
    const { pendingId, requestDelete } = useDeferredDelete("row");
    const pendingCuotas = usePendingCuotas(db, pendingId);
    const openRowActions = useTransactionRowActions(nowMs, requestDelete);
    const cardOptions = { currency, showCents, swapTimeLabel, use24Hour };
    const shareDay = useDayCardShare(cardOptions);
    const groupTail = useTailGrouping<TransactionWithCategory | TransferLogRow>(currency, rates);
    const isPending = (row: PendingDeleteRow) =>
        goesWithPendingDelete(row, pendingId, pendingCuotas) || pendingPurchase.has(row.id);
    // Filtered like the day sections, or a deleted future row lingers under the undo toast.
    const upcomingRows = showUpcomingSection ? upcoming.rows.filter((row) => !isPending(row)) : [];
    const today = startOfDay(new Date(nowMs)).getTime();

    const tailTransfers = transferRows.filter((transfer) => transfer.day.getTime() < splitMs);
    const listRows = headListRows(listFilter, head, filteredRows, transferRows, splitMs);
    const tailRows = listFilter === "all" ? mergeByRecency(tail, tailTransfers) : [];
    const noRows = noRowsToShow(listFilter, listRows.length, tailRows.length);
    // Counted directly, since a day filter with no rows is not the empty state but still has nothing to point at.
    useTourAutoStart("log", listRows.length + tailRows.length > 0);
    useTourAutoStart(
        "subscriptions",
        !noRows && listFilter === "all" && upcomingRows.some((row) => row.recurringType !== RECURRING_TYPE.none)
    );
    const visibleRows = listRows.filter((row) => !isPending(row));
    const keptTail = tailRows.filter((row) => !isPending(row));
    const visibleTail = keptTail.length === tailRows.length ? tailRows : keptTail;
    const reviewRows = useReviewQueue(db).filter((row) => !goesWithPendingDelete(row, pendingId, pendingCuotas));
    const { authorKey, authorOf } = useEntryAuthors([
        ...reviewRows,
        ...head,
        ...tail,
        ...filteredRows,
        ...transferRows,
        ...upcomingRows,
    ]);
    const headSections = groupByDay(visibleRows, currency, rates);
    const tailSections = groupTail(visibleTail);
    const sections = monthly
        ? groupByMonth(visibleRows, currency, rates)
        : joinDaySections(headSections, tailSections, () =>
              groupByDay([...visibleRows, ...visibleTail], currency, rates)
          );
    // In the sections themselves, so a recycled cell re-renders when the target or the consent moves.
    const suggestId = suggestTargetId(
        sections.flatMap((section) => section.data),
        aiConsent,
        aiGate
    );
    // LegendList's SectionList keeps `extraData` to itself, so what rows read rides on each section.
    const view = { ...cardOptions, authorKey, language, monthly, suggestId, threeColumn };
    const listSections = sections.map((section, index) => ({
        ...section,
        first: index === 0,
        today,
        view,
    }));
    const emptyResult = nothingToList(sections.length, filter, upcomingRows.length);
    // Over the unwindowed filtered read and the sections' own rows, so the day subtotals agree to the cent.
    const scopeFigures =
        filter === "all" || !scopeHasFigures(visibleRows) ? null : scopeTotals(visibleRows, currency, rates);

    const {
        byId: rowById,
        future: detailFuture,
        id: detailId,
        row: detailRow,
    } = detailPick({
        sections,
        selectedId,
        threeColumn,
        upcoming: () => valueUpcoming(upcomingRows, currency, rates, nowMs),
        upcomingOnly: filter === "upcoming",
    });

    const openAccount = (accountId: string) =>
        router.push({ params: { accountId }, pathname: "/accounts/[accountId]" });
    // Transfer ids route to their own screen; `transactions/[id]` would open empty.
    const openEditor = (rowId: string) =>
        router.push(transferIds.has(rowId) ? `/transactions/transfers/${rowId}` : `/transactions/${rowId}`);
    // A tap picks the entry beside the list; an auto-logged one is reviewed by the tap, not by the automatic pick.
    const selectRow = (rowId: string) => {
        setSelectedId(rowId);
        if (rowById.get(rowId)?.unreviewed) {
            markReviewed({ db, ids: [rowId] });
        }
    };
    // A review or history row may sit outside the loaded list, where selecting it would show nothing.
    const openRow = (rowId: string) => {
        if (rowById.has(rowId)) {
            selectRow(rowId);
            return;
        }
        openEditor(rowId);
    };
    const rowMenu = (transaction: TransactionWithCategory, scheduled: boolean) =>
        transferIds.has(transaction.id) ? [] : openRowActions(transaction, scheduled);

    // The promoted figure under a filter chip; the Log's own head shows all three.
    const onMeasure = (next: LogMeasure) => {
        setNumberSetting({ db, key: "logInsightsType", value: storedLogMeasure(next) });
    };

    const accountsProps = {
        accounts: accountRows,
        currency,
        debts,
        onOpen: openAccount,
        onOpenAll: () => router.navigate(BALANCES_ACCOUNTS),
        onOpenDebts: () => router.navigate(BALANCES_ACCOUNTS),
        overview: accountsOverview,
        showCents,
    };

    const toolbar = (
        <LogToolbar
            filter={filter}
            onFilter={(next) => {
                setNarrowed(null);
                setFilter(next);
            }}
            onSearch={() => router.push("/search")}
        />
    );

    let autologBanner: ReactNode = null;
    if (listFilter === "all") {
        autologBanner = waiting > 0 ? <AutologBanner access={access} waiting={waiting} /> : <LogAutologNudge db={db} />;
    }

    const summaryHeader = (
        <>
            <PadProfileChip show={paneChip} />
            <LogBankRelink />
            {filter === "all" ? (
                <LogInsights
                    insights={insights}
                    previous={previousInsights}
                    limit={{
                        budget: mainBudget,
                        currency: globalCurrency,
                        nowMs,
                        onPress: () => router.push("/balances/overall"),
                    }}
                    narrowed={narrowed}
                    onNarrow={setNarrowed}
                    period={period}
                    onPeriod={(next) => {
                        setNumberSetting({
                            db,
                            key: "logInsightsTimeFrame",
                            value: storedLogPeriod(next),
                        });
                    }}
                    displayCurrency={currency}
                    currencyOptions={currencyOptions}
                    onDisplayCurrency={setDisplayOverride}
                    onManageCurrencies={() => router.push("/settings/currency")}
                    sparkline={sparkline}
                />
            ) : (
                <LogFilterChip
                    filter={filter}
                    detail={detail}
                    categories={filterableCategories}
                    categoryId={activeCategoryId}
                    onCategory={setCategoryId}
                    cursor={cursor}
                    onCursor={(next) =>
                        setCursors((current) => ({
                            ...current,
                            // Period filters fetch on a unit's first instant; a raw cursor finds nothing.
                            [cursorUnit]: cursorStart(cursorUnit, next, firstWeekday),
                        }))
                    }
                    firstWeekday={firstWeekday}
                    nowMs={nowMs}
                    onClear={() => setFilter("all")}
                    totals={scopeFigures}
                    measure={measure}
                    onMeasure={onMeasure}
                    displayCurrency={currency}
                />
            )}
            {listFilter === "all" ? (
                <LogReview
                    authorOf={authorOf}
                    currency={currency}
                    menuItems={(transaction) => rowMenu(transaction, false)}
                    nowMs={nowMs}
                    onConfirm={(ids) => markReviewed({ db, ids })}
                    onDelete={requestDelete}
                    onOpenAll={() => router.push("/review")}
                    onPress={openRow}
                    rates={rates}
                    rows={reviewRows}
                />
            ) : null}
            {listFilter === "all" ? (
                <LogShelf
                    upcoming={upcomingRows}
                    accounts={accountRows}
                    overview={accountsOverview}
                    debts={debts}
                    dues={dues}
                    showUpcoming={showUpcomingSection}
                    currency={currency}
                    rates={rates}
                    showCents={showCents}
                    nowMs={nowMs}
                    stacked={padWide}
                    subscriptions={subscriptions}
                    onOpenUpcoming={() => router.push("/settings/upcoming")}
                    onOpenSubscriptions={() => router.push("/subscriptions/suggested")}
                    onOpenAccounts={() => router.navigate(BALANCES_ACCOUNTS)}
                    onOpenDebts={() => router.navigate(BALANCES_ACCOUNTS)}
                />
            ) : null}
            {autologBanner}
        </>
    );

    const emptySummary = (
        <>
            <PadProfileChip show={paneChip} />
            <LogBankRelink />
            {accountsOverview || debts ? <AccountsBlock {...accountsProps} trailing={<AmountsEyeButton />} /> : null}
            {autologBanner}
        </>
    );

    const listHeaderTail = (
        <>
            {filter === "upcoming" ? (
                <UpcomingList
                    authorOf={authorOf}
                    transactions={upcomingRows}
                    currency={currency}
                    rates={rates}
                    onPress={openRow}
                    menuItems={(transaction) => rowMenu(transaction, true)}
                    nowMs={nowMs}
                />
            ) : null}
            {emptyResult ? <LogNoResults /> : null}
        </>
    );

    const list = (listHeader: ReactElement, bottomPadding: number) => (
        <SectionList
            className="bg-background"
            contentInsetAdjustmentBehavior="automatic"
            sections={filter === "upcoming" ? [] : listSections}
            keyExtractor={(item) => item.id}
            itemsAreEqual={logEntriesEqual}
            stickySectionHeadersEnabled={false}
            ItemSeparatorComponent={RowHairline}
            recycleItems
            onEndReachedThreshold={0.5}
            onEndReached={() => {
                if (listFilter === "all" && !reachedEnd) {
                    setDays((current) => current + LOG_PAGE_DAYS);
                }
            }}
            contentContainerStyle={{ flexGrow: 1, paddingBottom: bottomPadding, paddingHorizontal: 20 }}
            ListHeaderComponent={listHeader}
            renderSectionHeader={({ section }) => (
                <DaySectionHeader
                    section={section}
                    first={section.first}
                    plain
                    label={monthly ? formatMonthTitle(section.day, language) : undefined}
                    onShare={monthly ? undefined : () => shareDay(section)}
                />
            )}
            renderItem={({ item }) => (
                <>
                    <LogListRow
                        author={authorOf(item.createdBy, item.unsent)}
                        transaction={item}
                        currency={currency}
                        dated={monthly}
                        rates={rates}
                        onPress={openRow}
                        menuItems={rowMenu(item, false)}
                        onDelete={requestDelete}
                    />
                    {item.id === suggestId ? (
                        <LogSuggestPrompt onAnswer={(allowed) => recordAiConsent(db, allowed)} />
                    ) : null}
                </>
            )}
        />
    );

    if (noRows) {
        return (
            <LogEmptyScreen
                amountsHidden={amountsHidden}
                paneChip={paneChip}
                separator={separator}
                summary={emptySummary}
                wide={wide}
            />
        );
    }

    const detailPane = (
        <LogDetailPane
            currency={currency}
            future={detailFuture}
            isPending={isPending}
            nowMs={nowMs}
            onDelete={requestDelete}
            onEdit={openEditor}
            onPressRow={openRow}
            rates={rates}
            row={detailRow}
            rowMenu={rowMenu}
            showCents={showCents}
        />
    );

    return (
        <AmountsHiddenContext value={amountsHidden}>
            <LogSelectedIdContext value={detailId}>
                {toolbar}
                {wide ? (
                    <LogPanes detail={detailPane} hasDetail={threeColumn} separator={separator} summary={summaryHeader}>
                        {list(listHeaderTail, LIST_BOTTOM_PADDING)}
                    </LogPanes>
                ) : (
                    <>
                        {list(
                            <>
                                {summaryHeader}
                                {listHeaderTail}
                            </>,
                            FAB_CLEARANCE
                        )}
                        <FloatingAddButton />
                    </>
                )}
                <ProfileTitle inPane={paneChip} />
            </LogSelectedIdContext>
        </AmountsHiddenContext>
    );
}

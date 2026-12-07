import { useAtomValue } from "@effect/atom-react/Hooks";
import { addDays, startOfDay } from "@outlayr/money/calendar";
import * as Cause from "effect/Cause";
import { useSegments } from "expo-router";
import { BottomSheet } from "panelui-native/components/bottom-sheet";
import { Button } from "panelui-native/components/button";
import { useRef, useState, useSyncExternalStore } from "react";
import { useWindowDimensions, View } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

import { AmountsHiddenContext, RowAmount } from "@/components/amount-text";
import { useAppLockOpen } from "@/components/app-lock-gate";
import { useAuthCovered } from "@/components/auth-cover";
import { CategoryIconTile } from "@/components/category-icon-tile";
import { DueTile } from "@/components/due-payment-row";
import { Text } from "@/components/text";
import { TILE_RADIUS, TILE_SIZE } from "@/components/transfer-tile";
import { cn } from "@/components/tw";
import { useUpdateWaiting } from "@/components/update-sheet";
import { useSheetInsets } from "@/components/use-sheet-insets";
import { useDisplaySettings } from "@/contexts/display-settings-context";
import { useDatabase } from "@/contexts/local-data-context";
import { useOpenAccounts } from "@/data/accounts";
import { useGlobalCurrency, useMeta, useMetaHas } from "@/data/app-meta";
import { goesWithPendingDelete } from "@/data/card-fees-core";
import type { DuePayment } from "@/data/due-payments";
import { useUpcomingTransactions } from "@/data/log-filtered";
import { useOnboardingSettled } from "@/data/onboarding";
import { usePaymentDues } from "@/data/payment-dues";
import { usePurchaseIdentities } from "@/data/purchase-identities";
import type { PurchaseIdentity } from "@/data/purchase-identities";
import { useAiConsent } from "@/data/settings";
import type { TransactionWithCategory } from "@/data/transactions";
import { mergeUpcoming } from "@/data/upcoming-merge";
import { useDeferredDelete } from "@/data/use-deferred-delete";
import { useNow } from "@/data/use-now";
import type { Database } from "@/db/client";
import { formatDueDay } from "@/domain/dates";
import { foldFees } from "@/domain/day-sections";
import { mayAskPaymentAlerts } from "@/domain/payment-alerts";
import type { PaymentAlertAsk } from "@/domain/payment-alerts";
import { pendingNotices, policyNoticeDue } from "@/domain/policy-notice";
import { resolveTransactionIdentity } from "@/domain/transaction-identity";
import { WEEK_AHEAD_DAYS } from "@/domain/upcoming";
import { useAccessibilityTextSize } from "@/hooks/use-accessibility-text-size";
import { useLanguage, useTranslation } from "@/i18n/context";
import { useAuthSession } from "@/lib/auth-session";
import { freshEntries } from "@/lib/fresh-entries";
import { useTimers, useWhen } from "@/lib/lifecycle";
import { policyNoticesAtom } from "@/lib/policy-notices";
import { reviewRequestedThisSession } from "@/lib/review-prompt";
import { SILENT } from "@/state/atom-command";
import { appAtomRegistry } from "@/state/atom-registry";
import { paymentAlertsRequestAtom } from "@/state/payment-alerts";
import { answerPaymentAlertsCommand } from "@/state/surfaces-commands";
import { useAtomAction } from "@/state/use-atom-action";
import { useColors } from "@/theme/use-colors";
import { activeTourAtom } from "@/tour/tour-state";

const LIST_MAX_SCREEN_SHARE = 0.4;

type AskBase = Omit<PaymentAlertAsk, "hasPayments" | "paymentInWeek">;

function dueTitle(due: DuePayment, t: ReturnType<typeof useTranslation>): string {
    if (due.kind !== "cuota" || due.index === 0) {
        return due.name;
    }
    return t("installments.reminder.title", { count: due.count, index: due.index, order: due.name });
}

function transactionTitle(transaction: TransactionWithCategory, t: ReturnType<typeof useTranslation>): string {
    return transaction.note || transaction.categoryName || t("common.expense");
}

export function PaymentAlertsSheet() {
    const db = useDatabase();
    const segments: readonly string[] = useSegments();
    const lockOpen = useAppLockOpen();
    const covered = useAuthCovered();
    const { gate } = useAuthSession();
    const updateDue = useUpdateWaiting();
    const consentDue = useAiConsent(db) === "unanswered" && gate === "signed-in";
    const notices = useAtomValue(policyNoticesAtom);
    const privacySeen = useMeta(db, "privacyNoticeSeen");
    const termsSeen = useMeta(db, "termsNoticeSeen");
    const pending = pendingNotices(notices, { privacy: privacySeen, terms: termsSeen });
    const tourRunning = useAtomValue(activeTourAtom);
    const onboardingPending = !useOnboardingSettled(db);
    const requested = useAtomValue(paymentAlertsRequestAtom);
    const reviewPending = useMeta(db, "reviewPending");
    const reminderChosen = useMeta(db, "reminderChosen");
    const reminderAsked = useMeta(db, "reminderAsked");
    const notificationsAnswered = useMetaHas(db, "showNotifications");
    // The daily reminder's OS prompt only follows an entry saved this session.
    const savedThisSession = useSyncExternalStore(freshEntries.subscribe, freshEntries.marked);
    const reminderPending = savedThisSession && reminderChosen && !reminderAsked && !notificationsAnswered;
    const paymentAlertsAnswered = useMetaHas(db, "paymentAlerts");
    const installmentRemindersAnswered = useMetaHas(db, "installmentReminders");
    const neverAnswered = !paymentAlertsAnswered && !installmentRemindersAnswered;
    const onTabs = segments[0] === "(tabs)";
    const logInFront = segments[1] === "(transactions)";
    const noticeDue = policyNoticeDue({
        consentDue,
        covered,
        hasPending: pending.length > 0,
        lockOpen,
        onTabs,
        updateDue,
    });
    const base: AskBase = {
        consentDue,
        covered,
        lockOpen,
        logInFront,
        neverAnswered,
        noticeDue,
        onboardingPending,
        onTabs,
        reminderPending,
        requested,
        reviewPending,
        tourRunning,
        updateDue,
    };
    // Payments assumed, so their queries wait for a moment the sheet could open.
    const armed = mayAskPaymentAlerts({ ...base, hasPayments: true, paymentInWeek: true });
    const [opened, setOpened] = useState(false);
    if (armed && !opened) {
        setOpened(true);
    }
    if (!neverAnswered || !opened) {
        return null;
    }
    return <PaymentAlertsProbe base={base} db={db} />;
}

function PaymentAlertsProbe({ base, db }: { base: AskBase; db: Database }) {
    const nowMs = useNow();
    const due = usePaymentDues(db, nowMs);
    const scheduled = useUpcomingTransactions(db, nowMs, false, true);
    const { pendingId } = useDeferredDelete("row");
    const { pendingId: pendingAccountId } = useDeferredDelete("account");
    const upcoming = scheduled.rows.filter((row) => !goesWithPendingDelete(row, pendingId));
    const accounts = useOpenAccounts(db).filter((account) => account.id !== pendingAccountId);
    const identities = usePurchaseIdentities(db);
    const now = new Date(nowMs);
    const entries = mergeUpcoming(foldFees(upcoming), due, now, { expensesOnly: true });
    const shown = entries.slice(0, 3);
    const today = startOfDay(now);
    const weekEnd = addDays(today, WEEK_AHEAD_DAYS);
    const inWeek = entries.some(
        (entry) => entry.date.getTime() >= today.getTime() && entry.date.getTime() < weekEnd.getTime()
    );
    const may = mayAskPaymentAlerts({ ...base, hasPayments: entries.length > 0, paymentInWeek: inWeek });
    const timers = useTimers();
    const [settled, setSettled] = useState(false);
    // UIKit can drop the sheet while a form is still closing, and that close would count as "Not now".
    useWhen(may, () => {
        const stop = timers.after(600, () => setSettled(!reviewRequestedThisSession()));
        return () => {
            stop();
            setSettled(false);
        };
    });
    return (
        <PaymentAlertsView
            accounts={accounts}
            db={db}
            entries={shown}
            identities={identities}
            nowMs={nowMs}
            open={may && settled}
        />
    );
}

function PaymentAlertsView({
    accounts,
    db,
    entries,
    identities,
    nowMs,
    open,
}: {
    accounts: ReturnType<typeof useOpenAccounts>;
    db: Database;
    entries: ReturnType<typeof mergeUpcoming>;
    identities: ReadonlyMap<string, PurchaseIdentity>;
    nowMs: number;
    open: boolean;
}) {
    const t = useTranslation();
    const colors = useColors();
    const sheetInsets = useSheetInsets();
    const { height: screenHeight } = useWindowDimensions();
    const currency = useGlobalCurrency(db);
    const hideAmounts = useMeta(db, "hideAmounts");
    const answer = useAtomAction(
        answerPaymentAlertsCommand,
        { onFailure: (cause) => console.error("Answering the payment alerts failed", Cause.squash(cause)) },
        SILENT
    );
    const [resolved, setResolved] = useState(false);
    const decided = useRef(false);
    const accountsById = new Map(accounts.map((account) => [account.id, account]));

    const finish = (next: boolean) => {
        if (decided.current) {
            return;
        }
        decided.current = true;
        appAtomRegistry.set(paymentAlertsRequestAtom, false);
        setResolved(true);
        answer({ db, next });
    };

    const shown = !resolved && open;

    return (
        <BottomSheet
            native
            nativeBackground={colors.background}
            onOpenChange={(next) => {
                if (!next && shown) {
                    finish(false);
                }
            }}
            open={shown}
        >
            <SafeAreaInsetsContext.Provider value={sheetInsets}>
                <AmountsHiddenContext value={hideAmounts}>
                    <BottomSheet.Content size="auto">
                        <BottomSheet.Body style={{ maxHeight: screenHeight * LIST_MAX_SCREEN_SHARE }}>
                            <View className="pb-4">
                                <Text
                                    accessibilityRole="header"
                                    className="text-foreground font-sans-semibold text-title"
                                >
                                    {t("settings.notifications.paymentAlertsTitle")}
                                </Text>
                            </View>
                            <View className="border-border border-t">
                                {entries.map((entry) => (
                                    <PaymentAlertRow
                                        account={
                                            entry.kind === "due"
                                                ? (accountsById.get(entry.due.accountId) ?? null)
                                                : null
                                        }
                                        currency={currency}
                                        entry={entry}
                                        identity={
                                            entry.kind === "due" &&
                                            entry.due.kind === "cuota" &&
                                            entry.due.purchase !== null
                                                ? (identities.get(entry.due.purchase.id) ?? null)
                                                : null
                                        }
                                        key={entry.id}
                                        nowMs={nowMs}
                                    />
                                ))}
                            </View>
                        </BottomSheet.Body>
                        <Button
                            className="mt-5 rounded-full"
                            fullWidth
                            onPress={() => finish(true)}
                            size="md"
                            variant="primary"
                        >
                            {t("settings.notifications.paymentAlertsRemind")}
                        </Button>
                        <Button
                            className="mt-2.5 rounded-full"
                            fullWidth
                            onPress={() => finish(false)}
                            size="md"
                            variant="ghost"
                        >
                            {t("settings.notifications.notNow")}
                        </Button>
                    </BottomSheet.Content>
                </AmountsHiddenContext>
            </SafeAreaInsetsContext.Provider>
        </BottomSheet>
    );
}

function PaymentAlertRow({
    account,
    currency,
    entry,
    identity,
    nowMs,
}: {
    account: ReturnType<typeof useOpenAccounts>[number] | null;
    currency: string;
    entry: ReturnType<typeof mergeUpcoming>[number];
    identity: PurchaseIdentity | null;
    nowMs: number;
}) {
    const t = useTranslation();
    const { language } = useLanguage();
    const { showCents } = useDisplaySettings().state;
    const now = new Date(nowMs);
    const title = entry.kind === "due" ? dueTitle(entry.due, t) : transactionTitle(entry.transaction, t);
    const transactionIdentity = entry.kind === "transaction" ? resolveTransactionIdentity(entry.transaction) : null;
    const amount = entry.kind === "due" ? entry.due.amount : entry.transaction.amount;
    const code = entry.kind === "due" ? entry.due.currency : (entry.transaction.currency ?? currency);
    const date = formatDueDay(entry.date, now, language);
    const stacked = useAccessibilityTextSize();
    const figure = <RowAmount amount={amount} code={code} income={false} isFuture showCents={showCents} />;

    return (
        <View className={cn("border-border flex-row gap-3 border-b py-3", stacked ? "items-start" : "items-center")}>
            {entry.kind === "due" ? <DueTile account={account} due={entry.due} identity={identity} /> : null}
            {transactionIdentity === null ? null : (
                <CategoryIconTile
                    color={transactionIdentity.color}
                    emoji={transactionIdentity.emoji}
                    future
                    icon={transactionIdentity.icon}
                    imageUri={entry.kind === "transaction" ? entry.transaction.imageUri : null}
                    radius={TILE_RADIUS}
                    size={TILE_SIZE}
                    type="solid"
                />
            )}
            <View className={cn("flex-1 gap-0.5", stacked && "items-start")}>
                <Text className="text-body text-future shrink" numberOfLines={stacked ? 2 : 1}>
                    {title}
                </Text>
                {stacked ? figure : null}
                <Text className="text-footnote text-muted" numberOfLines={1}>
                    {date}
                </Text>
            </View>
            {stacked ? null : figure}
        </View>
    );
}

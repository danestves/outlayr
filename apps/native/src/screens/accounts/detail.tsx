import type { BottomSheetModal } from "@expo/ui/community/bottom-sheet";
import ArrowRight01Icon from "@hugeicons-pro/core-stroke-rounded/ArrowRight01Icon";
import CircleIcon from "@hugeicons-pro/core-stroke-rounded/CircleIcon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import { SectionList } from "@legendapp/list/section-list";
import { isPerson, toAccountKind } from "@outlayr/money/account-kind";
import { currencyTotals } from "@outlayr/money/currency-totals";
import * as Cause from "effect/Cause";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { Stack, useRouter } from "expo-router";
import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { Alert, Pressable, View } from "react-native";

import { HeroNumber } from "@/components/amount-text";
import { DaySectionHeader } from "@/components/day-section-header";
import { DetailActions } from "@/components/detail-actions";
import { EmptyState } from "@/components/empty-state";
import { Tile } from "@/components/empty-state-parts";
import { MonoLabel } from "@/components/mono-label";
import { ScreenHeader } from "@/components/screen-header";
import { Text } from "@/components/text";
import type { ToolbarButtonAction } from "@/components/toolbar-action";
import { toolbarIcon } from "@/components/toolbar-icons";
import { TransactionRow } from "@/components/transaction-row";
import { useDisplaySettings } from "@/contexts/display-settings-context";
import { useDatabase } from "@/contexts/local-data-context";
import { useAccountTransfers } from "@/data/account-transfers";
import { useAccountBalanceDetails, useAccounts, useAccountTransactions } from "@/data/accounts";
import type { Account } from "@/data/accounts-core";
import { useMeta } from "@/data/app-meta";
import { useAccountPayoff, useOutsideMoveRows } from "@/data/debts";
import { UNDO_WINDOW_MS } from "@/data/deferred-delete-registry";
import { useOutsidePaymentRows, usePendingPurchaseRows } from "@/data/installment-reads";
import type { TransactionWithCategory } from "@/data/transactions";
import { useDeferredDelete } from "@/data/use-deferred-delete";
import { useNow } from "@/data/use-now";
import type { Database } from "@/db/client";
import { formatSignedAmount, paidFromAccount } from "@/domain/account-display";
import { bankBalanceGap, linkedBankForAccount } from "@/domain/bank-balance";
import { needsCardDetails } from "@/domain/card-details";
import { paymentSuggestionFor } from "@/domain/card-payments";
import type { CardPaymentSuggestionView } from "@/domain/card-payments";
import { monthAbbrevTitle } from "@/domain/dates";
import { foldFees, groupByDay, valueRows } from "@/domain/day-sections";
import { bankEntryShown, balanceSignInFor } from "@/domain/linked-banks";
import type { LinkedBankAccount } from "@/domain/linked-banks";
import { formatAmount } from "@/domain/money";
import { mergeByRecency } from "@/domain/transfer-log-rows";
import { useBankOverview } from "@/hooks/use-bank-overview";
import { useCardPayments } from "@/hooks/use-card-payments";
import { useLeaveWhenGone } from "@/hooks/use-leave-when-gone";
import { useLanguage, useTranslation } from "@/i18n/context";
import { BANKING_READY } from "@/lib/banking-providers";
import { notifyFailure, notifyUndoable } from "@/lib/notify";
import { useHaptics } from "@/lib/use-haptics";
import { ScreenChrome, useInDetailPane } from "@/navigation/list-detail";
import { useReadableGutter } from "@/navigation/screen-frame";
import { GoalTargetSheet } from "@/screens/budgets/components/goal-target-sheet";
import { DebtTerms } from "@/screens/debts/debt-terms";
import { PayoffSummary } from "@/screens/debts/payoff-line";
import { PersonHero, PersonToolbar } from "@/screens/debts/person-header";
import { usePayoffPlan } from "@/screens/debts/use-payoff-plan";
import { confirmCardPaymentCommand, dismissCardPaymentCommand } from "@/state/banking-commands";
import { setUnclearedCommand } from "@/state/uncleared-commands";
import { useAtomAction } from "@/state/use-atom-action";
import { useAtomCommand } from "@/state/use-atom-command";
import { useColors } from "@/theme/use-colors";

import { AccountBalanceChart } from "./components/account-balance-chart";
import { AddCardDetailsLine } from "./components/add-card-details-line";
import { BankBalanceSheet } from "./components/bank-balance-sheet";
import { CardDetailsSheet } from "./components/card-details-sheet";
import { CardLines, hasCardLines } from "./components/card-lines";
import { CardPaymentCard } from "./components/card-payment-card";
import { CardPaymentSheet } from "./components/card-payment-sheet";
import { CheckBalanceCard } from "./components/check-balance-card";
import { CheckBalanceSheet } from "./components/check-balance-sheet";
import { CheckMarker } from "./components/check-marker";
import { InstallmentSections } from "./components/installment-sections";
import { LiabilityToolbar } from "./components/liability-toolbar";
import { YieldEntryRow } from "./components/yield-entry-row";
import { YieldTerms } from "./components/yield-terms";

export function AccountDetail({ id }: { id: string }) {
    const db = useDatabase();
    const router = useRouter();
    const inDetailPane = useInDetailPane();
    const accounts = useAccounts(db);
    // Pending counts as gone, or this screen sits on a doomed account and pops on its own after the undo window.
    const { pendingId } = useDeferredDelete("account");
    const account = accounts.find((row) => row.id === id && row.id !== pendingId) ?? null;

    const [openedArchived] = useState(account?.archivedAt != null);
    const archivedWhileOpen = account?.archivedAt != null && !openedArchived;

    // A detail pane has no screen to pop: the list beside it moves its selection instead.
    useLeaveWhenGone(!inDetailPane && (account == null || archivedWhileOpen), () => router.back());

    if (account == null) {
        return null;
    }
    return <AccountDetailLoaded account={account} db={db} />;
}

interface DetailProps {
    account: Account;
    db: Database;
    details: ReturnType<typeof useAccountBalanceDetails>;
    nowMs: number;
    /** Only an asset's fixed yield projects on the chart. */
    projection?: { rate: number | null; maturity: Date | null };
}

// What the sheet shows after a tap: the pair and names frozen then, plus the attempt that owns any completion.
interface PaymentPick {
    attempt: number;
    from: string;
    suggestion: CardPaymentSuggestionView;
    to: string;
}

function AccountDetailLoaded({ account, db }: { account: Account; db: Database }) {
    const nowMs = useNow();
    const details = useAccountBalanceDetails(db, account, nowMs);
    if (isPerson(account) || toAccountKind(account.kind) === "liability") {
        return <DebtDetail account={account} db={db} details={details} nowMs={nowMs} />;
    }
    return (
        <DetailBody
            account={account}
            db={db}
            details={details}
            nowMs={nowMs}
            projection={{ maturity: account.maturityDate ?? null, rate: account.interestRate ?? null }}
            summary={null}
            terms={
                (account.interestRate != null && account.interestRate > 0) || account.maturityDate != null ? (
                    <YieldTerms account={account} balance={details.balance.total} nowMs={nowMs} />
                ) : null
            }
            toolbar={<AccountToolbar account={account} />}
        />
    );
}

function AccountToolbar({ account }: { account: Account }) {
    const router = useRouter();
    const t = useTranslation();
    const edit: ToolbarButtonAction = {
        icon: "pencil",
        id: "edit",
        label: t("accounts.a11y.edit"),
        onPress: () =>
            router.push({
                params: { accountId: account.id },
                pathname: "/accounts/[accountId]/edit",
            }),
    };
    const add: ToolbarButtonAction = {
        icon: "plus",
        id: "add",
        label: t("accounts.a11y.addEntry"),
        onPress: () => router.push({ params: { accountId: account.id }, pathname: "/transactions/create" }),
    };
    return (
        <>
            <ScreenChrome>
                <Stack.Toolbar placement="right">
                    <Stack.Toolbar.Button accessibilityLabel={edit.label} onPress={edit.onPress}>
                        <Stack.Toolbar.Icon {...toolbarIcon("more")} />
                    </Stack.Toolbar.Button>
                    <Stack.Toolbar.Button accessibilityLabel={add.label} onPress={add.onPress}>
                        <Stack.Toolbar.Icon {...toolbarIcon("add")} />
                    </Stack.Toolbar.Button>
                </Stack.Toolbar>
            </ScreenChrome>
            <DetailActions actions={[edit, add]} />
        </>
    );
}

function DebtDetail({ account, db, details, nowMs }: DetailProps) {
    const { balance, cells, rates } = details;
    const payoff = useAccountPayoff(db, account, balance, cells, rates, nowMs);
    const plan = usePayoffPlan(db, account, balance, payoff);
    return (
        <>
            <DetailBody
                account={account}
                db={db}
                details={details}
                nowMs={nowMs}
                summary={
                    plan.live && payoff ? (
                        <PayoffSummary currency={account.currency} line={payoff} onPress={plan.open} />
                    ) : null
                }
                terms={<DebtTerms account={account} balance={balance.total} exact={balance.exact} line={payoff} />}
                toolbar={
                    isPerson(account) ? (
                        <PersonToolbar account={account} balance={balance} db={db} payoff={payoff} plan={plan} />
                    ) : (
                        <LiabilityToolbar account={account} db={db} plan={plan} />
                    )
                }
            />
            <GoalTargetSheet {...plan.sheet} />
        </>
    );
}

function DetailBody({
    account,
    db,
    details: { balance, cells, cleared, rates, rows: balanceRows },
    nowMs,
    projection,
    summary,
    terms,
    toolbar,
}: DetailProps & { summary: ReactNode; terms: ReactNode; toolbar: ReactNode }) {
    const router = useRouter();
    const t = useTranslation();
    const paddingHorizontal = useReadableGutter(20);
    const inDetailPane = useInDetailPane();
    const colors = useColors();
    const { language } = useLanguage();
    const { showCents } = useDisplaySettings().state;
    const accounts = useAccounts(db);
    const transactionRows = useAccountTransactions(db, account.id).map(paidFromAccount);
    const transferRows = useAccountTransfers(db, account.id);
    const person = isPerson(account);
    const liability = toAccountKind(account.kind) === "liability";
    const outsideRows = useOutsidePaymentRows(db, liability ? account : null, t("installments.paidOutside"));
    const { pendingId, requestDelete } = useDeferredDelete("row");
    const checkSheetRef = useRef<BottomSheetModal>(null);
    const cardDetailsRef = useRef<BottomSheetModal>(null);
    const balanceSheetRef = useRef<BottomSheetModal>(null);
    const paymentSheetRef = useRef<BottomSheetModal>(null);
    const [balanceSignIn, setBalanceSignIn] = useState<LinkedBankAccount | null>(null);
    const moveRows = useOutsideMoveRows(db, account, t("debts.field.outside"));
    const liveMoves = moveRows.filter((row) => row.id !== pendingId);
    const pendingPurchase = usePendingPurchaseRows(db, useDeferredDelete("purchase").pendingId);
    const bankOverview = useBankOverview();
    const cardPayments = useCardPayments(!person && bankEntryShown(bankOverview, BANKING_READY), nowMs);
    const payment = paymentSuggestionFor(cardPayments, account.id);
    const paymentFrom =
        payment === null ? null : (accounts.find((row) => row.id === payment.outflow.accountId) ?? null);
    const [paymentPick, setPaymentPick] = useState<PaymentPick | null>(null);
    const [paymentBusy, setPaymentBusy] = useState(false);
    const [paymentChanged, setPaymentChanged] = useState(false);
    // Both refs outlive a closed sheet: an attempt still running blocks a second one, and its completion cannot
    // dismiss a sheet opened after it.
    const paymentAttempt = useRef(0);
    const paymentInFlight = useRef(false);
    const paymentRequest = useRef<number | null>(null);
    const haptics = useHaptics();
    const setUncleared = useAtomCommand(setUnclearedCommand);

    const closePayment = () => {
        paymentAttempt.current += 1;
        setPaymentChanged(false);
        paymentSheetRef.current?.dismiss();
    };

    const openPayment = () => {
        if (payment === null || paymentFrom === null) {
            return;
        }
        paymentAttempt.current += 1;
        setPaymentPick({
            attempt: paymentAttempt.current,
            from: paymentFrom.name,
            suggestion: payment,
            to: account.name,
        });
        setPaymentChanged(false);
        paymentSheetRef.current?.present();
    };

    const paymentIsCurrent = (attempt: number | null) => attempt !== null && attempt === paymentAttempt.current;

    const paymentFailed = (cause: Cause.Cause<unknown>) => {
        console.error("Failed to convert the card payment", Cause.squash(cause));
        if (!paymentIsCurrent(paymentRequest.current)) {
            return;
        }
        haptics("error");
        notifyFailure({ title: t("accounts.error.saveFailed") });
    };

    const settlePayment = () => {
        paymentInFlight.current = false;
        paymentRequest.current = null;
        setPaymentBusy(false);
    };

    const confirmPayment = useAtomAction(confirmCardPaymentCommand, {
        onFailure: paymentFailed,
        onSettled: settlePayment,
        onSuccess: (result) => {
            if (!paymentIsCurrent(paymentRequest.current)) {
                return;
            }
            if (result.kind === "done") {
                haptics("success");
                closePayment();
                return;
            }
            haptics("error");
            setPaymentChanged(true);
        },
    });

    const dismissPayment = useAtomAction(dismissCardPaymentCommand, {
        onFailure: paymentFailed,
        onSettled: settlePayment,
        onSuccess: (saved) => {
            if (!paymentIsCurrent(paymentRequest.current)) {
                return;
            }
            if (saved) {
                haptics("success");
                closePayment();
                return;
            }
            haptics("error");
            setPaymentChanged(true);
        },
    });

    const runPayment = (command: "confirm" | "dismiss") => {
        const pick = paymentPick;
        if (pick === null || paymentInFlight.current) {
            return;
        }
        paymentInFlight.current = true;
        paymentRequest.current = pick.attempt;
        setPaymentBusy(true);
        const ids = { inflowId: pick.suggestion.inflow.localId, outflowId: pick.suggestion.outflow.localId };
        if (command === "confirm") {
            // The sheet keeps the values it showed, so a leg corrected since opening is refused instead of converted.
            const shown = {
                inflowAmount: pick.suggestion.inflow.amount,
                inflowDate: pick.suggestion.inflow.date,
                outflowAmount: pick.suggestion.outflow.amount,
                outflowDate: pick.suggestion.outflow.date,
            };
            confirmPayment({ ...ids, ...shown });
            return;
        }
        dismissPayment(ids);
    };

    const syncedThrough = useMeta(db, "syncCursor");
    const linked = linkedBankForAccount(
        bankOverview.kind === "ready" ? bankOverview.overview.accounts : [],
        account.id
    );
    const bankGap =
        linked === null
            ? null
            : bankBalanceGap({
                  bank: linked.account.balance,
                  currency: account.currency,
                  filedSeq: linked.account.filedSeq,
                  linkedCount: linked.count,
                  pendingIds: linked.account.pendingIds,
                  rows: balanceRows,
                  syncedThrough,
                  total: balance.total,
                  transactionsAsOf: linked.account.transactionsAsOf,
                  transferLegs: linked.account.transferLegs,
                  transferLegsComplete: linked.account.transferLegsComplete,
              });
    const bankSays =
        linked?.account.balance != null && bankGap !== null
            ? { asOf: linked.account.balance.asOf, institution: linked.account.institution }
            : null;
    const relink = balanceSignInFor(bankOverview, account.id, nowMs);
    const rows = mergeByRecency(
        mergeByRecency(
            mergeByRecency(
                transactionRows,
                transferRows.filter((transfer) => transfer.share?.entryId !== pendingId)
            ),
            outsideRows
        ),
        liveMoves
    ).filter((row) => !pendingPurchase.has(row.id));
    // A check written but not posted, up to today like the balance: grouped top, never doubled into its dated section.
    const unclearedIds = new Set(
        transactionRows
            .filter(
                (row) =>
                    !person &&
                    row.uncleared &&
                    row.feeForId == null &&
                    row.transferId == null &&
                    row.date.getTime() <= nowMs &&
                    !pendingPurchase.has(row.id)
            )
            .map((row) => row.id)
    );
    const inUncleared = (row: (typeof rows)[number]) =>
        unclearedIds.has(row.id) || (row.feeForId != null && unclearedIds.has(row.feeForId));
    const unclearedRows = rows.filter(inUncleared);
    const datedSections = groupByDay(
        rows.filter((row) => !inUncleared(row)),
        account.currency,
        rates
    );
    const unclearedTotals = currencyTotals(unclearedRows, account.currency, rates);
    const sections =
        unclearedRows.length === 0
            ? datedSections
            : [
                  {
                      data: foldFees(valueRows(unclearedRows, account.currency, rates)),
                      day: new Date(nowMs),
                      key: "uncleared",
                      total: unclearedTotals.reduce((sum, bucket) => sum + bucket.amount, 0),
                      totals: unclearedTotals,
                  } satisfies (typeof datedSections)[number],
                  ...datedSections,
              ];
    const transferIds = new Set(transferRows.map((transfer) => transfer.id));
    const shareEntryIds = new Map(
        transferRows.flatMap((transfer) =>
            transfer.share === null ? [] : [[transfer.id, transfer.share.entryId] as const]
        )
    );
    // A transfer id is not a transaction id: `/transactions/[id]` finds nothing behind it.
    const outsidePlans = new Map(outsideRows.map((row) => [row.id, row.planId]));
    const moveById = new Map(liveMoves.map((row) => [row.id, row]));
    const openRow = (rowId: string) => {
        const shareEntryId = shareEntryIds.get(rowId);
        if (shareEntryId !== undefined) {
            router.push(`/transactions/${shareEntryId}`);
            return;
        }
        const move = moveById.get(rowId);
        if (move !== undefined) {
            const amount = `${move.sign ?? ""}${formatAmount(move.amount, move.currency, showCents, language)}`;
            Alert.alert(move.adjustment ? t("accounts.check.note") : move.note, amount, [
                { style: "cancel", text: t("common.cancel") },
                { onPress: () => requestDelete(rowId), style: "destructive", text: t("common.delete") },
            ]);
            return;
        }
        const planId = outsidePlans.get(rowId);
        if (planId === undefined) {
            router.push(transferIds.has(rowId) ? `/transactions/transfers/${rowId}` : `/transactions/${rowId}`);
        } else {
            router.push({ params: { planId }, pathname: "/installments/[planId]" });
        }
    };

    const clearEntry = async (entry: TransactionWithCategory) => {
        const result = await setUncleared({ db, id: entry.id, uncleared: false });
        if (!AsyncResult.isSuccess(result)) {
            haptics("error");
            notifyFailure({ title: t("accounts.error.saveFailed") });
            return;
        }
        // A second tap before the list refreshed finds it already cleared: one toast, one Undo.
        if (!result.value) {
            return;
        }
        haptics("success");
        notifyUndoable({
            actionLabel: t("common.undo"),
            duration: UNDO_WINDOW_MS,
            kind: "cleared",
            onActionPress: () => {
                void setUncleared({ db, id: entry.id, uncleared: true }).then((undo) => {
                    if (!AsyncResult.isSuccess(undo)) {
                        notifyFailure({ title: t("accounts.error.saveFailed") });
                    }
                });
            },
            title: t("accounts.detail.clearedToast", { name: entry.note || (entry.categoryName ?? "") }),
        });
    };

    const startedAt = t("accounts.detail.startedAt", {
        amount: formatSignedAmount(account.initialBalance, account.currency, showCents, language),
        month: `${monthAbbrevTitle(account.initialBalanceDate, language)} ${account.initialBalanceDate.getFullYear()}`,
    });
    let accountLine = <Text className="font-sans-medium text-muted text-subtitle">{startedAt}</Text>;
    if (liability && hasCardLines(account)) {
        accountLine = (
            <CardLines account={account} balance={balance.total} cells={cells} db={db} nowMs={nowMs} rates={rates} />
        );
    } else if (needsCardDetails(account)) {
        accountLine = <AddCardDetailsLine onPress={() => cardDetailsRef.current?.present()} />;
    }

    return (
        <>
            <ScreenChrome>
                <ScreenHeader title={account.name} />
                <Stack.Screen.BackButton displayMode="minimal" />
            </ScreenChrome>
            {/* The pane has no header of its own, so its actions ride at the top of the scrolling content. */}
            {inDetailPane ? null : toolbar}
            <SectionList
                className="bg-background"
                contentContainerStyle={{
                    flexGrow: 1,
                    paddingBottom: 40,
                    paddingHorizontal,
                }}
                contentInsetAdjustmentBehavior="automatic"
                keyExtractor={(item) => item.id}
                ListEmptyComponent={
                    <EmptyState
                        body={t(person ? "debts.person.empty" : "accounts.detail.empty")}
                        className="pt-4"
                        mark={<DetailMark />}
                        tier="inFlow"
                    />
                }
                ListHeaderComponent={
                    <>
                        {inDetailPane ? toolbar : null}
                        {person ? (
                            <PersonHero
                                account={account}
                                balance={balance.total}
                                plan={summary}
                                showCents={showCents}
                                terms={terms}
                            />
                        ) : (
                            <View className="items-center gap-1 pt-6 pb-4">
                                <View className="flex-row items-center gap-2">
                                    <HeroNumber
                                        amount={balance.total}
                                        code={account.currency}
                                        showCents={showCents}
                                        sign={balance.total < 0 ? "-" : ""}
                                    />
                                    {balance.exact ? null : (
                                        <View className="border-border rounded-[3px] border px-[3px]">
                                            <MonoLabel className="text-subtle">{`${account.currency}?`}</MonoLabel>
                                        </View>
                                    )}
                                </View>
                                {unclearedIds.size === 0 ? null : (
                                    <Text className="font-sans-medium text-muted text-subtitle">
                                        {t("accounts.detail.cleared", {
                                            amount: formatSignedAmount(cleared, account.currency, showCents, language),
                                            count: unclearedIds.size,
                                        })}
                                    </Text>
                                )}
                                {terms}
                                {accountLine}
                                {summary}
                                <View className="w-full pt-3">
                                    <CheckBalanceCard
                                        account={account}
                                        bank={bankSays}
                                        gap={bankGap}
                                        nowMs={nowMs}
                                        onCheck={() => checkSheetRef.current?.present()}
                                    />
                                    {payment === null || paymentFrom === null ? null : (
                                        <View className="pt-2">
                                            <CardPaymentCard
                                                amount={payment.inflow.amount}
                                                currency={payment.currency}
                                                date={payment.outflow.date}
                                                from={paymentFrom.name}
                                                onPress={openPayment}
                                            />
                                        </View>
                                    )}
                                    {relink !== null && BANKING_READY ? (
                                        <Pressable
                                            accessibilityRole="button"
                                            className="flex-row items-center justify-center gap-1 pt-2.5 active:opacity-60"
                                            hitSlop={8}
                                            onPress={() => {
                                                setBalanceSignIn(relink);
                                                balanceSheetRef.current?.present();
                                            }}
                                        >
                                            <Text className="font-sans-semibold text-subtitle text-tint">
                                                {t("accounts.bank.showBalance", { bank: relink.institution })}
                                            </Text>
                                            <Text className="text-muted text-subtitle">
                                                {t("accounts.bank.signIn")}
                                            </Text>
                                            <HugeiconsIcon
                                                color={colors.tint}
                                                icon={ArrowRight01Icon}
                                                size={14}
                                                strokeWidth={2}
                                            />
                                        </Pressable>
                                    ) : null}
                                </View>
                                <AccountBalanceChart
                                    account={account}
                                    cells={cells}
                                    projection={projection}
                                    rates={rates}
                                    showCents={showCents}
                                />
                                <YieldEntryRow account={account} balance={balance.total} nowMs={nowMs} />
                                {liability ? <InstallmentSections account={account} db={db} nowMs={nowMs} /> : null}
                            </View>
                        )}
                    </>
                }
                recycleItems={false}
                renderItem={({ item, section }) => {
                    const move = moveById.get(item.id);
                    return move?.adjustment ? (
                        <CheckMarker move={move} onPress={openRow} />
                    ) : (
                        <TransactionRow
                            currency={account.currency}
                            onPress={openRow}
                            rates={rates}
                            transaction={item}
                            trailing={
                                section.key === "uncleared" ? (
                                    <ClearButton
                                        label={t("transaction.uncleared.markCleared")}
                                        onPress={() => {
                                            void clearEntry(item);
                                        }}
                                    />
                                ) : undefined
                            }
                        />
                    );
                }}
                renderSectionHeader={({ section }) =>
                    section.key === "uncleared" ? (
                        <DaySectionHeader first label={t("accounts.detail.uncleared")} section={section} />
                    ) : (
                        <DaySectionHeader first={sections[0] === section} section={section} />
                    )
                }
                sections={sections}
                stickySectionHeadersEnabled={false}
            />
            {person ? null : (
                <>
                    <CheckBalanceSheet
                        account={account}
                        balance={balance.total}
                        onClose={() => checkSheetRef.current?.dismiss()}
                        ref={checkSheetRef}
                    />
                    <BankBalanceSheet
                        account={balanceSignIn}
                        onClose={() => balanceSheetRef.current?.dismiss()}
                        ref={balanceSheetRef}
                    />
                    <CardPaymentSheet
                        busy={paymentBusy}
                        changed={paymentChanged}
                        from={paymentPick?.from ?? ""}
                        onClose={closePayment}
                        onConfirm={() => runPayment("confirm")}
                        onDismiss={() => runPayment("dismiss")}
                        ref={paymentSheetRef}
                        suggestion={paymentPick?.suggestion ?? null}
                        to={paymentPick?.to ?? ""}
                    />
                </>
            )}
            {liability ? (
                <CardDetailsSheet
                    account={account}
                    onClose={() => cardDetailsRef.current?.dismiss()}
                    ref={cardDetailsRef}
                />
            ) : null}
        </>
    );
}

const MARK_TILE = 26;

function ClearButton({ label, onPress }: { label: string; onPress: () => void }) {
    const colors = useColors();
    return (
        <Pressable
            accessibilityLabel={label}
            accessibilityRole="button"
            className="items-center justify-center"
            hitSlop={8}
            onPress={onPress}
        >
            <HugeiconsIcon color={colors.muted} icon={CircleIcon} size={22} strokeWidth={1.5} />
        </Pressable>
    );
}

function DetailMark() {
    return (
        <View className="flex-row items-center" style={{ gap: 9 }}>
            <Tile opacity={1} size={MARK_TILE} />
            <Tile opacity={0.5} size={MARK_TILE} />
        </View>
    );
}

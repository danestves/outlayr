import { useRouter } from "expo-router";
import { View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";

import { DayTotal } from "@/components/amount-text";
import { EmptyState, useMark } from "@/components/empty-state";
import { LinkRow, SettingsSection, ToggleRow } from "@/components/list/list-row";
import { MonoLabel } from "@/components/mono-label";
import { SettingsScreen } from "@/components/settings/settings-screen";
import { cn } from "@/components/tw";
import { useAppSettings, useDisplaySettings } from "@/contexts/display-settings-context";
import { useDatabase } from "@/contexts/local-data-context";
import { useOpenAccounts } from "@/data/accounts";
import { goesWithPendingDelete } from "@/data/card-fees-core";
import type { DuePayment } from "@/data/due-payments";
import { useUpcomingTransactions } from "@/data/log-filtered";
import { usePaymentDues } from "@/data/payment-dues";
import { usePurchaseIdentities } from "@/data/purchase-identities";
import { useSubscriptionSuggestions } from "@/data/subscription-suggestions";
import { monthDueTotals, transactionsWithoutDues } from "@/data/upcoming-merge";
import { useDeferredDelete } from "@/data/use-deferred-delete";
import { useNow } from "@/data/use-now";
import { useValuation } from "@/data/use-valuation";
import { monthLongTitle } from "@/domain/dates";
import { clampTimeOfDay, formatTimeOfDay, paymentAlertsOn, reminderTime } from "@/domain/reminder";
import { useAccessibilityTextSize } from "@/hooks/use-accessibility-text-size";
import { useLanguage, useTranslation } from "@/i18n/context";
import { useTransactionRowActions } from "@/lib/use-transaction-row-actions";
import { UpcomingList } from "@/screens/log/components/log-upcoming";
import { useEntryAuthors } from "@/screens/log/use-entry-authors";
import { SubscriptionSuggestions } from "@/screens/settings/subscription-suggestions";
import { setBoolSettingCommand } from "@/state/settings-commands";
import { setPaymentAlertsCommand } from "@/state/surfaces-commands";
import { useAtomAction } from "@/state/use-atom-action";
import { MARK_CEILING } from "@/theme/empty-state-ink";
import { useColors } from "@/theme/use-colors";

const TIMELINE_W = MARK_CEILING.insetRow;
const TIMELINE_H = 20;

function TimelineStops() {
    const ink = useMark();
    const colors = useColors();
    const mid = TIMELINE_H / 2;
    const today = TIMELINE_W * 0.5;

    return (
        <Svg height={TIMELINE_H} viewBox={`0 0 ${TIMELINE_W} ${TIMELINE_H}`} width={TIMELINE_W}>
            <Path d={`M1 ${mid} H${today}`} stroke={colors.foreground} strokeLinecap="round" strokeWidth={1.5} />
            <Circle cx={6} cy={mid} fill={ink.fill} r={2} />
            <Circle cx={12} cy={mid} fill={ink.fill} r={2} />
            <Path d={`M${today} ${mid} H${TIMELINE_W - 1}`} stroke={ink.edge} strokeDasharray="3 3" strokeWidth={1.5} />
            <Path
                d={`M${today} ${mid - 5} V${mid + 5}`}
                stroke={colors.foreground}
                strokeLinecap="round"
                strokeWidth={1.5}
            />
        </Svg>
    );
}

export function Upcoming() {
    const db = useDatabase();
    const setBoolSetting = useAtomAction(setBoolSettingCommand);
    const setPaymentAlerts = useAtomAction(setPaymentAlertsCommand);
    const router = useRouter();
    const t = useTranslation();
    const { language } = useLanguage();
    const { state: settings } = useAppSettings();
    const { showCents, use24Hour } = useDisplaySettings().state;
    const largeText = useAccessibilityTextSize();
    const { displayCurrency: currency, rates } = useValuation(db);
    const showUpcoming = settings.get("showUpcoming");
    const showSoon = settings.get("showUpcomingSoon");
    const nowMs = useNow();
    const scheduled = useUpcomingTransactions(db, nowMs, false);
    const dues = usePaymentDues(db, nowMs);
    const suggestions = useSubscriptionSuggestions(db, nowMs);
    const { pendingId, requestDelete } = useDeferredDelete("row");
    const { pendingId: pendingAccountId } = useDeferredDelete("account");
    const openRowActions = useTransactionRowActions(nowMs, requestDelete);
    // A row waiting on the undo toast is already gone as far as the figures go,
    // or the monthly cost keeps charging for a subscription the user just deleted.
    const upcoming = scheduled.rows.filter((row) => !goesWithPendingDelete(row, pendingId));
    const accounts = useOpenAccounts(db).filter((account) => account.id !== pendingAccountId);
    const purchaseIdentities = usePurchaseIdentities(db);
    const { authorOf } = useEntryAuthors(upcoming);
    const totals = monthDueTotals(upcoming, dues, new Date(nowMs), currency, rates);
    const hasTotal = totals.some((bucket) => bucket.transactionCount > 0);
    const hasEntries = upcoming.length > 0 || dues.length > 0;
    const alertsOn = paymentAlertsOn({
        installmentReminders: settings.get("installmentReminders"),
        paymentAlerts: settings.get("paymentAlerts"),
        subscriptionReminders: settings.get("subscriptionReminders"),
    });
    const subscriptionOnly = settings.get("subscriptionReminders") && !settings.get("installmentReminders");
    const installmentOnly = settings.get("installmentReminders") && !settings.get("subscriptionReminders");
    let detail: string | undefined;
    if (!alertsOn && subscriptionOnly) {
        detail = t("settings.upcoming.alertOnlySubscriptions");
    } else if (!alertsOn && installmentOnly) {
        detail = t("settings.upcoming.alertOnlyInstallments");
    }
    const custom = clampTimeOfDay(settings.get("notificationHour"), settings.get("notificationMinute"));
    const time = reminderTime(settings.get("notificationOption"), custom);

    const openDue = (due: DuePayment) => {
        if (due.kind === "cuota") {
            router.push({ params: { planId: due.planId }, pathname: "/installments/[planId]" });
            return;
        }
        router.push({ params: { accountId: due.accountId }, pathname: "/accounts/[accountId]" });
    };

    return (
        <SettingsScreen>
            <SettingsSection>
                <ToggleRow
                    detail={detail}
                    icon="Bell"
                    onValueChange={(next) => {
                        setPaymentAlerts({ db, next });
                    }}
                    title={t("settings.upcoming.alertToggle")}
                    value={alertsOn}
                />
                {alertsOn ? (
                    <LinkRow
                        icon="CalendarClock"
                        onPress={() => router.push("/settings/notifications")}
                        title={t("settings.notifications.whenSection")}
                        value={t("settings.upcoming.alertWhen", {
                            time: formatTimeOfDay(time, use24Hour, language),
                        })}
                    />
                ) : null}
            </SettingsSection>

            {hasEntries ? (
                <View className="pt-2.5">
                    {hasTotal ? (
                        <View
                            className={cn(
                                "flex-row items-baseline justify-between gap-2 pb-4",
                                largeText && "flex-wrap"
                            )}
                        >
                            <MonoLabel>
                                {t("settings.upcoming.toPay", { month: monthLongTitle(new Date(nowMs), language) })}
                            </MonoLabel>
                            <DayTotal showCents={showCents} sizeClass="text-body" totals={totals} />
                        </View>
                    ) : null}
                    <UpcomingList
                        accounts={accounts}
                        authorOf={authorOf}
                        currency={currency}
                        dues={dues}
                        menuItems={(transaction) => openRowActions(transaction, true)}
                        nowMs={nowMs}
                        onPress={(id) => router.push(`/transactions/${id}`)}
                        onPressDue={openDue}
                        purchaseIdentities={purchaseIdentities}
                        rates={rates}
                        transactions={transactionsWithoutDues(upcoming, dues)}
                    />
                </View>
            ) : (
                <View className="pt-4">
                    <EmptyState body={t("settings.upcoming.empty")} mark={<TimelineStops />} tier="insetRow" />
                </View>
            )}

            {/* Below the list, so the total stays attached to what it counts. */}
            <SubscriptionSuggestions currency={currency} showCents={showCents} suggestions={suggestions} />

            <SettingsSection footer={t("settings.upcoming.footer")} title={t("settings.upcoming.section")}>
                <ToggleRow
                    icon="Sunrise"
                    onValueChange={(next) => {
                        setBoolSetting({ db, key: "showUpcoming", value: next });
                        if (!next) {
                            setBoolSetting({ db, key: "showUpcomingSoon", value: false });
                        }
                    }}
                    title={t("settings.upcoming.displayOnLog")}
                    value={showUpcoming}
                />
                <ToggleRow
                    icon="CalendarClock"
                    onValueChange={(next) => {
                        setBoolSetting({ db, key: "showUpcomingSoon", value: next });
                    }}
                    title={t("settings.upcoming.limitToSoon")}
                    value={showSoon}
                />
            </SettingsSection>
        </SettingsScreen>
    );
}

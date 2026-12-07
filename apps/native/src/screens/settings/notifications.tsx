import * as Cause from "effect/Cause";
import { useState } from "react";
import { Alert, Platform } from "react-native";

import { ChoiceRow, SettingsSection, ToggleRow } from "@/components/list/list-row";
import { ReminderTimeRow } from "@/components/settings/reminder-time-row";
import { SettingsScreen } from "@/components/settings/settings-screen";
import { useAppSettings, useDisplaySettings } from "@/contexts/display-settings-context";
import { useDatabase } from "@/contexts/local-data-context";
import {
    clampTimeOfDay,
    formatTimeOfDay,
    REMINDER_CUSTOM,
    REMINDER_EVENING,
    REMINDER_MORNING,
    reminderTime,
} from "@/domain/reminder";
import type { TimeOfDay } from "@/domain/reminder";
import { useBankEntry } from "@/hooks/use-bank-overview";
import type { TranslationKey } from "@/i18n/catalog";
import { useLanguage, useTranslation } from "@/i18n/context";
import { translateNow } from "@/i18n/runtime";
import { budgetAlertsOn } from "@/lib/budget-push";
import { useCloudAccount } from "@/lib/convex";
import { openNotificationSettings } from "@/lib/reminders";
import { reviewAlertsOn } from "@/lib/review-push";
import { SILENT } from "@/state/atom-command";
import { setNumberSettingCommand } from "@/state/settings-commands";
import {
    setBudgetAlertsCommand,
    setReminderTimeCommand,
    setRemindersCommand,
    setReviewAlertsCommand,
} from "@/state/settings-flow-commands";
import { setDueRemindersCommand } from "@/state/surfaces-commands";
import { useAtomAction } from "@/state/use-atom-action";

const OPTIONS = [
    {
        detail: "settings.notifications.morningDetail",
        label: "settings.notifications.morning",
        value: REMINDER_MORNING,
    },
    {
        detail: "settings.notifications.eveningDetail",
        label: "settings.notifications.evening",
        value: REMINDER_EVENING,
    },
    { label: "settings.notifications.custom", value: REMINDER_CUSTOM },
] as const satisfies readonly {
    value: number;
    label: TranslationKey;
    detail?: TranslationKey;
}[];

function reportReminderFailure(cause: Cause.Cause<unknown>): void {
    console.error("Reminder update failed", Cause.squash(cause));
}

function showDeniedAlert(): void {
    Alert.alert(translateNow("settings.notifications.deniedTitle"), translateNow("settings.notifications.deniedBody"), [
        {
            style: "cancel",
            text: translateNow("settings.notifications.notNow"),
        },
        {
            onPress: openNotificationSettings,
            text: translateNow("settings.notifications.openSettings"),
        },
    ]);
}

export function Notifications() {
    const db = useDatabase();
    const [reviewAlerts, setReviewAlertsValue] = useState(reviewAlertsOn);
    const [budgetAlerts, setBudgetAlertsValue] = useState(budgetAlertsOn);
    const setReminders = useAtomAction(setRemindersCommand, { onFailure: reportReminderFailure }, SILENT);
    const setNumber = useAtomAction(setNumberSettingCommand, { onFailure: reportReminderFailure }, SILENT);
    const setTime = useAtomAction(setReminderTimeCommand, { onFailure: reportReminderFailure }, SILENT);
    const setDueReminders = useAtomAction(setDueRemindersCommand, { onFailure: reportReminderFailure }, SILENT);
    // Settled, the install preference is the truth: a refused permission leaves it where it was.
    const setReviewAlerts = useAtomAction(
        setReviewAlertsCommand,
        {
            onFailure: reportReminderFailure,
            onSuccess: () => setReviewAlertsValue(reviewAlertsOn()),
        },
        SILENT
    );
    const setBudgetAlerts = useAtomAction(
        setBudgetAlertsCommand,
        {
            onFailure: reportReminderFailure,
            onSuccess: () => setBudgetAlertsValue(budgetAlertsOn()),
        },
        SILENT
    );

    const t = useTranslation();
    const { language } = useLanguage();
    const { use24Hour } = useDisplaySettings().state;
    const { state: settings } = useAppSettings();
    const bank = useBankEntry();
    const cloudAccount = useCloudAccount();
    const enabled = settings.get("showNotifications");
    const subscriptionsEnabled = settings.get("subscriptionReminders");
    const installmentsEnabled = settings.get("installmentReminders");
    const weeklyEnabled = settings.get("weeklyRecap");
    const option = settings.get("notificationOption");
    const custom = clampTimeOfDay(settings.get("notificationHour"), settings.get("notificationMinute"));
    const scheduled = reminderTime(option, custom);
    const showReviewAlerts = Platform.OS === "ios" && bank.shown && bank.accounts > 0;
    const showBudgetAlerts = Platform.OS === "ios" && cloudAccount;
    // Every reminder that arms at this time reads it: daily, weekly, subscriptions and installments.
    const usesTime = enabled || weeklyEnabled || subscriptionsEnabled || installmentsEnabled;

    const chooseOption = (next: number) => setNumber({ db, key: "notificationOption", value: next });

    const chooseTime = ({ hour, minute }: TimeOfDay) => setTime({ db, hour, minute });

    return (
        <SettingsScreen>
            <SettingsSection footer={t("settings.notifications.footer")} title={t("settings.notifications.section")}>
                <ToggleRow
                    icon="Notification03"
                    onValueChange={(next) => setReminders({ db, next, onDenied: showDeniedAlert })}
                    title={t("settings.notifications.toggle")}
                    value={enabled}
                />
            </SettingsSection>

            {usesTime ? (
                <SettingsSection
                    footer={t("settings.notifications.nextAt", {
                        time: formatTimeOfDay(scheduled, use24Hour, language),
                    })}
                    title={t("settings.notifications.whenSection")}
                >
                    {OPTIONS.map((choice) => (
                        <ChoiceRow
                            detail={
                                "detail" in choice
                                    ? t(choice.detail, {
                                          time: formatTimeOfDay(
                                              reminderTime(choice.value, custom),
                                              use24Hour,
                                              language
                                          ),
                                      })
                                    : undefined
                            }
                            key={choice.value}
                            label={t(choice.label)}
                            onPress={() => chooseOption(choice.value)}
                            selected={option === choice.value}
                        />
                    ))}
                    {option === REMINDER_CUSTOM ? <ReminderTimeRow onChange={chooseTime} value={custom} /> : null}
                </SettingsSection>
            ) : null}

            <SettingsSection
                footer={t("settings.notifications.weeklyFooter")}
                title={t("settings.notifications.weeklySection")}
            >
                <ToggleRow
                    icon="Calendar03"
                    onValueChange={(next) => {
                        setDueReminders({ db, key: "weeklyRecap", next });
                    }}
                    title={t("settings.notifications.weeklyToggle")}
                    value={weeklyEnabled}
                />
            </SettingsSection>

            <SettingsSection
                footer={t("settings.notifications.subscriptionFooter")}
                title={t("settings.notifications.subscriptionSection")}
            >
                <ToggleRow
                    icon="CalendarClock"
                    onValueChange={(next) => {
                        setDueReminders({ db, key: "subscriptionReminders", next });
                    }}
                    title={t("settings.notifications.subscriptionToggle")}
                    value={subscriptionsEnabled}
                />
            </SettingsSection>

            <SettingsSection
                footer={t("settings.notifications.installmentFooter")}
                title={t("settings.notifications.installmentSection")}
            >
                <ToggleRow
                    icon="CreditCard"
                    onValueChange={(next) => {
                        setDueReminders({ db, key: "installmentReminders", next });
                    }}
                    title={t("settings.notifications.installmentToggle")}
                    value={installmentsEnabled}
                />
            </SettingsSection>

            {showBudgetAlerts ? (
                <SettingsSection footer={t("settings.notifications.budgetFooter")}>
                    <ToggleRow
                        icon="ChartBarIncreasing"
                        onValueChange={(next) => {
                            setBudgetAlertsValue(next);
                            setBudgetAlerts({ db, next, onDenied: showDeniedAlert });
                        }}
                        title={t("settings.notifications.budgetToggle")}
                        value={budgetAlerts}
                    />
                </SettingsSection>
            ) : null}

            {showReviewAlerts ? (
                <SettingsSection footer={t("settings.notifications.reviewFooter")}>
                    <ToggleRow
                        icon="Bank"
                        onValueChange={(next) => {
                            setReviewAlertsValue(next);
                            setReviewAlerts({ db, next, onDenied: showDeniedAlert });
                        }}
                        title={t("settings.notifications.reviewToggle")}
                        value={reviewAlerts}
                    />
                </SettingsSection>
            ) : null}
        </SettingsScreen>
    );
}

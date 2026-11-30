import Tick02Icon from "@hugeicons-pro/core-stroke-rounded/Tick02Icon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import { toAccountKind } from "@outlayr/money/account-kind";
import * as Cause from "effect/Cause";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { Text } from "@/components/text";
import { useDisplaySettings } from "@/contexts/display-settings-context";
import { useDatabase } from "@/contexts/local-data-context";
import type { Account } from "@/data/accounts-core";
import { formatSignedAmount } from "@/domain/account-display";
import { checkedAge } from "@/domain/balance-check";
import type { BankBalanceGap } from "@/domain/bank-balance";
import { formatSentenceDate, formatTime } from "@/domain/dates";
import { formatAmount } from "@/domain/money";
import { useLanguage, useTranslation } from "@/i18n/context";
import { notifyFailure } from "@/lib/notify";
import { useHaptics } from "@/lib/use-haptics";
import { checkBalanceCommand } from "@/state/accounts-commands";
import { SILENT } from "@/state/atom-command";
import { useAtomAction } from "@/state/use-atom-action";
import { TILE_WASH_OPACITY, withAlpha } from "@/theme/shade";
import { useColors } from "@/theme/use-colors";

import { cardCheckedTitle } from "../checked-wording";

const TILE_SIZE = 32;

interface BankSays {
    asOf: number;
    institution: string;
}

interface CheckBalanceCardProps {
    account: Pick<Account, "checkedAt" | "currency" | "id" | "kind">;
    nowMs: number;
    onCheck: () => void;
    bank?: BankSays | null;
    gap?: BankBalanceGap | null;
}

export function CheckBalanceCard({ account, nowMs, onCheck, bank = null, gap = null }: CheckBalanceCardProps) {
    const t = useTranslation();
    const colors = useColors();
    const { language } = useLanguage();
    const { showCents, use24Hour } = useDisplaySettings().state;
    const { checkedAt, currency } = account;
    const { state } = checkedAge(checkedAt, nowMs);
    let tone = colors.income;
    if (state === "never") {
        tone = colors.muted;
    } else if (state === "stale") {
        tone = colors.tint;
    }
    const tile = (
        <View
            className="items-center justify-center rounded-lg"
            style={{
                backgroundColor: withAlpha(tone, TILE_WASH_OPACITY),
                height: TILE_SIZE,
                width: TILE_SIZE,
            }}
        >
            <HugeiconsIcon color={tone} icon={Tick02Icon} size={18} />
        </View>
    );

    if (bank !== null && gap !== null) {
        const liability = toAccountKind(account.kind) === "liability";
        const when =
            checkedAge(new Date(bank.asOf), nowMs).state === "today"
                ? formatTime(new Date(bank.asOf), use24Hour, language)
                : formatSentenceDate(new Date(bank.asOf), language);
        const figure = formatSignedAmount(gap.bankAmount, currency, showCents, language);
        const difference = formatAmount(Math.abs(gap.difference), currency, showCents, language);
        const more = liability ? gap.difference < 0 : gap.difference > 0;
        const gapCopy = more
            ? ({ owed: "accounts.check.bankMoreOwed", plain: "accounts.check.bankMore" } as const)
            : ({ owed: "accounts.check.bankLessOwed", plain: "accounts.check.bankLess" } as const);
        const differenceKey = liability ? gapCopy.owed : gapCopy.plain;
        return (
            <View className="bg-surface w-full flex-row items-center gap-3 rounded-2xl p-3.5">
                <Pressable
                    accessibilityLabel={t("accounts.check.action")}
                    accessibilityRole="button"
                    className="flex-1 flex-row items-center gap-3 active:opacity-60"
                    onPress={onCheck}
                >
                    {tile}
                    <View className="flex-1">
                        <Text className="text-body text-foreground" numberOfLines={1}>
                            {t("accounts.check.bankSays", { amount: figure, bank: bank.institution })}
                        </Text>
                        <Text className="text-footnote text-muted" numberOfLines={1}>
                            {t(differenceKey, { amount: difference, when })}
                        </Text>
                    </View>
                </Pressable>
                <MatchButton account={account} bank={bank} difference={gap.difference} />
            </View>
        );
    }

    const title = cardCheckedTitle(t, checkedAt, nowMs);
    let matched: string | null = null;
    if (checkedAt !== null) {
        matched =
            state === "today"
                ? t("accounts.check.matched", { time: formatTime(checkedAt, use24Hour, language) })
                : t("accounts.check.matchedOn", { date: formatSentenceDate(checkedAt, language) });
    }

    return (
        <View className="bg-surface w-full flex-row items-center gap-3 rounded-2xl p-3.5">
            {tile}
            <View className="flex-1">
                <Text className="text-body text-foreground" numberOfLines={1}>
                    {title}
                </Text>
                {matched === null ? null : (
                    <Text className="text-footnote text-muted" numberOfLines={1}>
                        {matched}
                    </Text>
                )}
            </View>
            <Pressable
                accessibilityRole="button"
                className="bg-foreground h-9 items-center justify-center rounded-full px-4 active:opacity-70"
                onPress={onCheck}
            >
                <Text className="font-sans-semibold text-background text-subtitle">{t("accounts.check.action")}</Text>
            </Pressable>
        </View>
    );
}

function MatchButton({
    account,
    bank,
    difference,
}: {
    account: Pick<Account, "currency" | "id">;
    bank: BankSays;
    difference: number;
}) {
    const db = useDatabase();
    const t = useTranslation();
    const haptics = useHaptics();
    const [busy, setBusy] = useState(false);
    const match = useAtomAction(
        checkBalanceCommand,
        {
            onFailure: (cause) => {
                console.error("Failed to match the bank balance", Cause.squash(cause));
                haptics("error");
                notifyFailure({ title: t("accounts.error.saveFailed") });
            },
            onSettled: () => setBusy(false),
            onSuccess: () => haptics("success"),
        },
        SILENT
    );
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityState={{ busy, disabled: busy }}
            className="py-1.5 pl-2 active:opacity-60"
            disabled={busy}
            hitSlop={10}
            onPress={() => {
                if (busy) {
                    return;
                }
                setBusy(true);
                match({
                    account,
                    adjustmentAt: new Date(bank.asOf),
                    db,
                    difference,
                    note: t("accounts.check.matchedBank", { bank: bank.institution }),
                });
            }}
        >
            <Text className="font-sans-semibold text-tint text-body">{t("accounts.check.match")}</Text>
        </Pressable>
    );
}

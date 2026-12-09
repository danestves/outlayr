import PencilEdit02Icon from "@hugeicons-pro/core-stroke-rounded/PencilEdit02Icon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import { isPerson } from "@outlayr/money/account-kind";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";

import { Text } from "@/components/text";
import { cn } from "@/components/tw";
import { useDatabase } from "@/contexts/local-data-context";
import { useAccounts } from "@/data/accounts";
import { useGlobalCurrency, useMeta } from "@/data/app-meta";
import { useLoggedTransactions } from "@/data/transactions";
import { useNow } from "@/data/use-now";
import { formatTargetDate } from "@/domain/dates";
import { formatAmount } from "@/domain/money";
import type { MoneyGoal } from "@/domain/money-goal";
import type { TranslationKey } from "@/i18n/catalog";
import { useLanguage, useTranslation } from "@/i18n/context";

export const RECEIPT_SLOT_HEIGHT = 6;
export const DOT_LEADER = "·".repeat(96);

export const GOAL_VALUE: Record<MoneyGoal, TranslationKey> = {
    payDebt: "onboarding.plan.goal.payDebt",
    save: "onboarding.plan.goal.save",
    spendLess: "onboarding.plan.goal.spendLess",
    track: "onboarding.plan.goal.track",
};

export function DashedRule({ ink }: { ink: string }) {
    return <View style={{ borderBottomWidth: 1, borderColor: ink, borderStyle: "dashed", opacity: 0.4 }} />;
}

export function ReceiptHeader({ label }: { label: string }) {
    const nowMs = useNow();
    const { language } = useLanguage();
    return (
        <View className="flex-row flex-wrap items-center justify-between">
            <Text
                accessibilityLabel={label}
                accessibilityRole="header"
                className="text-fr-paper-ink font-mono text-[13px] tracking-wide"
            >
                OUTLAYR
            </Text>
            <Text className="text-fr-paper-ink font-mono text-[13px] uppercase">
                {formatTargetDate(new Date(nowMs), language)}
            </Text>
        </View>
    );
}

export function ReceiptRow({
    accessibilityLabel,
    iconColor,
    label,
    onPress,
    trailing,
    value,
    valueClassName,
}: {
    accessibilityLabel?: string;
    iconColor: string;
    label: string;
    onPress?: () => void;
    /** Drawn in the pitch the plan reserves after the value, where a pencil would sit. */
    trailing?: ReactNode;
    value: string;
    valueClassName?: string;
}) {
    const content = (
        <>
            <Text className="text-fr-paper-ink font-mono text-[13px] uppercase" numberOfLines={1}>
                {label}
            </Text>
            <Text
                className="text-fr-paper-ink flex-1 font-mono text-[13px] opacity-40"
                ellipsizeMode="clip"
                numberOfLines={1}
            >
                {DOT_LEADER}
            </Text>
            <Text
                className={cn("text-fr-paper-ink shrink text-right font-mono text-[13px] uppercase", valueClassName)}
                numberOfLines={2}
            >
                {value}
            </Text>
            {onPress === undefined ? (
                <View className="items-center justify-center" style={{ width: 16 }}>
                    {trailing ?? null}
                </View>
            ) : (
                <HugeiconsIcon color={iconColor} icon={PencilEdit02Icon} size={16} strokeWidth={1.8} />
            )}
        </>
    );
    if (onPress === undefined) {
        return <View className="min-h-10 flex-row items-center gap-1.5">{content}</View>;
    }
    return (
        <Pressable
            accessibilityLabel={accessibilityLabel}
            accessibilityRole="button"
            accessibilityValue={{ text: value }}
            className="min-h-10 flex-row items-center gap-1.5 active:opacity-60"
            onPress={onPress}
        >
            {content}
        </Pressable>
    );
}

/** The cover's quiet line: the plan's mono label and figure, on the ground instead of the paper. */
export function QuietReceiptRow({ label, value }: { label: string; value: string }) {
    return (
        <View className="flex-row items-center gap-1.5 self-center" style={{ maxWidth: "100%", minWidth: 232 }}>
            <Text className="text-fr-muted font-mono text-[13px] uppercase">{label}</Text>
            <Text
                className="text-fr-muted flex-1 font-mono text-[13px] opacity-40"
                ellipsizeMode="clip"
                numberOfLines={1}
            >
                {DOT_LEADER}
            </Text>
            <Text className="text-fr-ink shrink text-right font-mono text-[13px] tabular-nums" numberOfLines={1}>
                {value}
            </Text>
        </View>
    );
}

/** The plan's money line: the first two account names, a count for the rest, and the code. */
export function receiptMoneyValue(names: readonly string[], code: string): string {
    const unique = [...new Set(names)];
    const parts = unique.slice(0, 2);
    if (unique.length > 2) {
        parts.push(`+${unique.length - 2}`);
    }
    return parts.length === 0 ? code : `${parts.join(", ")} · ${code}`;
}

export interface ReceiptLines {
    firstLabel: string | null;
    firstValue: string | null;
    goalValue: string;
    monthValue: string | null;
    moneyValue: string;
}

/**
 * Every value the printed receipt shows, from the saved ledger, so the plan and the live receipt agree.
 * `typed` keeps a month that a currency change zeroed printing as it does on the plan.
 */
export function useReceiptLines({ amount, typed }: { amount: number; typed?: boolean }): ReceiptLines {
    const db = useDatabase();
    const t = useTranslation();
    const { language } = useLanguage();
    const nowMs = useNow();
    const currency = useGlobalCurrency(db);
    const goal = useMeta(db, "moneyGoal");
    const accounts = useAccounts(db).filter((account) => !isPerson(account));
    const logged = useLoggedTransactions(db, nowMs, 1);
    const hasMonth = typed ?? amount > 0;

    const firstEntry = [...logged.head, ...logged.tail].find((row) => !row.income && row.amount !== 0);
    const firstLabel = firstEntry === undefined ? null : (firstEntry.categoryName ?? firstEntry.note);
    const firstValue =
        firstEntry === undefined
            ? null
            : formatAmount(Math.abs(firstEntry.amount), firstEntry.currency ?? currency, true, language);

    return {
        firstLabel,
        firstValue,
        goalValue: t(goal === null ? "onboarding.plan.goal.track" : GOAL_VALUE[goal]),
        monthValue: hasMonth ? formatAmount(amount, currency, amount % 1 !== 0, language) : null,
        moneyValue: receiptMoneyValue(
            accounts.map((account) => account.name),
            currency
        ),
    };
}

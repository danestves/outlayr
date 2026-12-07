import { View } from "react-native";

import { useDisplaySettings } from "@/contexts/display-settings-context";
import type { Account } from "@/data/accounts-core";
import type { DuePayment } from "@/data/due-payments";
import type { PurchaseIdentity } from "@/data/purchase-identities";
import { formatDueDay } from "@/domain/dates";
import { FALLBACK_IDENTITY_COLOR } from "@/domain/transaction-identity";
import { useAccessibilityTextSize } from "@/hooks/use-accessibility-text-size";
import { useLanguage, useTranslation } from "@/i18n/context";

import { AccountTile } from "./account-tile";
import { RowAmount } from "./amount-text";
import { CategoryIconTile } from "./category-icon-tile";
import { RowPressable } from "./row-pressable";
import { ROW_TYPE } from "./row-type";
import { Text } from "./text";
import { TILE_RADIUS, TILE_SIZE } from "./transfer-tile";
import { cn } from "./tw";

interface DuePaymentRowProps {
    account: Account | null;
    due: DuePayment;
    identity: PurchaseIdentity | null;
    nowMs: number;
    onPress: (due: DuePayment) => void;
}

function labelOf(due: DuePayment, t: ReturnType<typeof useTranslation>): string {
    if (due.kind === "card") {
        return t("installments.due.statement");
    }
    if (due.kind === "debt") {
        return due.person ? t("debts.person.youOwe") : t("debts.due.payoffDate");
    }
    if (due.overdue) {
        return t("installments.overdue");
    }
    return due.index === 0
        ? t("installments.upfront")
        : t("installments.cuota", { count: due.count, index: due.index });
}

export function DueTile({
    account,
    due,
    identity,
}: {
    account: Account | null;
    due: DuePayment;
    identity: PurchaseIdentity | null;
}) {
    if (due.kind === "cuota" && identity !== null) {
        return (
            <CategoryIconTile
                color={identity.color}
                emoji={identity.emoji}
                future
                icon={identity.icon}
                imageUri={identity.imageUri}
                radius={TILE_RADIUS}
                size={TILE_SIZE}
                type="solid"
            />
        );
    }
    if (account !== null) {
        return <AccountTile account={account} future radius={TILE_RADIUS} size={TILE_SIZE} />;
    }
    return (
        <CategoryIconTile
            color={FALLBACK_IDENTITY_COLOR}
            future
            icon={null}
            radius={TILE_RADIUS}
            size={TILE_SIZE}
            type="solid"
        />
    );
}

export function DuePaymentRow({ account, due, identity, nowMs, onPress }: DuePaymentRowProps) {
    const t = useTranslation();
    const { language } = useLanguage();
    const { showCents } = useDisplaySettings().state;
    const now = new Date(nowMs);
    const stacked = useAccessibilityTextSize();
    const subtitle = `${formatDueDay(due.dueOn, now, language)} · ${labelOf(due, t)}`;
    const amount = <RowAmount amount={due.amount} code={due.currency} income={false} isFuture showCents={showCents} />;

    return (
        <RowPressable
            accessibilityRole="button"
            className={cn("bg-background flex-row gap-3 py-2", stacked ? "items-start" : "items-center")}
            onPress={() => onPress(due)}
        >
            <DueTile account={account} due={due} identity={identity} />
            <View className={cn("flex-1 gap-0.5", stacked && "items-start")}>
                <Text className={cn(ROW_TYPE.title, "text-future shrink")} numberOfLines={stacked ? 2 : 1}>
                    {due.name}
                </Text>
                {stacked ? amount : null}
                <Text
                    className={cn(
                        ROW_TYPE.subtitle,
                        due.kind === "cuota" && due.overdue ? "text-danger" : "text-subtle"
                    )}
                    numberOfLines={stacked ? 2 : 1}
                >
                    {subtitle}
                </Text>
            </View>
            {stacked ? null : amount}
        </RowPressable>
    );
}

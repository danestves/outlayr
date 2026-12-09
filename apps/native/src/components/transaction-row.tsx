import PercentCircleSolidIcon from "@hugeicons-pro/core-solid-rounded/PercentCircleIcon";
import RefreshIcon from "@hugeicons-pro/core-stroke-rounded/RefreshIcon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import { isFuture } from "@outlayr/money/calendar";
import { utcDateString } from "@outlayr/money/dates";
import { isTransactionRateNeeded } from "@outlayr/money/rates";
import { isExact } from "@outlayr/money/valuation";
import type { RateTable } from "@outlayr/money/valuation";
import { use } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import type { AccessibilityActionEvent } from "react-native";

import { useDisplaySettings } from "@/contexts/display-settings-context";
import type { TransactionWithCategory } from "@/data/transactions";
import { formatChargeDate, formatTime, formatUpcomingDate } from "@/domain/dates";
import { formatAmount, maskedAmount } from "@/domain/money";
import { FALLBACK_IDENTITY_COLOR, resolveTransactionIdentity } from "@/domain/transaction-identity";
import type { TransferLogRow, TransferMove } from "@/domain/transfer-log-rows";
import { useAccessibilityTextSize } from "@/hooks/use-accessibility-text-size";
import { useLanguage, useTranslation } from "@/i18n/context";
import type { TranslateFn } from "@/i18n/context";
import { useColors } from "@/theme/use-colors";

import { ActionMenu } from "./action-menu";
import type { ActionMenuItem } from "./action-menu";
import { AmountsHiddenContext, RowAmount } from "./amount-text";
import { CategoryIconTile } from "./category-icon-tile";
import { COMPACT_ROW_TYPE, CompactRowsContext } from "./compact-rows";
import { MonoLabel } from "./mono-label";
import { RowPressable } from "./row-pressable";
import { ROW_TYPE } from "./row-type";
import { Text } from "./text";
import { BADGE_OFFSET, TILE_RADIUS, TILE_SIZE, TransferTile } from "./transfer-tile";
import { cn } from "./tw";

/** Custom, so it surfaces in the rotor's Actions rather than replacing a tap. */
const DELETE_ACTION = "delete";

function feeGlyph({ color, size }: { color: string; size: number }) {
    return <HugeiconsIcon color={color} icon={PercentCircleSolidIcon} size={size} />;
}

const FEE_MARK_SIZE = 14;

interface Figure {
    amount: number;
    currency: string;
}

function inListCurrency(
    figure: { amount: number; currency: string | null; valued?: number | null },
    currency: string
): Figure {
    const kept = figure.currency ?? currency;
    return kept !== currency && figure.valued != null
        ? { amount: figure.valued, currency }
        : { amount: figure.amount, currency: kept };
}

const REGULAR_TILE = { radius: TILE_RADIUS, size: TILE_SIZE } as const;
const COMPACT_TILE = { radius: 10, size: 32 } as const;

function rowPressableClass(selected: boolean, compact: boolean, stacked: boolean, trailing: boolean) {
    return cn(
        selected ? "bg-surface-secondary" : "bg-background",
        "flex-row gap-3",
        compact ? "py-1.5" : "py-2",
        stacked ? "items-start" : "items-center",
        trailing && "flex-1"
    );
}

function rowTrailingClass(selected: boolean) {
    return cn("flex-row items-center gap-3", selected ? "bg-surface-secondary" : "bg-background");
}

interface UnderAmountProps {
    fee: Figure | undefined;
    future: boolean;
    moved: TransferMove | undefined;
    original: string | null;
    sentCurrency: string;
    showCents: boolean;
}

function arrivedLabel(
    t: ReturnType<typeof useTranslation>,
    arrived: string,
    fee: string | undefined,
    otherFee: string | undefined
): string {
    if (fee === undefined) {
        return t("log.row.arrived", { arrived });
    }
    return otherFee === undefined
        ? t("log.row.arrivedAfterFee", { arrived, fee })
        : t("log.row.arrivedAfterFees", { arrived, fee, otherFee });
}

export function UnderAmount({ fee, future, moved, original, sentCurrency, showCents }: UnderAmountProps) {
    const t = useTranslation();
    const { language } = useLanguage();
    const compact = use(CompactRowsContext);
    if (use(AmountsHiddenContext)) {
        return null;
    }
    const className = cn(
        compact ? COMPACT_ROW_TYPE.subtitle : ROW_TYPE.subtitle,
        "tabular-nums",
        future ? "text-subtle" : "text-muted"
    );
    if (moved === undefined) {
        return (
            <>
                {original === null ? null : (
                    <Text className={className} numberOfLines={1}>
                        {original}
                    </Text>
                )}
                {fee === undefined ? null : (
                    <Text className={className} numberOfLines={1}>
                        {t("log.row.fee", { amount: formatAmount(fee.amount, fee.currency, showCents, language) })}
                    </Text>
                )}
            </>
        );
    }
    if (moved.fees.length === 0 && moved.arrivedCurrency === sentCurrency) {
        return null;
    }
    const arrived = formatAmount(moved.arrived, moved.arrivedCurrency, showCents, language);
    const [firstFee, secondFee] = moved.fees.map((charged) =>
        formatAmount(charged.amount, charged.currency, showCents, language)
    );
    return (
        <>
            <Text
                accessibilityLabel={arrivedLabel(t, arrived, firstFee, secondFee)}
                className={className}
                numberOfLines={1}
            >
                {`→ ${arrived}`}
            </Text>
            {moved.outside ? (
                <Text className={className} numberOfLines={1}>
                    {t("log.row.outside", {
                        amount: formatAmount(moved.outside.amount, moved.outside.currency, showCents, language),
                    })}
                </Text>
            ) : null}
        </>
    );
}

interface RowMetaProps {
    currency: string;
    details: string | null | undefined;
    fee: boolean;
    foreignCode: string | null;
    future: boolean;
    itemCount: number | undefined;
    rateNeeded: boolean;
    restated: boolean;
    stacked: boolean;
    subtitle: string;
    unplaced: boolean;
}

function RowMeta({
    currency,
    details,
    fee,
    foreignCode,
    future,
    itemCount,
    rateNeeded,
    restated,
    stacked,
    subtitle,
    unplaced,
}: RowMetaProps) {
    const t = useTranslation();
    const colors = useColors();
    const compact = use(CompactRowsContext);
    const showOriginal = restated && !use(AmountsHiddenContext);
    const detailsLine = details || (itemCount ? t("receipt.items", { count: itemCount }) : null);
    return (
        <>
            <View className="flex-row flex-wrap items-center gap-1.25">
                <Text
                    accessibilityLabel={fee ? t("log.row.feeIncluded", { subtitle }) : undefined}
                    className={cn(
                        compact ? COMPACT_ROW_TYPE.subtitle : ROW_TYPE.subtitle,
                        future ? "text-subtle" : "text-muted"
                    )}
                    numberOfLines={stacked ? 2 : 1}
                >
                    {subtitle}
                </Text>
                {fee ? (
                    <HugeiconsIcon
                        color={future ? colors.subtle : colors.muted}
                        icon={PercentCircleSolidIcon}
                        size={FEE_MARK_SIZE}
                    />
                ) : null}
                {foreignCode && !showOriginal ? (
                    <View className="border-border rounded-[3px] border px-[3px]">
                        <MonoLabel>{foreignCode}</MonoLabel>
                    </View>
                ) : null}
                {unplaced ? (
                    <View className="border-border rounded-[3px] border px-[3px]">
                        <MonoLabel
                            accessibilityLabel={t("log.row.unplaced", { code: currency })}
                            className="text-subtle"
                        >{`${currency}?`}</MonoLabel>
                    </View>
                ) : null}
                {rateNeeded ? (
                    <View className="border-warning rounded-[3px] border px-[3px]">
                        <MonoLabel
                            accessibilityLabel={t("log.row.rateNeededAccessibility")}
                            className="text-foreground"
                        >
                            {t("log.row.rateNeeded")}
                        </MonoLabel>
                    </View>
                ) : null}
            </View>
            {detailsLine ? (
                <Text className={cn("text-footnote", future ? "text-subtle" : "text-muted")} numberOfLines={1}>
                    {detailsLine}
                </Text>
            ) : null}
        </>
    );
}

interface RowFigure extends Figure {
    apart?: Figure;
    feeIn: boolean;
    total: number;
}

export function rowFigure(transaction: RowTransaction, currency: string, isTransfer: boolean): RowFigure {
    const [charged] = transaction.fees ?? [];
    const fee = charged && inListCurrency(charged, currency);
    if (isTransfer) {
        const sent = transaction.moved?.sent ?? transaction.amount;
        return { amount: sent, apart: fee, currency: transaction.currency ?? currency, feeIn: false, total: sent };
    }
    const shown = inListCurrency(transaction, currency);
    if (fee?.currency !== shown.currency) {
        return { ...shown, apart: fee, feeIn: false, total: shown.amount };
    }
    // Taken in, so a day's rows add up to its header.
    return { ...shown, feeIn: true, total: shown.amount + (transaction.income ? -fee.amount : fee.amount) };
}

/** Optional fields: most reads use `LOG_COLUMNS`, which leaves the free text out; only search carries it. */
export type RowTransaction = TransactionWithCategory & {
    details?: string | null;
    ends?: TransferLogRow["ends"];
    itemCount?: number;
    fees?: readonly { amount: number; currency: string | null; valued?: number | null }[];
    moved?: TransferMove;
    share?: TransferLogRow["share"];
    sign?: TransferLogRow["sign"];
    valued?: number | null;
};

interface TransactionRowProps {
    /** First name of whoever logged someone else's entry, printed after the time. */
    author?: string | null;
    currency: string;
    /** For a list grouped wider than a day: the subtitle carries the date, since no header does. */
    dated?: boolean;
    /** A scheduled entry whose stored date is past is still upcoming: its next occurrence is. */
    future?: boolean;
    menuItems?: readonly ActionMenuItem[];
    /** Pass it where rows swipe: assistive technology cannot pan, so delete must also be an accessibility action. */
    onDelete?: (id: string) => void;
    onPress: (id: string) => void;
    /** Without it no row is marked unplaced. */
    rates?: RateTable;
    /** A wide split's pick: the row takes the pane highlight's ground, opaque over its swipe actions. */
    selected?: boolean;
    transaction: RowTransaction;
    upcomingLabel?: string;
    /** A control after the amount, e.g. the one-tap "mark cleared" on an outstanding entry. */
    trailing?: ReactNode;
}

function RowTitle({
    future,
    note,
    stacked,
    unreviewed,
}: {
    future: boolean;
    note: string;
    stacked: boolean;
    unreviewed: boolean;
}) {
    const compact = use(CompactRowsContext);
    return (
        <View className="flex-row items-center gap-1.5">
            {unreviewed ? <View className="bg-tint size-2 rounded-full" /> : null}
            <Text
                className={cn(
                    compact ? COMPACT_ROW_TYPE.title : ROW_TYPE.title,
                    "shrink",
                    future ? "text-future" : "text-foreground"
                )}
                numberOfLines={stacked ? 3 : 1}
            >
                {note}
            </Text>
        </View>
    );
}

function withGuessedCategory(
    timeLabel: string,
    { categoryName, unreviewed }: Pick<TransactionWithCategory, "categoryName" | "unreviewed">,
    swapped: boolean
): string {
    if (!unreviewed || !categoryName) {
        return timeLabel;
    }
    return swapped ? `${categoryName}?` : `${categoryName}? · ${timeLabel}`;
}

interface RowBylineFacts {
    author: string | null | undefined;
    figure: (amount: number, code: string) => string;
    share: TransferLogRow["share"];
    subtitle: string;
    t: TranslateFn;
    transaction: { amount: number; code: string; lent: number };
}

export function rowByline({ author, figure, share, subtitle, t, transaction }: RowBylineFacts): string {
    const { amount, code, lent } = transaction;
    return [
        share === null ? subtitle : t("log.row.shareOf", { amount: figure(share.paid, share.currency) }),
        lent > 0 ? t("log.row.paidTotal", { amount: figure(amount + lent, code) }) : null,
        author,
    ]
        .filter(Boolean)
        .join(" · ");
}

function RowTile({
    future,
    isTransfer,
    transaction,
}: {
    future: boolean;
    isTransfer: boolean;
    transaction: TransactionRowProps["transaction"];
}) {
    const colors = useColors();
    const tile = use(CompactRowsContext) ? COMPACT_TILE : REGULAR_TILE;
    if (transaction.ends) {
        return <TransferTile ends={transaction.ends} future={future} radius={tile.radius} size={tile.size} />;
    }
    const isShare = transaction.share != null;
    const isFee = !isShare && (transaction.feeForId != null || (transaction.transferId != null && !isTransfer));
    const identity = isFee
        ? { color: FALLBACK_IDENTITY_COLOR, emoji: null, icon: null }
        : resolveTransactionIdentity(transaction);
    return (
        <View>
            <CategoryIconTile
                color={isTransfer ? colors.transfer : identity.color}
                emoji={identity.emoji}
                future={future}
                glyph={isFee ? feeGlyph : undefined}
                icon={identity.icon}
                imageUri={transaction.imageUri}
                radius={tile.radius}
                size={tile.size}
                type="solid"
            />
            {transaction.recurringType > 0 ? (
                <View
                    className="bg-surface-secondary absolute rounded-md"
                    style={{ bottom: BADGE_OFFSET, padding: 3, right: BADGE_OFFSET }}
                >
                    <HugeiconsIcon color={colors.foreground} icon={RefreshIcon} size={12} strokeWidth={2} />
                </View>
            ) : null}
        </View>
    );
}

export function TransactionRow({
    transaction,
    author,
    currency,
    dated = false,
    rates,
    onPress,
    menuItems,
    onDelete,
    selected = false,
    future: forcedFuture,
    upcomingLabel,
    trailing,
}: TransactionRowProps) {
    const { showCents, swapTimeLabel, use24Hour } = useDisplaySettings().state;
    const t = useTranslation();
    const { language } = useLanguage();
    const stacked = useAccessibilityTextSize();
    const compact = use(CompactRowsContext);
    const hidden = use(AmountsHiddenContext);
    const date = new Date(transaction.date);
    const future = forcedFuture ?? isFuture(date);
    const code = transaction.currency ?? currency;
    const share = transaction.share ?? null;
    const isTransfer = transaction.transferId === transaction.id;
    const rateNeeded = isTransactionRateNeeded(transaction);
    const foreignCode = transaction.currency && transaction.currency !== currency ? transaction.currency : null;
    const shown = rowFigure(transaction, currency, isTransfer);
    const kept = formatAmount(transaction.amount, code, showCents, language);
    const original =
        shown.currency === code || formatAmount(shown.amount, code, showCents, language) === kept ? null : kept;
    // A row with no currency prints under the global code; once nothing can place it, that code is an assumption and
    // the mark says so.
    const unplaced =
        transaction.currency === null &&
        rates !== undefined &&
        !isExact(
            {
                amount: transaction.amount,
                amountUsd: transaction.amountUsd,
                currency: null,
                dateKey: utcDateString(date.getTime()),
            },
            currency,
            rates
        );

    const timeLabel = swapTimeLabel ? (transaction.categoryName ?? "") : formatTime(date, use24Hour, language);
    const pastLabel = dated
        ? withGuessedCategory(formatChargeDate(date, undefined, language), transaction, false)
        : withGuessedCategory(timeLabel, transaction, swapTimeLabel);
    const subtitle = future ? (upcomingLabel ?? formatUpcomingDate(date, language)) : pastLabel;
    const byline = rowByline({
        author,
        figure: (value, figureCode) =>
            hidden ? maskedAmount(figureCode) : formatAmount(value, figureCode, showCents, language),
        share,
        subtitle,
        t,
        transaction: { amount: transaction.amount, code, lent: transaction.lent },
    });

    const amount = (
        <View className={stacked ? "items-start" : "items-end"}>
            <RowAmount
                amount={shown.total}
                code={shown.currency}
                income={transaction.income}
                isFuture={future}
                showCents={showCents}
                transfer={isTransfer}
                transferSign={transaction.sign}
            />
            <UnderAmount
                fee={shown.apart}
                future={future}
                moved={transaction.moved}
                original={original}
                sentCurrency={code}
                showCents={showCents}
            />
        </View>
    );

    const pressable = (
        <RowPressable
            accessibilityActions={
                onDelete ? [{ label: t("log.row.deleteAccessibility"), name: DELETE_ACTION }] : undefined
            }
            accessibilityHint={menuItems?.length ? t("log.row.actionsHint") : undefined}
            accessibilityRole="button"
            accessibilityState={selected ? { selected: true } : undefined}
            // The menu snapshots this row into its preview, so the row carries its own ground.
            className={rowPressableClass(selected, compact, stacked, trailing != null)}
            onAccessibilityAction={
                onDelete
                    ? (event: AccessibilityActionEvent) => {
                          if (event.nativeEvent.actionName === DELETE_ACTION) {
                              onDelete(transaction.id);
                          }
                      }
                    : undefined
            }
            onPress={() => onPress(transaction.id)}
        >
            <RowTile future={future} isTransfer={isTransfer && share === null} transaction={transaction} />
            <View className={cn("flex-1", !compact && "gap-0.5")}>
                <RowTitle
                    future={future}
                    note={transaction.note}
                    stacked={stacked}
                    unreviewed={transaction.unreviewed}
                />
                {stacked ? amount : null}
                <RowMeta
                    currency={currency}
                    details={transaction.details}
                    fee={shown.feeIn || (transaction.moved?.fees.length ?? 0) > 0}
                    foreignCode={foreignCode}
                    future={future}
                    itemCount={transaction.itemCount}
                    rateNeeded={rateNeeded}
                    restated={original !== null}
                    stacked={stacked}
                    subtitle={byline}
                    unplaced={unplaced}
                />
            </View>
            {stacked ? null : amount}
        </RowPressable>
    );
    // A sibling, not a child: VoiceOver can't focus a button nested inside the row's own button.
    const row =
        trailing == null ? (
            pressable
        ) : (
            <View className={rowTrailingClass(selected)}>
                {pressable}
                {trailing}
            </View>
        );

    return menuItems?.length ? (
        <ActionMenu items={menuItems} owner={transaction.id}>
            {row}
        </ActionMenu>
    ) : (
        row
    );
}

import { currencyTotals } from "@outlayr/money/currency-totals";
import { landingDate } from "@outlayr/money/recurrence";
import type { RateTable } from "@outlayr/money/valuation";
import { use } from "react";
import type { ReactNode } from "react";
import { Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import Animated, { FadeIn, FadeOut, LayoutAnimationConfig, LinearTransition } from "react-native-reanimated";

import type { ActionMenuItem } from "@/components/action-menu";
import { AmountsHiddenContext } from "@/components/amount-text";
import { CategoryIconTile } from "@/components/category-icon-tile";
import { CompactRowsContext } from "@/components/compact-rows";
import { Text } from "@/components/text";
import { rowByline, rowFigure, TransactionRow, UnderAmount } from "@/components/transaction-row";
import type { RowTransaction } from "@/components/transaction-row";
import { useDisplaySettings } from "@/contexts/display-settings-context";
import { useDatabase } from "@/contexts/local-data-context";
import type { PendingDeleteRow } from "@/data/card-fees-core";
import { useEntryFacts } from "@/data/entry-facts";
import { useMerchantHistory } from "@/data/merchant-history";
import type { TransactionWithCategory } from "@/data/transactions";
import { formatSignedAmount } from "@/domain/account-display";
import { amountHeroFontSize } from "@/domain/amount-hero-size";
import { formatChargeDate, formatDueDay, formatTime } from "@/domain/dates";
import { foldFees, valueRows } from "@/domain/day-sections";
import { amountParts, formatAmount, maskedAmount } from "@/domain/money";
import { FALLBACK_IDENTITY_COLOR } from "@/domain/transaction-identity";
import { useLanguage, useTranslation } from "@/i18n/context";
import type { TranslateFn } from "@/i18n/context";
import type { Language } from "@/i18n/languages";
import { useScreenSize } from "@/navigation/screen-frame";

import { SplitAmount } from "./split-amount";

const LABEL_WIDTH = 104;
const CONTENT_MAX_WIDTH = 560;
/** Below this the pane is too narrow for the generous margin. */
const NARROW_PANE_WIDTH = 480;
const AMOUNT_SIZE = 56;

function entrySign(row: RowTransaction, isTransfer: boolean): "+" | "-" | "" {
    if (isTransfer) {
        return row.sign ?? "";
    }
    return row.income ? "+" : "-";
}

interface SentenceInput {
    accountName: string | null;
    amount: string;
    from: string;
    income: boolean;
    name: string;
    t: TranslateFn;
    to: string;
    transfer: boolean;
}

function entrySentence({ accountName, amount, from, income, name, t, to, transfer }: SentenceInput): string {
    if (transfer) {
        return t("log.entry.moved", { amount, from, to });
    }
    if (income) {
        return accountName
            ? t("log.entry.receivedInto", { account: accountName, amount, name })
            : t("log.entry.received", { amount, name });
    }
    return accountName
        ? t("log.entry.spentFrom", { account: accountName, amount, name })
        : t("log.entry.spent", { amount, name });
}

function FactRow({ children, label }: { children: ReactNode; label: string }) {
    return (
        <View className="border-border flex-row items-center border-b" style={{ minHeight: 48 }}>
            <Text className="text-muted text-subtitle font-sans" numberOfLines={1} style={{ width: LABEL_WIDTH }}>
                {label}
            </Text>
            <View className="min-w-0 flex-1 flex-row items-center gap-2.5">{children}</View>
        </View>
    );
}

interface FactsProps {
    accountName: string | null;
    date: string;
    isTransfer: boolean;
    note: string;
    row: RowTransaction;
    t: TranslateFn;
}

function EntryFacts({ accountName, date, isTransfer, note, row, t }: FactsProps) {
    const category = isTransfer ? null : row.categoryName;
    return (
        <View className="border-border mt-6 border-t">
            {category === null ? null : (
                <FactRow label={t("transaction.field.category")}>
                    <CategoryIconTile
                        color={row.categoryColor ?? FALLBACK_IDENTITY_COLOR}
                        emoji={row.categoryEmoji}
                        icon={row.categoryIcon}
                        size={20}
                        type="solid"
                    />
                    <Text className="text-foreground text-body flex-1" numberOfLines={2}>
                        {category}
                    </Text>
                </FactRow>
            )}
            {isTransfer && row.ends != null ? (
                <FactRow label={t("transfers.field.from")}>
                    <Text className="text-foreground text-body flex-1" numberOfLines={2}>
                        {row.ends.from.name}
                    </Text>
                </FactRow>
            ) : null}
            {isTransfer && row.ends != null ? (
                <FactRow label={t("transfers.field.to")}>
                    <Text className="text-foreground text-body flex-1" numberOfLines={2}>
                        {row.ends.to.name}
                    </Text>
                </FactRow>
            ) : null}
            {!isTransfer && accountName !== null ? (
                <FactRow label={t("transaction.field.account")}>
                    <Text className="text-foreground text-body flex-1" numberOfLines={2}>
                        {accountName}
                    </Text>
                </FactRow>
            ) : null}
            <FactRow label={t("transaction.field.date")}>
                <Text className="text-foreground text-body flex-1" numberOfLines={2}>
                    {date}
                </Text>
            </FactRow>
            {note === "" ? null : (
                <FactRow label={isTransfer ? t("transfers.field.note") : t("transaction.field.notes")}>
                    <Text className="text-foreground text-body flex-1" numberOfLines={4}>
                        {note}
                    </Text>
                </FactRow>
            )}
        </View>
    );
}

function entryCanDelete(actions: readonly ActionMenuItem[], isTransfer: boolean): boolean {
    return isTransfer || actions.some((item) => item.id === "delete");
}

interface ActionsProps {
    actions: readonly ActionMenuItem[];
    canDelete: boolean;
    onDelete: (id: string) => void;
    onEdit: (id: string) => void;
    rowId: string;
    t: TranslateFn;
}

function EntryActions({ actions, canDelete, onDelete, onEdit, rowId, t }: ActionsProps) {
    const secondary = actions.filter((item) => item.id !== "edit" && item.id !== "delete");
    const remove = actions.find((item) => item.id === "delete");
    return (
        <View className="flex-row flex-wrap items-center gap-2 pt-6">
            <Pressable
                accessibilityRole="button"
                className="bg-foreground min-h-11 items-center justify-center rounded-full px-5 active:opacity-70"
                onPress={() => onEdit(rowId)}
            >
                <Text className="text-background text-body font-sans-semibold">{t("common.edit")}</Text>
            </Pressable>
            {secondary.map((item) => (
                <Pressable
                    accessibilityRole="button"
                    className="bg-surface-secondary min-h-11 items-center justify-center rounded-full px-5 active:opacity-70"
                    key={item.id}
                    onPress={item.onPress}
                >
                    <Text className="text-foreground text-body font-sans-semibold">{item.label}</Text>
                </Pressable>
            ))}
            {canDelete ? (
                <Pressable
                    accessibilityRole="button"
                    className="ml-auto min-h-11 justify-center px-2 active:opacity-60"
                    onPress={() => {
                        if (remove) {
                            remove.onPress();
                            return;
                        }
                        onDelete(rowId);
                    }}
                >
                    <Text className="text-danger text-body font-sans-semibold">{t("log.row.delete")}</Text>
                </Pressable>
            ) : null}
        </View>
    );
}

interface HistoryProps {
    currency: string;
    hidden: boolean;
    language: Language;
    onPressRow: (id: string) => void;
    rates: RateTable;
    rows: readonly TransactionWithCategory[];
    showCents: boolean;
    title: string;
}

function EntryHistory({ currency, hidden, language, onPressRow, rates, rows, showCents, title }: HistoryProps) {
    const valued = valueRows(rows, currency, rates);
    const totals = currencyTotals(valued, currency, rates);
    const sum = hidden
        ? maskedAmount(currency)
        : totals
              .map((bucket) => formatSignedAmount(bucket.amount, bucket.currencyCode, showCents, language))
              .join(" / ");
    return (
        <View className="pt-8">
            {/* `skipEntering` drops the nativeID that stops flattening, and a flattened view can't fade out. */}
            <Animated.View collapsable={false} entering={FadeIn.duration(160)} exiting={FadeOut.duration(160)}>
                <View className="flex-row items-baseline justify-between gap-2 pb-2">
                    <Text className="text-muted text-caption shrink" numberOfLines={1}>
                        {title}
                    </Text>
                    <Text className="text-muted text-caption tabular-nums" numberOfLines={1}>
                        {sum}
                    </Text>
                </View>
                <View className="bg-border h-px" />
            </Animated.View>
            <CompactRowsContext value>
                {foldFees(valued).map((entry, index) => (
                    <Animated.View
                        entering={FadeIn.duration(160)}
                        exiting={FadeOut.duration(160)}
                        key={entry.id}
                        layout={LinearTransition}
                    >
                        {index > 0 ? <View className="bg-border ml-11 h-px" /> : null}
                        <TransactionRow
                            currency={currency}
                            dated
                            onPress={onPressRow}
                            rates={rates}
                            transaction={entry}
                        />
                    </Animated.View>
                ))}
            </CompactRowsContext>
        </View>
    );
}

interface EntryDetailProps {
    /** The screen's `rowMenu` items, so the action rules stay in one place. Empty for a transfer. */
    actions: readonly ActionMenuItem[];
    currency: string;
    /** Scheduled and not charged yet. */
    future: boolean;
    /** Deleted, with Undo still on screen. */
    isPending: (row: PendingDeleteRow) => boolean;
    nowMs: number;
    onDelete: (id: string) => void;
    onEdit: (id: string) => void;
    /** A history row: selects it when it is on screen, else opens the editor. */
    onPressRow: (id: string) => void;
    rates: RateTable;
    row: RowTransaction;
    showCents: boolean;
}

/** The read-only right column of the three-column Log. */
export function EntryDetail({
    actions,
    currency,
    future,
    isPending,
    nowMs,
    onDelete,
    onEdit,
    onPressRow,
    rates,
    row,
    showCents,
}: EntryDetailProps) {
    const db = useDatabase();
    const t = useTranslation();
    const { language } = useLanguage();
    const { use24Hour } = useDisplaySettings().state;
    const hidden = use(AmountsHiddenContext);
    const { fontScale } = useWindowDimensions();
    const { width: paneWidth } = useScreenSize();
    const isTransfer = row.transferId === row.id;
    const facts = useEntryFacts(db, isTransfer ? null : row.id);
    const history = useMerchantHistory(db, {
        excludeId: isTransfer ? null : row.id,
        income: row.income,
        isPending,
        merchant: row.note,
        nowMs,
    });

    const padding = paneWidth < NARROW_PANE_WIDTH ? 24 : 48;
    const contentWidth = Math.min(paneWidth - padding * 2, CONTENT_MAX_WIDTH);
    const code = row.currency ?? currency;
    const shown = rowFigure(row, currency, isTransfer);
    const sign = entrySign(row, isTransfer);
    const parts = amountParts(Math.abs(shown.total), shown.currency, showCents, language);
    const amountSize = Math.min(
        AMOUNT_SIZE,
        Math.floor(amountHeroFontSize(Math.abs(shown.total), parts.minorUnits, contentWidth) / fontScale)
    );
    const original = shown.currency === code ? null : formatAmount(row.amount, code, showCents, language);
    // A shared or split entry shows one part of what its edit and delete act on.
    const paid = rowByline({
        author: null,
        figure: (value, figureCode) =>
            hidden ? maskedAmount(figureCode) : formatAmount(value, figureCode, showCents, language),
        share: row.share ?? null,
        subtitle: "",
        t,
        transaction: { amount: row.amount, code, lent: row.lent },
    });
    const sentenceAmount = hidden
        ? maskedAmount(shown.currency)
        : formatAmount(Math.abs(shown.total), shown.currency, showCents, language);
    const named = row.note.trim();
    const title = named === "" ? (row.categoryName ?? named) : named;
    // An entry saved without a merchant takes its category's name, and nobody spends "at Groceries".
    const spoken = !future && (isTransfer || (title !== "" && title !== row.categoryName));
    const heading = spoken
        ? entrySentence({
              accountName: facts.accountName,
              amount: sentenceAmount,
              from: row.ends?.from.name ?? row.note,
              income: row.income,
              name: title,
              t,
              to: row.ends?.to.name ?? row.note,
              transfer: isTransfer,
          })
        : title;
    const now = new Date(nowMs);
    const date = future
        ? formatDueDay(landingDate(row, now), now, language)
        : `${formatChargeDate(row.date, now, language)} · ${formatTime(row.date, use24Hour, language)}`;

    return (
        <ScrollView
            className="bg-background"
            contentContainerStyle={{ paddingBottom: 24, paddingHorizontal: padding }}
            contentInsetAdjustmentBehavior="automatic"
        >
            <View style={{ maxWidth: CONTENT_MAX_WIDTH, width: "100%" }}>
                {heading === "" ? null : (
                    <Text className="text-foreground font-sans-bold pt-6 text-[22px] leading-[28px]" numberOfLines={4}>
                        {heading}
                    </Text>
                )}

                <View className="pt-5">
                    <View accessibilityLabel={hidden ? t("log.amounts.hidden") : `${sign}${sentenceAmount}`} accessible>
                        <SplitAmount
                            code={shown.currency}
                            magnitude={Math.abs(shown.total)}
                            positive={sign === "+"}
                            showCents={showCents}
                            sign={sign}
                            size={amountSize}
                            toneClass={row.income && !isTransfer ? "text-income" : "text-foreground"}
                            typeClass="font-sans-bold"
                        />
                    </View>
                    <UnderAmount
                        fee={shown.apart}
                        future={false}
                        moved={row.moved}
                        original={original}
                        sentCurrency={code}
                        showCents={showCents}
                    />
                    {paid === "" ? null : <Text className="text-muted text-subtitle tabular-nums">{paid}</Text>}
                </View>

                <EntryFacts
                    accountName={facts.accountName}
                    date={date}
                    isTransfer={isTransfer}
                    note={isTransfer ? row.note.trim() : (facts.details ?? "").trim()}
                    row={row}
                    t={t}
                />

                <EntryActions
                    actions={actions}
                    canDelete={entryCanDelete(actions, isTransfer)}
                    onDelete={onDelete}
                    onEdit={onEdit}
                    rowId={row.id}
                    t={t}
                />

                <LayoutAnimationConfig skipEntering skipExiting>
                    <View>
                        {history.length > 0 ? (
                            <EntryHistory
                                currency={currency}
                                hidden={hidden}
                                language={language}
                                onPressRow={onPressRow}
                                rates={rates}
                                rows={history}
                                showCents={showCents}
                                title={title}
                            />
                        ) : null}
                    </View>
                </LayoutAnimationConfig>
            </View>
        </ScrollView>
    );
}

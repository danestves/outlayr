import ArrowRight01Icon from "@hugeicons-pro/core-stroke-rounded/ArrowRight01Icon";
import PlusSignIcon from "@hugeicons-pro/core-stroke-rounded/PlusSignIcon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import type { AccountsOverview } from "@outlayr/money/account-overview";
import { addDays, startOfDay } from "@outlayr/money/calendar";
import { currencyTotals } from "@outlayr/money/currency-totals";
import type { RateTable } from "@outlayr/money/valuation";
import { use } from "react";
import type { ReactNode } from "react";
import { Pressable, ScrollView, View } from "react-native";
import type { ViewInstance } from "react-native";

import { AmountsHiddenContext } from "@/components/amount-text";
import { CategoryIconTile } from "@/components/category-icon-tile";
import { MonoLabel } from "@/components/mono-label";
import { TapMenu } from "@/components/tap-menu";
import { Text } from "@/components/text";
import { cn } from "@/components/tw";
import { WIDGET_SIZE } from "@/components/widget-card";
import { useDatabase } from "@/contexts/local-data-context";
import type { Account } from "@/data/accounts-core";
import { DUE_WINDOW_DAYS } from "@/data/debts-due";
import type { DuePayment } from "@/data/due-payments";
import { dueBetween } from "@/data/due-payments";
import { usePurchaseIdentities } from "@/data/purchase-identities";
import type { SubscriptionSuggestion } from "@/data/subscription-suggestions";
import type { TransactionWithCategory } from "@/data/transactions";
import { mergeUpcoming, transactionsWithoutDues } from "@/data/upcoming-merge";
import { formatSignedAmount } from "@/domain/account-display";
import { formatDueDay } from "@/domain/dates";
import { foldFees } from "@/domain/day-sections";
import { formatAmount, maskedAmount } from "@/domain/money";
import { resolveTransactionIdentity } from "@/domain/transaction-identity";
import { chargesInWeekAhead, WEEK_AHEAD_DAYS } from "@/domain/upcoming";
import { useAccessibilityTextSize } from "@/hooks/use-accessibility-text-size";
import { useLanguage, useTranslation } from "@/i18n/context";
import { useScreenSize } from "@/navigation/screen-frame";
import { useNewDebtItems } from "@/screens/debts/use-new-debt-items";
import { useColors } from "@/theme/use-colors";
import { useTourTarget } from "@/tour/use-tour-target";

import type { DebtsSummary } from "./accounts-block";

const GAP = 10;
const GUTTER = 20;
const CHIPS_SHOWN = 3;
const CHIP_SIZE = 20;
const CHIP_OVERLAP = -8;
const START_GLYPH = 11;
const CARD_SHADOW = { boxShadow: "0 1px 4px rgba(23, 21, 15, 0.08)" } as const;

interface ShelfChip {
    color: string;
    emoji?: string | null;
    future?: boolean;
    icon: string | null | undefined;
    id: string;
    imageUri?: string | null;
}

const NO_CHIPS: readonly ShelfChip[] = [];

interface ShelfCardProps {
    accessibilityHint?: string;
    accessibilityLabel: string;
    cap?: ReactNode;
    chips?: readonly ShelfChip[];
    figure: string;
    figureClass?: string;
    more?: number;
    onPress?: () => void;
    ref?: (node: ViewInstance | null) => void;
    /** The iPad summary pane's card: title line, then figure and unit side by side. */
    stacked?: boolean;
    title: string;
    unit: string;
    width: number;
}

function ShelfCard({
    accessibilityHint,
    accessibilityLabel,
    cap,
    chips = NO_CHIPS,
    figure,
    figureClass = "text-foreground",
    more = 0,
    onPress,
    ref,
    stacked = false,
    title,
    unit,
    width,
}: ShelfCardProps) {
    const colors = useColors();
    const largeText = useAccessibilityTextSize();
    const figureText = (
        <Text
            adjustsFontSizeToFit
            className={cn("font-sans-semibold text-headline leading-[22px] tabular-nums", figureClass)}
            minimumFontScale={0.6}
            numberOfLines={1}
        >
            {figure}
        </Text>
    );
    const unitText = cap ?? (
        <Text className="font-sans-medium text-label text-muted shrink" numberOfLines={largeText ? 2 : 1}>
            {unit}
        </Text>
    );
    const chipsText =
        chips.length > 0 ? (
            <View className="flex-row items-center gap-1">
                <View className="flex-row">
                    {chips.map((chip, index) => (
                        <View
                            className="bg-card rounded-full p-[1.5px]"
                            key={chip.id}
                            style={index > 0 ? { marginLeft: CHIP_OVERLAP } : undefined}
                        >
                            <CategoryIconTile
                                color={chip.color}
                                emoji={chip.emoji}
                                future={chip.future}
                                icon={chip.icon}
                                imageUri={chip.imageUri}
                                radius={CHIP_SIZE / 2}
                                size={CHIP_SIZE}
                                type="solid"
                            />
                        </View>
                    ))}
                </View>
                {more > 0 ? <Text className="text-eyebrow text-muted font-mono">{`+${more}`}</Text> : null}
            </View>
        ) : null;
    const titleLine = (
        <View className={cn("flex-row items-center justify-between gap-1", stacked && "min-h-6")}>
            <MonoLabel className="flex-1" numberOfLines={1}>
                {title}
            </MonoLabel>
            {stacked ? chipsText : null}
            {onPress ? <HugeiconsIcon color={colors.muted} icon={ArrowRight01Icon} size={14} strokeWidth={2} /> : null}
        </View>
    );

    if (stacked) {
        return (
            <Pressable
                accessibilityHint={accessibilityHint}
                accessibilityLabel={accessibilityLabel}
                accessibilityRole="button"
                className="bg-card rounded-[20px] px-3 py-3 active:opacity-70"
                onPress={onPress}
                ref={ref}
                style={[CARD_SHADOW, { minHeight: 72, width }]}
            >
                {titleLine}
                <View className="mt-0.5 flex-row items-center justify-between gap-2">
                    <View className="shrink-0">{figureText}</View>
                    <View className="shrink">{unitText}</View>
                </View>
            </Pressable>
        );
    }

    return (
        <Pressable
            accessibilityHint={accessibilityHint}
            accessibilityLabel={accessibilityLabel}
            accessibilityRole="button"
            className="bg-card rounded-[20px] px-3 py-2.5 active:opacity-70"
            onPress={onPress}
            ref={ref}
            style={[CARD_SHADOW, { width }]}
        >
            {titleLine}
            <View className="mt-0.5">{figureText}</View>
            <View className="min-h-5 flex-row items-center justify-between gap-1.5">
                {unitText}
                {chipsText}
            </View>
        </Pressable>
    );
}

interface UpcomingCardProps {
    accounts: readonly Account[];
    currency: string;
    dues: readonly DuePayment[];
    nowMs: number;
    onOpen: () => void;
    rates: RateTable;
    rows: readonly TransactionWithCategory[];
    showCents: boolean;
    stacked: boolean;
    width: number;
}

function UpcomingCard({
    accounts,
    rows,
    dues,
    currency,
    rates,
    nowMs,
    showCents,
    onOpen,
    stacked,
    width,
}: UpcomingCardProps) {
    const t = useTranslation();
    const { language } = useLanguage();
    const colors = useColors();
    const hidden = use(AmountsHiddenContext);
    const tourTarget = useTourTarget("log.subscriptions", 20);
    const purchaseIdentities = usePurchaseIdentities(useDatabase());
    const now = new Date(nowMs);
    const from = startOfDay(now);
    const to = addDays(from, WEEK_AHEAD_DAYS);
    const visibleRows = transactionsWithoutDues(rows, dues);
    const weekDues = dueBetween(dues, from, to);
    const due = currencyTotals([...chargesInWeekAhead(visibleRows, now), ...weekDues], currency, rates);
    let figure = formatAmount(0, currency, showCents, language);
    if (hidden) {
        figure = maskedAmount(currency);
    } else if (due.length > 0) {
        figure = due
            .map((bucket) => formatSignedAmount(bucket.amount, bucket.currencyCode, showCents, language))
            .join(" / ");
    }
    const unit = t("log.shelf.weekAhead");
    const next = mergeUpcoming(foldFees(visibleRows), weekDues, now, { to }).slice(0, CHIPS_SHOWN);
    const accountsById = new Map(accounts.map((account) => [account.id, account]));
    const title = t("log.upcoming.heading");
    const spoken = next.map((entry) =>
        entry.kind === "due"
            ? `${entry.due.name}, ${formatDueDay(entry.due.dueOn, now, language)}`
            : `${entry.transaction.note || entry.transaction.categoryName}, ${formatDueDay(entry.date, now, language)}`
    );

    return (
        <ShelfCard
            accessibilityHint={t("log.upcoming.openHint")}
            accessibilityLabel={[title, `${hidden ? t("log.amounts.hidden") : figure} ${unit}`, ...spoken].join(", ")}
            chips={next.map((entry) => {
                if (entry.kind === "due") {
                    const { due: payment } = entry;
                    const account = accountsById.get(payment.accountId);
                    const identity =
                        payment.kind === "cuota" && payment.purchase !== null
                            ? purchaseIdentities.get(payment.purchase.id)
                            : undefined;
                    return identity === undefined
                        ? {
                              color: account?.imageColor ?? account?.customColor ?? colors.foreground,
                              emoji: account?.emoji,
                              future: true,
                              icon: account?.icon,
                              id: entry.id,
                              imageUri: account?.imageUri,
                          }
                        : {
                              color: identity.color,
                              emoji: identity.emoji,
                              future: true,
                              icon: identity.icon,
                              id: entry.id,
                              imageUri: identity.imageUri,
                          };
                }
                const row = entry.transaction;
                const identity = resolveTransactionIdentity(row);
                return {
                    color: row.transferId === row.id ? colors.transfer : identity.color,
                    emoji: identity.emoji,
                    future: true,
                    icon: identity.icon,
                    id: row.id,
                    imageUri: row.imageUri,
                };
            })}
            figure={figure}
            figureClass="text-muted"
            onPress={onOpen}
            ref={tourTarget}
            stacked={stacked}
            title={title}
            unit={unit}
            width={width}
        />
    );
}

interface RepeatingCardProps {
    onOpen: () => void;
    stacked: boolean;
    suggestions: readonly SubscriptionSuggestion[];
    width: number;
}

function RepeatingCard({ suggestions, onOpen, stacked, width }: RepeatingCardProps) {
    const t = useTranslation();
    const title = t("log.shelf.repeatingTitle");
    const unit = t("log.shelf.repeating", { count: suggestions.length });
    const chips = suggestions.slice(0, CHIPS_SHOWN).map(({ detection, row }) => {
        const identity = resolveTransactionIdentity(row);
        return {
            color: identity.color,
            emoji: identity.emoji,
            icon: identity.icon,
            id: detection.key,
            imageUri: row.imageUri,
        };
    });

    return (
        <ShelfCard
            accessibilityHint={t("log.shelf.repeatingHint")}
            accessibilityLabel={`${title}, ${unit}`}
            chips={chips}
            figure={String(suggestions.length)}
            more={suggestions.length - CHIPS_SHOWN}
            onPress={onOpen}
            stacked={stacked}
            title={title}
            unit={unit}
            width={width}
        />
    );
}

interface AccountsCardProps {
    accounts: readonly Account[];
    currency: string;
    onOpen: () => void;
    overview: AccountsOverview | null;
    showCents: boolean;
    stacked: boolean;
    width: number;
}

function AccountsCard({ accounts, overview, currency, showCents, onOpen, stacked, width }: AccountsCardProps) {
    const t = useTranslation();
    const { language } = useLanguage();
    const colors = useColors();
    const hidden = use(AmountsHiddenContext);
    const title = t("accounts.overview.heading");

    if (overview == null) {
        const prompt = t("accounts.add.prompt");
        return (
            <ShelfCard
                accessibilityLabel={`${title}, ${prompt}`}
                figure={hidden ? maskedAmount(currency) : formatAmount(0, currency, showCents, language)}
                figureClass="text-muted"
                onPress={onOpen}
                stacked={stacked}
                title={title}
                unit={prompt}
                width={width}
            />
        );
    }

    const byId = new Map(accounts.map((account) => [account.id, account]));
    const total = hidden ? maskedAmount(currency) : formatSignedAmount(overview.total, currency, showCents, language);
    const count = t("log.shelf.accounts", { count: overview.count });
    const unit = overview.exact ? count : `${count} · ${currency}?`;
    const chips = overview.rows.slice(0, CHIPS_SHOWN).flatMap((row) => {
        const account = byId.get(row.id);
        return account
            ? [
                  {
                      color: account.imageColor ?? account.customColor ?? colors.foreground,
                      emoji: account.emoji,
                      icon: account.icon,
                      id: row.id,
                      imageUri: account.imageUri,
                  },
              ]
            : [];
    });

    return (
        <ShelfCard
            accessibilityHint={t("accounts.overview.openHint")}
            accessibilityLabel={`${title}, ${hidden ? t("log.amounts.hidden") : total}, ${unit}`}
            chips={chips}
            figure={total}
            more={overview.rows.length - CHIPS_SHOWN}
            onPress={onOpen}
            stacked={stacked}
            title={title}
            unit={unit}
            width={width}
        />
    );
}

function NoDebtsCard({
    currency,
    showCents,
    stacked,
    width,
}: {
    currency: string;
    showCents: boolean;
    stacked: boolean;
    width: number;
}) {
    const t = useTranslation();
    const { language } = useLanguage();
    const colors = useColors();
    const hidden = use(AmountsHiddenContext);
    const items = useNewDebtItems();
    const title = t("debts.title");
    const figure = hidden ? maskedAmount(currency) : formatAmount(0, currency, showCents, language);
    const unit = t("debts.empty.owedToYou");

    return (
        <TapMenu accessibilityLabel={title} items={items}>
            <ShelfCard
                accessibilityLabel={`${title}, ${figure}, ${unit}`}
                cap={
                    <View className="shrink flex-row items-center gap-2.5">
                        {[t("debts.verb.lent"), t("debts.verb.borrowed")].map((start) => (
                            <View className="shrink flex-row items-center gap-0.5" key={start}>
                                <HugeiconsIcon color={colors.tint} icon={PlusSignIcon} size={START_GLYPH} />
                                <Text className="font-sans-medium text-label text-tint shrink" numberOfLines={1}>
                                    {start}
                                </Text>
                            </View>
                        ))}
                    </View>
                }
                figure={figure}
                figureClass="text-muted"
                stacked={stacked}
                title={title}
                unit={unit}
                width={width}
            />
        </TapMenu>
    );
}

function DebtsCard({
    debts,
    showCents,
    onOpen,
    stacked,
    width,
}: {
    debts: DebtsSummary;
    onOpen: () => void;
    showCents: boolean;
    stacked: boolean;
    width: number;
}) {
    const t = useTranslation();
    const { language } = useLanguage();
    const hidden = use(AmountsHiddenContext);
    const format = (amount: number) =>
        hidden ? maskedAmount(debts.currency) : formatSignedAmount(amount, debts.currency, showCents, language);
    const title = t("debts.title");
    let unit = t("log.shelf.youOwe");
    if (debts.due !== null) {
        unit = t("debts.overview.due", { amount: format(debts.due.total), days: DUE_WINDOW_DAYS });
    } else if (debts.owedToYou > 0) {
        unit = t("debts.overview.owedToYou", { amount: format(debts.owedToYou) });
    }
    const figure = format(debts.youOwe);

    return (
        <ShelfCard
            accessibilityLabel={`${title}, ${figure}, ${unit}`}
            figure={figure}
            onPress={onOpen}
            stacked={stacked}
            title={title}
            unit={unit}
            width={width}
        />
    );
}

interface LogShelfProps {
    accounts: readonly Account[];
    currency: string;
    debts: DebtsSummary | null;
    dues: readonly DuePayment[];
    nowMs: number;
    onOpenAccounts: () => void;
    onOpenDebts: () => void;
    onOpenSubscriptions: () => void;
    onOpenUpcoming: () => void;
    overview: AccountsOverview | null;
    rates: RateTable;
    showCents: boolean;
    /** Off when the person hid upcoming payments from the Log. */
    showUpcoming: boolean;
    /** The iPad summary pane: cards stack vertically at the pane's width and draw a flatter row. */
    stacked?: boolean;
    subscriptions: readonly SubscriptionSuggestion[];
    upcoming: readonly TransactionWithCategory[];
}

export function LogShelf({
    upcoming,
    accounts,
    overview,
    debts,
    dues,
    showUpcoming,
    currency,
    rates,
    showCents,
    nowMs,
    stacked = false,
    subscriptions,
    onOpenUpcoming,
    onOpenAccounts,
    onOpenDebts,
    onOpenSubscriptions,
}: LogShelfProps) {
    const largeText = useAccessibilityTextSize();
    const vertical = largeText || stacked;
    const { width: screen } = useScreenSize();
    const today = startOfDay(new Date(nowMs));
    const dueInWeek = dueBetween(dues, today, addDays(today, WEEK_AHEAD_DAYS));
    const hasUpcoming = upcoming.length > 0 || (showUpcoming && dueInWeek.length > 0);
    // Accounts and Debts always render, so only a third card needs the row to scroll.
    const cardCount = 2 + (subscriptions.length > 0 ? 1 : 0) + (hasUpcoming ? 1 : 0);
    const scrolls = !vertical && cardCount > 2;
    let width = (screen - 2 * GUTTER - GAP) / 2;
    if (vertical) {
        width = screen - 2 * GUTTER;
    } else if (scrolls) {
        width = WIDGET_SIZE;
    }

    const cards = (
        <>
            {subscriptions.length > 0 ? (
                <RepeatingCard
                    onOpen={onOpenSubscriptions}
                    stacked={stacked}
                    suggestions={subscriptions}
                    width={width}
                />
            ) : null}
            <AccountsCard
                accounts={accounts}
                currency={currency}
                onOpen={onOpenAccounts}
                overview={overview}
                showCents={showCents}
                stacked={stacked}
                width={width}
            />
            {hasUpcoming ? (
                <UpcomingCard
                    accounts={accounts}
                    currency={currency}
                    dues={dues}
                    nowMs={nowMs}
                    onOpen={onOpenUpcoming}
                    rates={rates}
                    rows={upcoming}
                    showCents={showCents}
                    stacked={stacked}
                    width={width}
                />
            ) : null}
            {debts === null ? (
                <NoDebtsCard currency={currency} showCents={showCents} stacked={stacked} width={width} />
            ) : (
                <DebtsCard debts={debts} onOpen={onOpenDebts} showCents={showCents} stacked={stacked} width={width} />
            )}
        </>
    );

    if (vertical) {
        return <View className={stacked ? "gap-2 pt-3 pb-2.5" : "gap-2.5 pt-1 pb-2.5"}>{cards}</View>;
    }
    return (
        <ScrollView
            // Vertical padding keeps the cards' shadow inside the scroll view's clip.
            contentContainerStyle={{ gap: GAP, paddingBottom: 10, paddingHorizontal: GUTTER, paddingTop: 4 }}
            decelerationRate="fast"
            horizontal
            scrollEnabled={scrolls}
            showsHorizontalScrollIndicator={false}
            snapToInterval={scrolls ? WIDGET_SIZE + GAP : undefined}
            style={{ marginHorizontal: -GUTTER }}
        >
            {cards}
        </ScrollView>
    );
}

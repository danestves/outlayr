import type { ExpenseContribution } from "@outlayr/money/budget-spent";
import { BUDGET_TYPE } from "@outlayr/money/budget-window";
import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import type { AccessibilityActionEvent } from "react-native";
import ReanimatedSwipeable from "react-native-gesture-handler/ReanimatedSwipeable";
import type { SwipeableMethods } from "react-native-gesture-handler/ReanimatedSwipeable";
import Animated from "react-native-reanimated";

import { ActionMenu } from "@/components/action-menu";
import type { ActionMenuItem } from "@/components/action-menu";
import { CategoryIconTile } from "@/components/category-icon-tile";
import { MonoLabel } from "@/components/mono-label";
import { Text } from "@/components/text";
import { cn } from "@/components/tw";
import { useDisplaySettings } from "@/contexts/display-settings-context";
import type { CategoryBudgetView } from "@/data/budgets";
import type { Burndown } from "@/domain/budget-burndown";
import { buildDaySlots, dayVerdictSentence } from "@/domain/budget-day-slots";
import { leftPerDay } from "@/domain/budget-math";
import { burndownVerdict } from "@/domain/budget-verdict";
import { formatAmount } from "@/domain/money";
import { useAccessibilityTextSize } from "@/hooks/use-accessibility-text-size";
import { useOverBudgetMoment } from "@/hooks/use-over-budget-moment";
import type { TranslateFn } from "@/i18n/context";
import { useLanguage, useTranslation } from "@/i18n/context";
import type { Language } from "@/i18n/languages";
import { swipeActivation } from "@/lib/swipe-activation";
import { useHaptics } from "@/lib/use-haptics";

import { timeLeftUnlessHeroShows } from "../time-left";
import { BudgetBurndownChart } from "./budget-burndown-chart";
import { BudgetDaySlots, drawsDaySlots } from "./budget-day-slots";

/** The fields a row draws: a category budget, or the overall one in the wide list. */
type BudgetRowView = Pick<
    CategoryBudgetView,
    "amount" | "id" | "leftover" | "name" | "overBudget" | "spent" | "type" | "window"
> &
    Partial<Pick<CategoryBudgetView, "color" | "emoji" | "icon">> & { categoryId?: string | null };

interface BudgetRowProps {
    budget: BudgetRowView;
    burndown: Burndown | null;
    /** The wide list's row: the detail pane beside it carries the chart and the verdict. */
    compact?: boolean;
    contributions: readonly ExpenseContribution[];
    currency: string;
    heroTimeLeft: string | null;
    /** The row's visible name when it is not the budget's own, e.g. the overall row's "All spending". */
    label?: string;
    menuItems?: readonly ActionMenuItem[];
    nowMs: number;
    onDelete: (id: string) => void;
    onPress: (id: string) => void;
    selected?: boolean;
    tile?: ReactNode;
}

/** Custom, so it surfaces in the rotor's Actions rather than replacing a tap. */
const DELETE_ACTION = "delete";

const SPARK_HEIGHT = 40;
const FALLBACK_COLOR = "#767676";
/** Full width of the 340pt list, cancelling the scroll content's 20pt gutter like the category rows do. */
export const SELECTED_ROW_CLASS = "bg-surface-secondary -mx-5 px-5";
const SELECTED_BLEED = 20;

export function BudgetRow({ compact = false, selected = false, ...rest }: BudgetRowProps) {
    return compact ? <CompactBudgetRow {...rest} selected={selected} /> : <FullBudgetRow {...rest} />;
}

function rowMeta(
    budget: BudgetRowView,
    currency: string,
    heroTimeLeft: string | null,
    now: Date,
    language: Language,
    t: TranslateFn,
    { omitTimeLeft = false }: { omitTimeLeft?: boolean } = {}
): string {
    const over = budget.overBudget;
    const isDay = budget.type === BUDGET_TYPE.day;
    const perDay = leftPerDay(budget.leftover, budget.window, now);
    return [
        t("budgets.spentOfLimit", {
            limit: formatAmount(budget.amount, currency, false, language),
            spent: formatAmount(budget.spent, currency, false, language),
        }),
        omitTimeLeft ? null : timeLeftUnlessHeroShows(budget, heroTimeLeft, now, t),
        over || isDay ? null : t("budgets.perDay", { amount: formatAmount(perDay, currency, false, language) }),
    ]
        .filter(Boolean)
        .join(" · ");
}

interface RowFrameProps {
    accessibilityHint?: string;
    accessibilityLabel?: string;
    accessibilityState?: { selected: boolean };
    budget: BudgetRowView;
    children: ReactNode;
    className?: string;
    menuItems?: readonly ActionMenuItem[];
    onDelete: (id: string) => void;
    onPress: (id: string) => void;
    selected?: boolean;
}

function RowFrame({
    accessibilityHint,
    accessibilityLabel,
    accessibilityState,
    budget,
    children,
    className,
    menuItems,
    onDelete,
    onPress,
    selected,
}: RowFrameProps) {
    const haptics = useHaptics();
    const t = useTranslation();
    const swipeRef = useRef<SwipeableMethods>(null);

    const renderRightActions = () => (
        <Pressable
            accessibilityLabel={t("budgets.row.deleteA11y", { name: budget.name })}
            accessibilityRole="button"
            className="bg-danger-fill my-1 ml-3 items-center justify-center rounded-xl px-6"
            onPress={() => {
                haptics("heavy");
                swipeRef.current?.close();
                onDelete(budget.id);
            }}
        >
            <Text className="font-sans-semibold text-subtitle text-white">{t("budgets.action.delete")}</Text>
        </Pressable>
    );

    return (
        <ReanimatedSwipeable
            {...swipeActivation}
            friction={2}
            onSwipeableWillOpen={() => {
                haptics("light");
            }}
            overshootRight={false}
            ref={swipeRef}
            renderRightActions={renderRightActions}
            rightThreshold={40}
            // The swipeable clips its child, so the selected ground bleeds to the pane edges from out here.
            containerStyle={selected ? { marginHorizontal: -SELECTED_BLEED } : undefined}
        >
            <Animated.View className="bg-background">
                <ActionMenu items={menuItems ?? []}>
                    <Pressable
                        // Delete otherwise lives only behind the swipe, a pan no assistive gesture can perform.
                        accessibilityActions={[
                            {
                                label: t("budgets.row.deleteA11y", { name: budget.name }),
                                name: DELETE_ACTION,
                            },
                        ]}
                        accessibilityHint={accessibilityHint}
                        accessibilityLabel={accessibilityLabel}
                        accessibilityRole="button"
                        accessibilityState={accessibilityState}
                        // The menu snapshots this row into its preview, so it carries its own ground.
                        className={className}
                        onAccessibilityAction={(event: AccessibilityActionEvent) => {
                            if (event.nativeEvent.actionName === DELETE_ACTION) {
                                onDelete(budget.id);
                            }
                        }}
                        onPress={() => onPress(budget.id)}
                    >
                        {children}
                    </Pressable>
                </ActionMenu>
            </Animated.View>
        </ReanimatedSwipeable>
    );
}

type CompactBudgetRowProps = Pick<
    BudgetRowProps,
    "budget" | "currency" | "heroTimeLeft" | "label" | "menuItems" | "nowMs" | "onDelete" | "onPress" | "tile"
> & { selected: boolean };

function CompactBudgetRow({
    budget,
    currency,
    heroTimeLeft,
    label,
    menuItems,
    nowMs,
    onDelete,
    onPress,
    selected,
    tile,
}: CompactBudgetRowProps) {
    const { showCents } = useDisplaySettings().state;
    const { language } = useLanguage();
    const t = useTranslation();
    const over = budget.overBudget;
    const name = label ?? budget.name;
    const crossedStyle = useOverBudgetMoment(budget.id, over, budget.window.start);
    const differenceLabel = formatAmount(Math.abs(budget.leftover), currency, showCents, language);
    // The compact column is narrow, so it keeps the spent-of-limit and drops the time left rather than truncating an
    // amount mid-figure.
    const baseMeta = rowMeta(budget, currency, heroTimeLeft, new Date(nowMs), language, t, { omitTimeLeft: true });
    // The compact row drops the amount's "over" suffix, so the meta line carries it.
    const meta = over ? `${baseMeta} · ${t("budgets.suffix.over")}` : baseMeta;
    const accessibilityLabel = over
        ? t("budgets.card.a11yOver", { amount: differenceLabel, name })
        : t("budgets.card.a11yLeft", { amount: differenceLabel, name });

    return (
        <RowFrame
            accessibilityHint={menuItems?.length ? t("budgets.row.actionsHint") : undefined}
            accessibilityLabel={accessibilityLabel}
            accessibilityState={{ selected }}
            budget={budget}
            className={cn(
                "bg-background flex-row items-center gap-3 rounded-xl py-2.5 active:opacity-70",
                selected && "bg-surface-secondary px-5"
            )}
            menuItems={menuItems}
            onDelete={onDelete}
            onPress={onPress}
            selected={selected}
        >
            {tile ?? (
                <CategoryIconTile
                    color={budget.color ?? FALLBACK_COLOR}
                    emoji={budget.emoji ?? null}
                    icon={budget.icon ?? null}
                    size={34}
                />
            )}
            <View className="min-w-0 flex-1 gap-0.5">
                <Text className="font-sans-semibold text-body text-foreground" numberOfLines={1}>
                    {name}
                </Text>
                <Text className="text-muted text-subtitle tabular-nums" numberOfLines={1}>
                    {meta}
                </Text>
            </View>
            <Animated.View className="shrink-0" style={crossedStyle}>
                <Text
                    className={cn(
                        "font-sans-semibold text-body tabular-nums",
                        over ? "text-over-budget" : "text-foreground"
                    )}
                    numberOfLines={1}
                >
                    {`${over ? "-" : ""}${differenceLabel}`}
                </Text>
            </Animated.View>
        </RowFrame>
    );
}

function FullBudgetRow({
    budget,
    burndown,
    contributions,
    currency,
    heroTimeLeft,
    label,
    menuItems,
    nowMs,
    onDelete,
    onPress,
}: Omit<BudgetRowProps, "compact" | "selected" | "tile">) {
    const { showCents } = useDisplaySettings().state;
    const { language } = useLanguage();
    const t = useTranslation();
    const stacked = useAccessibilityTextSize();
    const [sparkWidth, setSparkWidth] = useState(0);
    const over = budget.overBudget;
    const crossedStyle = useOverBudgetMoment(budget.id, over, budget.window.start);
    const now = new Date(nowMs);
    const isDay = budget.type === BUDGET_TYPE.day;
    const daySlots = isDay
        ? buildDaySlots(contributions, {
              categoryId: budget.categoryId ?? null,
              limit: budget.amount,
              now: new Date(nowMs),
              window: budget.window,
          })
        : null;
    const dayVerdict = daySlots ? dayVerdictSentence(daySlots, budget.name, t) : null;
    const verdict = dayVerdict ?? (burndown && !isDay ? burndownVerdict(burndown, currency, language, t) : null);
    const differenceLabel = formatAmount(Math.abs(budget.leftover), currency, showCents, language);
    const meta = rowMeta(budget, currency, heroTimeLeft, now, language, t);

    return (
        <RowFrame
            accessibilityHint={menuItems?.length ? t("budgets.row.actionsHint") : undefined}
            budget={budget}
            className="bg-background gap-2 py-3.5 active:opacity-70"
            menuItems={menuItems}
            onDelete={onDelete}
            onPress={onPress}
        >
            <View className={stacked ? "items-start gap-1" : "flex-row items-center gap-2"}>
                <Text
                    className={cn("font-sans-semibold text-body text-foreground", !stacked && "flex-1")}
                    numberOfLines={stacked ? undefined : 1}
                >
                    {label ?? budget.name}
                </Text>
                <Animated.View style={crossedStyle}>
                    <Text
                        className={cn(
                            "tabular-nums",
                            "font-sans-semibold text-body",
                            over ? "text-over-budget" : "text-foreground"
                        )}
                        numberOfLines={1}
                    >
                        {differenceLabel}
                        <Text className="font-sans-medium text-label text-muted">
                            {` ${over ? t("budgets.suffix.over") : t("budgets.suffix.left")}`}
                        </Text>
                    </Text>
                </Animated.View>
            </View>
            {daySlots && drawsDaySlots(daySlots) ? (
                <BudgetDaySlots
                    categoryId={budget.categoryId ?? null}
                    className="pt-0"
                    compact
                    contributions={contributions}
                    currency={currency}
                    limit={budget.amount}
                    nowMs={nowMs}
                    tint={budget.color ?? FALLBACK_COLOR}
                    window={budget.window}
                />
            ) : null}
            {isDay || !burndown ? null : (
                <View
                    onLayout={(event) => setSparkWidth(event.nativeEvent.layout.width)}
                    style={{ height: SPARK_HEIGHT }}
                >
                    {sparkWidth > 0 ? (
                        <BudgetBurndownChart
                            burndown={burndown}
                            height={SPARK_HEIGHT}
                            limit={budget.amount}
                            thumbnail
                            width={sparkWidth}
                        />
                    ) : null}
                </View>
            )}
            <MonoLabel numberOfLines={stacked ? undefined : 1}>{meta}</MonoLabel>
            {verdict ? <Text className="text-foreground text-label">{verdict}</Text> : null}
        </RowFrame>
    );
}

import type { Period, SoldPeriod } from "@outlayr/money/pro-catalog";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";

import { BusyText } from "@/components/busy-text";
import { MonoLabel } from "@/components/mono-label";
import { Text } from "@/components/text";
import type { Plan } from "@/domain/pro-plans";
import { useLongWait } from "@/hooks/use-long-wait";
import type { TranslationKey } from "@/i18n/catalog";
import { useTranslation } from "@/i18n/context";
import type { TranslateFn } from "@/i18n/context";

import { PAYWALL } from "./paywall-palette";
import { splitAroundPrice } from "./trial-copy";

export interface PlanChoicesProps {
    disabled: boolean;
    empty: boolean;
    onRetry: () => void;
    onSelect: (period: SoldPeriod) => void;
    plans: readonly Plan[] | null;
    selected: Period | null;
}

const PERIOD_NAME = {
    annual: "pro.plan.annual",
    monthly: "pro.plan.monthly",
} as const satisfies Record<SoldPeriod, TranslationKey>;

const PERIOD_UNIT = {
    annual: "pro.plan.perYearBare",
    monthly: "pro.plan.perMonthBare",
} as const satisfies Record<SoldPeriod, TranslationKey>;

const SPINNER_HEIGHT = 138;

function noteOf(plan: Plan, t: TranslateFn): string | null {
    if (plan.period !== "annual") {
        return null;
    }
    const parts = [
        plan.savingsPercent === null ? null : t("pro.plan.save", { percent: plan.savingsPercent }),
        plan.perMonth === null ? null : t("pro.plan.perMonth", { price: plan.perMonth }),
    ].filter((part): part is string => part !== null);
    return parts.length === 0 ? null : parts.join(" · ");
}

function PlanRow({
    disabled,
    onSelect,
    plan,
    selected,
}: {
    disabled: boolean;
    onSelect: () => void;
    plan: Plan;
    selected: boolean;
}) {
    const t = useTranslation();
    const name = t(PERIOD_NAME[plan.period]);
    const note = noteOf(plan, t);
    const unit = t(PERIOD_UNIT[plan.period]);
    const { trial } = plan;
    const savings = plan.savingsPercent === null ? null : t("pro.plan.save", { percent: plan.savingsPercent });
    const trialLine = trial === null ? null : t("pro.plan.trialThen", { days: trial.days, price: plan.priceString });
    const label = trialLine === null ? [name, note, plan.priceString, unit] : [name, trialLine, savings];
    const split = trialLine === null ? null : splitAroundPrice(trialLine, plan.priceString);
    let detail: ReactNode = null;
    if (trialLine === null) {
        detail =
            note === null ? null : (
                <Text className="text-micro tracking-eyebrow font-mono uppercase" style={{ color: PAYWALL.good }}>
                    {note}
                </Text>
            );
    } else {
        detail = (
            <Text className="font-sans-bold text-[14px] leading-[19px]" style={{ color: PAYWALL.ink }}>
                {split === null ? (
                    trialLine
                ) : (
                    <>
                        {split.before}
                        <Text className="font-extrabold">{split.price}</Text>
                        {split.after}
                    </>
                )}
            </Text>
        );
    }
    let aside: ReactNode = (
        <View style={{ alignItems: "baseline", flexDirection: "row", gap: 6 }}>
            <Text
                adjustsFontSizeToFit
                // One size for every row, so selecting a plan never reflows its neighbours.
                className="font-sans-bold text-[19px] leading-[24px] tracking-tight"
                minimumFontScale={0.6}
                numberOfLines={1}
                style={{ color: PAYWALL.ink, fontVariant: ["tabular-nums"] }}
            >
                {plan.priceString}
            </Text>
            <Text className="text-micro tracking-eyebrow font-mono uppercase" style={{ color: PAYWALL.faint }}>
                {unit}
            </Text>
        </View>
    );
    if (trialLine !== null) {
        aside =
            savings === null ? null : (
                <Text className="text-micro tracking-eyebrow font-mono uppercase" style={{ color: PAYWALL.good }}>
                    {savings}
                </Text>
            );
    }
    return (
        <Pressable
            accessibilityLabel={label.filter(Boolean).join(", ")}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected, disabled }}
            disabled={disabled}
            onPress={onSelect}
            style={{
                alignItems: "center",
                backgroundColor: selected ? PAYWALL.indigoWash : undefined,
                borderRadius: 14,
                flexDirection: "row",
                gap: 12,
                minHeight: 50,
                paddingHorizontal: 12,
            }}
            testID={`paywall-plan-${plan.period}`}
        >
            <View
                style={{
                    alignItems: "center",
                    borderColor: selected ? PAYWALL.indigo : PAYWALL.radio,
                    borderRadius: 11,
                    borderWidth: 2,
                    height: 22,
                    justifyContent: "center",
                    width: 22,
                }}
            >
                {selected ? (
                    <View style={{ backgroundColor: PAYWALL.indigo, borderRadius: 5, height: 10, width: 10 }} />
                ) : null}
            </View>
            <View style={{ flex: 1, gap: 1 }}>
                <Text className="text-body font-sans-bold" style={{ color: PAYWALL.ink }}>
                    {name}
                </Text>
                {detail}
            </View>
            {aside}
        </Pressable>
    );
}

/** The plans as radio rows; the wait and the retry stay inside the dock so the pinned CTA never leaves the screen. */
export function PlanChoices({ disabled, empty, onRetry, onSelect, plans, selected }: PlanChoicesProps) {
    const t = useTranslation();
    const slow = useLongWait(plans === null && !empty);

    if (empty) {
        return (
            <View style={{ alignItems: "center", gap: 8, justifyContent: "center", minHeight: SPINNER_HEIGHT }}>
                <Text className="text-subtitle text-center" style={{ color: PAYWALL.muted }}>
                    {t("pro.unavailable")}
                </Text>
                <Pressable accessibilityRole="button" onPress={onRetry} testID="paywall-retry">
                    <MonoLabel className="text-foreground">{t("pro.retry")}</MonoLabel>
                </Pressable>
            </View>
        );
    }
    if (plans === null) {
        return (
            <View style={{ alignItems: "center", justifyContent: "center", minHeight: SPINNER_HEIGHT }}>
                {slow ? (
                    <BusyText className="text-subtitle" color={PAYWALL.ink}>
                        {t("pro.plan.loading")}
                    </BusyText>
                ) : null}
            </View>
        );
    }
    return (
        <View accessibilityRole="radiogroup">
            {plans.map((plan) => (
                <PlanRow
                    disabled={disabled}
                    key={plan.period}
                    onSelect={() => onSelect(plan.period)}
                    plan={plan}
                    selected={plan.period === selected}
                />
            ))}
        </View>
    );
}

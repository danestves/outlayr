import type { Period } from "@outlayr/money/pro-catalog";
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

export interface PlanChoicesProps {
    disabled: boolean;
    empty: boolean;
    onRetry: () => void;
    onSelect: (period: Period) => void;
    plans: readonly Plan[] | null;
    selected: Period | null;
}

const PERIOD_NAME = {
    annual: "pro.plan.annual",
    lifetime: "pro.plan.lifetime",
    monthly: "pro.plan.monthly",
} as const satisfies Record<Period, TranslationKey>;

const PERIOD_UNIT = {
    annual: "pro.plan.perYearBare",
    lifetime: "pro.plan.once",
    monthly: "pro.plan.perMonthBare",
} as const satisfies Record<Period, TranslationKey>;

const SPINNER_HEIGHT = 138;

function noteOf(plan: Plan, t: TranslateFn): string | null {
    if (plan.period === "lifetime") {
        return t("pro.v2.plan.payOnce");
    }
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
    return (
        <Pressable
            accessibilityLabel={[name, note, plan.priceString, unit].filter(Boolean).join(", ")}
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
                {note === null ? null : (
                    <Text className="text-micro tracking-eyebrow font-mono uppercase" style={{ color: PAYWALL.good }}>
                        {note}
                    </Text>
                )}
            </View>
            <View style={{ alignItems: "baseline", flexDirection: "row", gap: 6 }}>
                <Text
                    adjustsFontSizeToFit
                    className={
                        selected
                            ? "font-sans-bold text-[24px] leading-[30px] tracking-tight"
                            : "font-sans-semibold text-[17px] leading-[22px]"
                    }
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

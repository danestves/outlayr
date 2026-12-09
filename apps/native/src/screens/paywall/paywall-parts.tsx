import type { SoldTier } from "@outlayr/money/pro-catalog";
import { useId } from "react";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from "react-native-svg";

import { BusyText } from "@/components/busy-text";
import { Text } from "@/components/text";
import type { Plan, Plans } from "@/domain/pro-plans";
import { useTranslation } from "@/i18n/context";
import type { TranslateFn } from "@/i18n/context";

import { BANKING_ROWS, PRO_ROWS } from "./feature-rows";
import { FeatureIcon, TileCheck } from "./paywall-icons";
import { PAYWALL } from "./paywall-palette";
import type { PaywallMode } from "./sale-state";

export const TILE_HEIGHT = 132;

export interface BandCopy {
    eyebrow: string;
    heading: string;
    sub: string;
}

export interface PaywallKeep {
    detail: string;
    /** The first two picks' domains, in the order they were made. */
    domains: readonly (string | null)[];
    title: string;
}

/** The onboarding offer's ledger-derived copy, resolved by the caller so the paywall reads no meta. */
export interface PaywallPersonal {
    heading: string;
    keep?: PaywallKeep;
    sub: string;
}

/** The tier's "from" figure: the annual plan's own per-month price, else the monthly one. */
export function fromPrice(plans: Plans | null, tier: SoldTier): string | null {
    const choices = plans?.[tier] ?? [];
    const annual = choices.find((plan) => plan.period === "annual");
    if (annual?.perMonth != null) {
        return annual.perMonth;
    }
    return choices.find((plan) => plan.period === "monthly")?.priceString ?? null;
}

export function BandGlow() {
    const id = useId().replaceAll(/[^a-zA-Z0-9]/g, "");
    return (
        <Svg height={360} style={{ position: "absolute", right: -70, top: -40 }} width={360}>
            <Defs>
                <RadialGradient cx="50%" cy="50%" id={id} r="50%">
                    <Stop offset="0" stopColor={PAYWALL.orangeGlow} />
                    <Stop offset="0.66" stopColor={PAYWALL.orange} />
                    <Stop offset="1" stopColor={PAYWALL.orange} />
                </RadialGradient>
            </Defs>
            <Circle cx={180} cy={180} fill={`url(#${id})`} r={180} />
        </Svg>
    );
}

export function TierTile({
    current,
    grow = false,
    onPress,
    price,
    selected,
    stacked,
    tier,
}: {
    current: boolean;
    grow?: boolean;
    onPress: () => void;
    price: string | null;
    selected: boolean;
    stacked: boolean;
    tier: SoldTier;
}) {
    const t = useTranslation();
    const name = tier === "pro" ? t("pro.v2.tile.pro") : t("pro.v2.tile.proBanking");
    const ink = selected ? PAYWALL.surface : PAYWALL.ink;
    const quiet = selected ? PAYWALL.creamDeep : PAYWALL.faint;
    const priceLine = price === null ? null : t("pro.v2.tile.from", { price });
    let priceNote: ReactNode = null;
    if (current) {
        priceNote = (
            <Text className="text-micro tracking-eyebrow font-mono uppercase" style={{ color: quiet }}>
                {t("pro.v2.tile.current")}
            </Text>
        );
    } else if (priceLine !== null) {
        priceNote = (
            <Text
                adjustsFontSizeToFit
                className="text-micro tracking-eyebrow font-mono uppercase"
                minimumFontScale={0.7}
                numberOfLines={1}
                style={{ color: quiet }}
            >
                {priceLine}
            </Text>
        );
    }
    let indicator: ReactNode = (
        <View
            style={{
                borderColor: PAYWALL.radio,
                borderRadius: 12,
                borderWidth: 2,
                height: 24,
                position: "absolute",
                right: 14,
                top: 14,
                width: 24,
            }}
        />
    );
    if (current) {
        indicator = null;
    } else if (selected) {
        indicator = (
            <View style={{ position: "absolute", right: 12, top: 12 }}>
                <TileCheck size={24} />
            </View>
        );
    }
    return (
        <Pressable
            accessibilityLabel={[name, current ? t("pro.v2.tile.current") : priceLine].filter(Boolean).join(", ")}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected, disabled: current, selected }}
            disabled={current}
            onPress={onPress}
            style={{
                backgroundColor: selected ? PAYWALL.ink : PAYWALL.surface,
                borderColor: selected ? PAYWALL.ink : PAYWALL.ring,
                borderRadius: 22,
                borderWidth: 1.5,
                // The modal's narrower panel wraps the tier copy, so a wide tile grows instead of clipping.
                ...(stacked
                    ? { minHeight: TILE_HEIGHT }
                    : { flex: 1, height: grow ? undefined : TILE_HEIGHT, minHeight: TILE_HEIGHT }),
                paddingHorizontal: 14,
                paddingVertical: 12,
            }}
            testID={`paywall-tile-${tier}`}
        >
            <FeatureIcon name={tier === "pro" ? "sync" : "bank"} size={58} />
            <View style={{ marginTop: 6 }}>
                <Text className="font-sans-bold text-[17px] leading-[22px]" style={{ color: ink }}>
                    {name}
                </Text>
                {priceNote}
            </View>
            {indicator}
        </Pressable>
    );
}

export function KeepLine() {
    const t = useTranslation();
    return (
        <View
            style={{
                alignItems: "center",
                flexDirection: "row",
                gap: 7,
                justifyContent: "center",
                marginTop: 10,
                paddingHorizontal: 12,
            }}
        >
            <Svg height={15} viewBox="0 0 16 16" width={15}>
                <Path
                    d="M2 8.6 6 12.6 14 3.6"
                    fill="none"
                    stroke={PAYWALL.good}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                />
            </Svg>
            <Text className="shrink text-[12.5px] leading-[17px]" style={{ color: PAYWALL.muted }}>
                {t("pro.v2.keep")}
            </Text>
        </View>
    );
}

export function TrialTerms({ plan }: { plan: Plan | null }) {
    const t = useTranslation();
    if (plan?.trial == null) {
        return null;
    }
    return (
        <Text className="pt-2 text-center text-[12.5px] leading-[17px]" style={{ color: PAYWALL.muted }}>
            {t("pro.v2.trialTerms", { price: plan.priceString })}
        </Text>
    );
}

export function Cta({
    busy = false,
    busyLabel,
    disabled,
    label,
    onPress,
    testID,
}: {
    busy?: boolean;
    busyLabel: string;
    disabled: boolean;
    label: string;
    onPress: () => void;
    testID: string;
}) {
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityState={{ busy, disabled }}
            disabled={disabled}
            onPress={onPress}
            style={{
                alignItems: "center",
                backgroundColor: PAYWALL.indigo,
                borderRadius: 26,
                height: 52,
                justifyContent: "center",
                marginTop: 8,
                opacity: disabled && !busy ? 0.64 : 1,
            }}
            testID={testID}
        >
            {busy ? (
                <BusyText className="font-sans-bold text-[16.5px]" color={PAYWALL.surface}>
                    {busyLabel}
                </BusyText>
            ) : (
                <Text className="font-sans-bold text-[16.5px]" style={{ color: PAYWALL.surface }}>
                    {label}
                </Text>
            )}
        </Pressable>
    );
}

export function Dock({ children }: { children: ReactNode }) {
    const insets = useSafeAreaInsets();
    return (
        <View
            style={{
                backgroundColor: PAYWALL.surface,
                borderColor: PAYWALL.line,
                borderTopLeftRadius: 26,
                borderTopRightRadius: 26,
                borderTopWidth: 1,
                paddingBottom: insets.bottom + 8,
                paddingHorizontal: 20,
                paddingTop: 10,
            }}
        >
            {children}
        </View>
    );
}

export function ctaLabelOf(plan: Plan | null, mode: PaywallMode, t: TranslateFn): string {
    if (plan === null) {
        return t("common.continue");
    }
    if (mode !== "upgrade" && plan.trial !== null) {
        return t("pro.v2.cta.startTrial", { days: plan.trial.days });
    }
    const price = plan.priceString;
    if (mode === "upgrade") {
        return plan.period === "annual"
            ? t("pro.v2.cta.switchYear", { price })
            : t("pro.v2.cta.switchMonth", { price });
    }
    if (plan.period === "annual") {
        return t("pro.v2.cta.subscribeYear", { price });
    }
    return t("pro.v2.cta.subscribeMonth", { price });
}

export function rowsOf(tier: SoldTier | null) {
    return tier === "pro_banking" ? BANKING_ROWS : PRO_ROWS;
}

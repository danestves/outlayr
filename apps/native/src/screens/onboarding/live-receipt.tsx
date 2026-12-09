import { View } from "react-native";
import Animated, { Keyframe, LayoutAnimationConfig, LinearTransition, useReducedMotion } from "react-native-reanimated";
import { useCSSVariable } from "uniwind";

import { EASE_OUT } from "@/components/first-run-motion";
import type { FirstRunOri } from "@/components/first-run-parts";
import { Ori, ORI_HEADROOM } from "@/components/ori";
import { useTranslation } from "@/i18n/context";
import { useIsDark } from "@/theme/use-is-dark";

import { DashedRule, ReceiptHeader, ReceiptRow, RECEIPT_SLOT_HEIGHT, useReceiptLines } from "./receipt-parts";

const ORI_SIZE = 120;
const PAPER_MAX_WIDTH = 360;
const CARET_HEIGHT = 14;
const CARET_WIDTH = 7;

const ORDER = ["goal", "money", "entry", "month"] as const;

export type ReceiptThrough = (typeof ORDER)[number] | "done";

export interface LiveReceiptProps {
    /** The through line's text while it is still being typed or picked. */
    live?: { label?: string; value: string } | null;
    /** The month's figure, for the steps after spend. */
    month?: number;
    ori: FirstRunOri;
    through: ReceiptThrough;
}

const LIVE_IN = new Keyframe({
    0: { opacity: 0, transform: [{ translateY: -8 }] },
    100: { easing: EASE_OUT, opacity: 1, transform: [{ translateY: 0 }] },
}).duration(200);

const PAPER_GROW = LinearTransition.duration(240).easing(EASE_OUT);

/** The plan's receipt, printed up to the step being answered, with its last line still live. */
export function LiveReceipt({ live, month = 0, ori, through }: LiveReceiptProps) {
    const reduced = useReducedMotion();
    const dark = useIsDark();
    const t = useTranslation();
    const lines = useReceiptLines({ amount: month });
    // SAFETY: both are declared in global.css for both schemes, so they always resolve.
    const [ink, vermilion] = useCSSVariable(["--color-fr-paper-ink", "--color-fr-vermilion"]) as [string, string];

    const labels: Record<(typeof ORDER)[number], string> = {
        entry: lines.firstLabel ?? "",
        goal: t("onboarding.plan.goal"),
        money: t("onboarding.plan.money"),
        month: t("onboarding.plan.month"),
    };
    const values: Record<(typeof ORDER)[number], string | null> = {
        entry: lines.firstValue,
        goal: lines.goalValue,
        money: lines.moneyValue,
        month: lines.monthValue,
    };
    const stop = through === "done" ? ORDER.length : ORDER.indexOf(through);
    const saved = ORDER.slice(0, stop).filter((step) => labels[step] !== "" && values[step] !== null);

    const shadow = dark
        ? undefined
        : {
              elevation: 2,
              shadowColor: "#000000",
              shadowOffset: { height: 6, width: 0 },
              shadowOpacity: 0.08,
              shadowRadius: 12,
          };

    return (
        <View className="w-full items-center">
            <View className="w-full items-center" style={styles.receipt}>
                <View className="justify-end" style={styles.ori}>
                    <Ori {...ori} size={ORI_SIZE} />
                </View>
                <View className="bg-fr-ink w-full rounded-full" style={{ height: RECEIPT_SLOT_HEIGHT }} />
                <Animated.View
                    className="bg-fr-paper w-full px-4 pt-4 pb-5"
                    layout={reduced ? undefined : PAPER_GROW}
                    style={shadow}
                >
                    <ReceiptHeader label={t("onboarding.plan.title")} />
                    <View className="py-2">
                        <DashedRule ink={ink} />
                    </View>
                    {/* Printed lines must not replay their entrance as each step mounts. */}
                    <LayoutAnimationConfig skipEntering>
                        {saved.map((step) => (
                            <ReceiptRow iconColor={ink} key={step} label={labels[step]} value={values[step] ?? ""} />
                        ))}
                    </LayoutAnimationConfig>
                    {through === "done" ? null : (
                        <Animated.View entering={reduced ? undefined : LIVE_IN}>
                            <ReceiptRow
                                iconColor={ink}
                                label={live?.label ?? labels[through]}
                                trailing={
                                    <View
                                        style={{
                                            backgroundColor: vermilion,
                                            height: CARET_HEIGHT,
                                            width: CARET_WIDTH,
                                        }}
                                    />
                                }
                                value={live?.value ?? ""}
                                valueClassName="text-fr-paper-total"
                            />
                        </Animated.View>
                    )}
                </Animated.View>
            </View>
        </View>
    );
}

const styles = {
    ori: { height: ORI_SIZE * ORI_HEADROOM },
    receipt: { maxWidth: PAPER_MAX_WIDTH },
} as const;

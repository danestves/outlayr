import ArrowDown01Icon from "@hugeicons-pro/core-stroke-rounded/ArrowDown01Icon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import { useState } from "react";
import type { ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";

import { BusyText } from "@/components/busy-text";
import { GlassButton } from "@/components/glass-button";
import { Text } from "@/components/text";
import { cn } from "@/components/tw";
import { formatAmount } from "@/domain/money";
import { useLanguage, useTranslation } from "@/i18n/context";
import { ScreenPane } from "@/navigation/screen-frame";
import { SANS_BY_WEIGHT } from "@/theme/body-fonts";
import { useColors } from "@/theme/use-colors";

import { useKeyboardShown } from "./stage/use-keyboard-shown";

const LEFT_PANE_MAX = 500;
const RIGHT_PANE = 208;
const RIGHT_GAP = 32;
const RULE_GAP = 24;
// The panes row's `pt-2`.
const PANES_TOP = 8;
const AMOUNT_FIGURE = 40;
const CURRENCY_CHEVRON = 16;

interface WideTransactionLayoutProps {
    cta: ReactNode;
    pad: ReactNode;
    sentence: ReactNode;
    stage: ReactNode;
    /** A step that must show whole (its own pad, or a footer action) keeps its height on the card; lists fill. */
    stageMeasured: boolean;
    /** The stage holds the field being typed in, so the sentence makes way for it over the keyboard. */
    stageTypes: boolean;
    /** Clears the screen's transparent header: the title and close sit at the same top as the phone form's
     * hero rest. */
    top: number;
}

/** Sentence over a stage pane and a docked pad, as on iPhone Duo's open display. */
export function WideTransactionLayout({
    cta,
    pad,
    sentence,
    stage,
    stageMeasured,
    stageTypes,
    top,
}: WideTransactionLayoutProps) {
    const keyboardShown = useKeyboardShown();
    const { separator } = useColors();
    const [dockHeight, setDockHeight] = useState(0);
    const [stageHeight, setStageHeight] = useState(0);
    const panesHeight = Math.max(dockHeight, stageMeasured ? stageHeight : 0) + PANES_TOP;
    return (
        <View className="bg-background flex-1 px-5 pb-6" style={{ paddingTop: top }}>
            {/* Repeat and note lines grow the sentence, so it scrolls before it pushes the pad past the card. */}
            <ScrollView
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                style={[styles.sentence, stageTypes && keyboardShown && styles.hidden]}
            >
                {sentence}
            </ScrollView>
            <View className="flex-1 flex-row pt-2" style={{ minHeight: panesHeight }}>
                <ScreenPane style={styles.left}>
                    <View
                        onLayout={({ nativeEvent: { layout } }) => setStageHeight(layout.height)}
                        style={stageMeasured ? undefined : styles.fill}
                    >
                        {stage}
                    </View>
                </ScreenPane>
                <View style={[styles.separator, { backgroundColor: separator }]} />
                <View style={styles.rightGap}>
                    <ScreenPane style={styles.right}>
                        <View onLayout={({ nativeEvent: { layout } }) => setDockHeight(layout.height)}>
                            {pad}
                            <View className="pt-4">{cta}</View>
                        </View>
                    </ScreenPane>
                </View>
            </View>
        </View>
    );
}

/** The amount stage's left body: the pad lives in the right pane, so the figure and its currency sit here. */
export function WideAmountStage({
    amount,
    code,
    onChangeCurrency,
}: {
    amount: number;
    code: string;
    onChangeCurrency: () => void;
}) {
    const t = useTranslation();

    return (
        <View className="gap-4">
            <Text className="text-body text-muted font-sans">{t("transaction.field.amount")}</Text>
            <AmountFigure amount={amount} code={code} />
            <AmountCurrencyButton code={code} onPress={onChangeCurrency} />
        </View>
    );
}

/** The amount, shrinking to stay on one line wherever a layout puts it. */
export function AmountFigure({ amount, code, fontSize = 56 }: { amount: number; code: string; fontSize?: number }) {
    const { foreground } = useColors();
    const { language } = useLanguage();

    return (
        <Text
            adjustsFontSizeToFit
            numberOfLines={1}
            style={{ color: foreground, fontFamily: SANS_BY_WEIGHT[500], fontSize, fontWeight: "500" }}
        >
            {formatAmount(amount, code, true, language)}
        </Text>
    );
}

export function AmountCurrencyButton({ code, onPress }: { code: string; onPress: () => void }) {
    const { muted } = useColors();
    const t = useTranslation();

    return (
        <GlassButton
            accessibilityLabel={t("transaction.amount.changeCurrency")}
            accessibilityValue={{ text: code }}
            className="min-h-[42px] self-start rounded-full pr-3 pl-4"
            onPress={onPress}
        >
            <Text className="text-callout text-foreground tracking-eyebrow font-mono-medium">{code}</Text>
            <HugeiconsIcon color={muted} icon={ArrowDown01Icon} size={CURRENCY_CHEVRON} />
        </GlassButton>
    );
}

/** What the right pane shows instead of the pad while a step owns the keyboard or its own pad. */
export function WideAmountFigure({ amount, code, label }: { amount: number; code: string; label: string }) {
    return (
        <View>
            <View className="items-center pt-2">
                <Text className="text-body text-muted font-sans">{label}</Text>
            </View>
            <View className="min-h-14 items-center justify-center px-2 pt-2 pb-6">
                <AmountFigure amount={amount} code={code} fontSize={AMOUNT_FIGURE} />
            </View>
        </View>
    );
}

export function WideSubmit({
    busy,
    label,
    onPress,
    ready,
}: {
    busy: boolean;
    label: string;
    onPress: () => void;
    ready: boolean;
}) {
    const colors = useColors();
    const ink = ready ? colors.background : colors.muted;

    return (
        <Pressable
            accessibilityRole="button"
            accessibilityState={{ busy }}
            className={cn(
                "min-h-[48px] items-center justify-center rounded-full px-4 active:opacity-80",
                ready ? "bg-foreground" : "bg-surface-secondary"
            )}
            onPress={onPress}
        >
            {busy ? (
                <BusyText className="font-sans-semibold text-callout text-center" color={ink}>
                    {label}
                </BusyText>
            ) : (
                <Text
                    className={cn(
                        "font-sans-semibold text-callout text-center",
                        ready ? "text-background" : "text-muted"
                    )}
                >
                    {label}
                </Text>
            )}
        </Pressable>
    );
}

/** A step's own header action, such as the end date's "Never". */
export function WideStageRightAction({ label, onPress }: { label: string; onPress: () => void }) {
    return (
        <GlassButton accessibilityLabel={label} className="min-h-[38px] rounded-full px-4" onPress={onPress}>
            <Text className="font-sans-semibold text-subtitle text-tint">{label}</Text>
        </GlassButton>
    );
}

/** A stage's own action, such as rate's "Done" or the empty account step's "Create Account". */
export function WideStageAction({
    label,
    onPress,
    tone = "primary",
}: {
    label: string;
    onPress: () => void;
    tone?: "muted" | "primary";
}) {
    return (
        <Pressable
            accessibilityLabel={label}
            accessibilityRole="button"
            className={cn(
                "mt-4 min-h-[48px] items-center justify-center rounded-[14px] px-4 py-2 active:opacity-80",
                tone === "primary" ? "bg-tint" : "bg-surface-secondary"
            )}
            onPress={onPress}
        >
            <Text
                className={cn(
                    "font-sans-semibold text-callout text-center",
                    tone === "primary" ? "text-accent-foreground" : "text-muted"
                )}
            >
                {label}
            </Text>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    fill: { flex: 1 },
    hidden: { display: "none" },
    left: { flex: 1, maxWidth: LEFT_PANE_MAX },
    right: { width: RIGHT_PANE },
    sentence: { flexGrow: 0, flexShrink: 1 },
    rightGap: { paddingLeft: RIGHT_GAP, width: RIGHT_GAP + RIGHT_PANE },
    separator: { marginLeft: RULE_GAP, width: StyleSheet.hairlineWidth },
});

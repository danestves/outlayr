import type { ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import { AmountNumpad } from "@/components/amount-numpad";
import { Text } from "@/components/text";
import { useTranslation } from "@/i18n/context";
import { ScreenPane, useScreenSize } from "@/navigation/screen-frame";
import { useColors } from "@/theme/use-colors";

import { useKeyboardShown } from "./stage/use-keyboard-shown";
import { AmountCurrencyButton, AmountFigure } from "./wide-layout";

const PAD_SIDE = 20;
const PAD_RULE_GAP = 24;
// The right column's own padding is part of the width, so its keys line up with the submit button.
const PAD_RIGHT_COLUMN = 312;

const PAD_RIGHT_INSET = 32;
const PAD_KEY_SIZE = 72;
const PAD_KEY_RADIUS = 20;
const PAD_GLYPH_SIZE = 28;
const STAGE_MIN_HEIGHT = 280;

/** The left column's inner width once the card's insets, the rule and the right column are taken out. */
export function padLeftWidth(screenWidth: number): number {
    return Math.max(screenWidth - PAD_SIDE * 2 - PAD_RULE_GAP - PAD_RIGHT_COLUMN - StyleSheet.hairlineWidth, 0);
}

interface PadTransactionLayoutProps {
    /** The amount shown over the keys. */
    amount: number;
    code: string;
    cta: ReactNode;
    minorUnits: number;
    onChangeAmount: (next: string) => void;
    onChangeCurrency: () => void;
    /** A step that owns the keyboard or a pad keeps the keys away, so the submit stays above it. */
    padHidden: boolean;
    sentence: ReactNode;
    stage: ReactNode;
    /** A step that must show whole (its own pad, or a footer action) keeps its height; lists fill. */
    stageMeasured: boolean;
    /** The stage holds the field being typed in, so the sentence makes way for it over the keyboard. */
    stageTypes: boolean;
    /** Clears the screen's transparent header. */
    top: number;
    /** The raw numpad string, so a pressed key builds on what the pad last showed. */
    value: string;
}

/** Sentence over the stage, with the amount and its keys in a full-height column on the right. */
export function PadTransactionLayout({
    amount,
    code,
    cta,
    minorUnits,
    onChangeAmount,
    onChangeCurrency,
    padHidden,
    sentence,
    stage,
    stageMeasured,
    stageTypes,
    top,
    value,
}: PadTransactionLayoutProps) {
    const keyboardShown = useKeyboardShown();
    const { separator } = useColors();
    const { width: screenWidth } = useScreenSize();
    const t = useTranslation();
    const keysShown = !padHidden && !keyboardShown;

    return (
        <View className="bg-background flex-1 pb-6" style={{ paddingHorizontal: PAD_SIDE, paddingTop: top }}>
            <View className="flex-1 flex-row">
                <ScreenPane style={styles.left} width={padLeftWidth(screenWidth)}>
                    {/* The sentence shrinks before it pushes the stage out of the card. */}
                    <ScrollView
                        keyboardShouldPersistTaps="handled"
                        showsVerticalScrollIndicator={false}
                        style={[styles.sentence, stageTypes && keyboardShown && styles.hidden]}
                    >
                        {sentence}
                    </ScrollView>
                    <View className="pt-5" style={stageMeasured ? undefined : styles.fill}>
                        {stage}
                    </View>
                </ScreenPane>
                <View style={[styles.separator, { backgroundColor: separator }]} />
                <View style={styles.right}>
                    <View className="flex-row items-center justify-between">
                        <Text className="text-body text-muted font-sans">{t("transaction.field.amount")}</Text>
                        <AmountCurrencyButton code={code} onPress={onChangeCurrency} />
                    </View>
                    <View className="pt-2">
                        <AmountFigure amount={amount} code={code} />
                    </View>
                    {keysShown ? (
                        <>
                            <View className="pt-4">
                                <AmountNumpad
                                    code={code}
                                    glyphSize={PAD_GLYPH_SIZE}
                                    keyRadius={PAD_KEY_RADIUS}
                                    keySize={PAD_KEY_SIZE}
                                    minorUnits={minorUnits}
                                    onChange={onChangeAmount}
                                    showDisplay={false}
                                    value={value}
                                />
                            </View>
                            <View className="flex-1" />
                            <View className="pt-4">{cta}</View>
                        </>
                    ) : (
                        <View className="pt-5">{cta}</View>
                    )}
                </View>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    fill: { flex: 1, minHeight: STAGE_MIN_HEIGHT },
    hidden: { display: "none" },
    left: { flex: 1 },
    right: { paddingLeft: PAD_RIGHT_INSET, width: PAD_RIGHT_COLUMN },
    sentence: { flexGrow: 0, flexShrink: 1 },
    separator: { marginLeft: PAD_RULE_GAP, width: StyleSheet.hairlineWidth },
});

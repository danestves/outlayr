import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import type { ViewInstance } from "react-native";

import { MonoLabel } from "@/components/mono-label";
import { Text } from "@/components/text";
import { ScreenPane } from "@/navigation/screen-frame";
import { useColors } from "@/theme/use-colors";

import { EverythingElse } from "./everything-else";
import type { EverythingRow } from "./everything-else";
import { RecapRow } from "./recap-row";
import { WeekRecapRow } from "./week-recap-row";

/** Roughly the mock's 516 to 271 split: the grid takes two thirds, the flat list one. */
const GRID_FLEX = 2;
const EVERYTHING_FLEX = 1;

export interface StayUnderLine {
    danger: boolean;
    label: string;
    value?: string;
}

interface InsightsWideProps {
    cards: ReactNode;
    chart: ReactNode;
    everythingRef: (node: ViewInstance | null) => void;
    eyebrow: string;
    headline: string;
    nowMs: number;
    recapVisible: boolean;
    rows: readonly EverythingRow[];
    stayUnder: StayUnderLine | null;
    sub: ReactNode;
    window: ReactNode;
}

export function InsightsWide({
    cards,
    chart,
    everythingRef,
    eyebrow,
    headline,
    nowMs,
    recapVisible,
    rows,
    stayUnder,
    sub,
    window,
}: InsightsWideProps) {
    const { separator } = useColors();
    return (
        <>
            <View className="flex-row items-stretch gap-6">
                <View className="flex-1">
                    <WeekRecapRow nowMs={nowMs} wide />
                </View>
                <View className="flex-1">{recapVisible ? <RecapRow nowMs={nowMs} wide /> : null}</View>
            </View>

            <View className="flex-row flex-wrap gap-2 pt-3">{window}</View>

            <View className="flex-row items-end justify-between gap-6 pt-4">
                <View className="flex-1">
                    <MonoLabel numberOfLines={1}>{eyebrow}</MonoLabel>
                    <Text
                        accessibilityRole="header"
                        className="font-sans-bold text-foreground pt-1 text-[30px] leading-9 tracking-tight"
                    >
                        {headline}
                    </Text>
                    {sub}
                </View>
                {stayUnder ? (
                    <View className="items-end pb-1">
                        {stayUnder.value ? (
                            <Text className="text-subtitle text-muted text-right">{stayUnder.label}</Text>
                        ) : null}
                        <Text
                            className={
                                stayUnder.danger
                                    ? "font-sans-bold text-danger text-right text-[18px] leading-6"
                                    : "font-sans-bold text-foreground text-right text-[18px] leading-6 tabular-nums"
                            }
                            numberOfLines={2}
                        >
                            {stayUnder.value ?? stayUnder.label}
                        </Text>
                    </View>
                ) : null}
            </View>

            <View className="pt-4">{chart}</View>

            <View className="flex-row gap-4 pt-6">
                <ScreenPane style={styles.cards}>{cards}</ScreenPane>
                <View style={[styles.separator, { backgroundColor: separator }]} />
                <ScreenPane style={styles.everything}>
                    <View ref={everythingRef}>
                        <EverythingElse rows={rows} wide />
                    </View>
                </ScreenPane>
            </View>
        </>
    );
}

const styles = StyleSheet.create({
    cards: { flex: GRID_FLEX },
    everything: { flex: EVERYTHING_FLEX },
    separator: { width: StyleSheet.hairlineWidth },
});

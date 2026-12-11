import type { ReactNode } from "react";
import { View } from "react-native";
import type { ViewInstance } from "react-native";

import { MonoLabel } from "@/components/mono-label";
import { Text } from "@/components/text";
import { cn } from "@/components/tw";
import { useScreenSize } from "@/navigation/screen-frame";

import { EverythingElse } from "./everything-else";
import type { EverythingRow } from "./everything-else";
import type { StayUnderLine } from "./insights-wide";
import { RecapRow } from "./recap-row";
import { WeekRecapRow } from "./week-recap-row";

const CONTENT_MAX = 1200;
const SIDE_PADDING = 24;
/** Below this the fixed column loses 60pt and the gutter tightens, so the reading column keeps its width. */
const NARROW_CONTENT = 1100;
const RIGHT_WIDE = 400;
const RIGHT_NARROW = 340;
const GAP_WIDE = 40;
const GAP_NARROW = 32;

/** Taller than the Duo's plot: the left column here carries the whole page above the fold. */
export const PAD_CHART_HEIGHT = 420;

interface InsightsPadProps {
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
    /** Left out where an app bar already names the tab, as on Android. */
    title?: string;
    window: ReactNode;
}

/** The tablet split: the reading column on the left, the answers as a flat list on the right. */
export function InsightsPad({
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
    title,
    window,
}: InsightsPadProps) {
    const { width } = useScreenSize();
    const content = Math.min(width - SIDE_PADDING * 2, CONTENT_MAX);
    const narrow = content < NARROW_CONTENT;
    return (
        <View className="w-full self-center" style={{ maxWidth: CONTENT_MAX }}>
            <View className="flex-row" style={{ gap: narrow ? GAP_NARROW : GAP_WIDE }}>
                <View className="flex-1">
                    {title === undefined ? null : (
                        <Text
                            accessibilityRole="header"
                            className="font-sans-bold text-foreground text-[34px] leading-[41px] tracking-tight"
                        >
                            {title}
                        </Text>
                    )}

                    <View
                        className={
                            title === undefined ? "flex-row items-stretch gap-6" : "flex-row items-stretch gap-6 pt-6"
                        }
                    >
                        <View className="flex-1">
                            <WeekRecapRow nowMs={nowMs} wide />
                        </View>
                        <View className="flex-1">{recapVisible ? <RecapRow nowMs={nowMs} wide /> : null}</View>
                    </View>

                    <View className="flex-row flex-wrap gap-2 pt-3">{window}</View>

                    <View className="pt-4">
                        <MonoLabel numberOfLines={1}>{eyebrow}</MonoLabel>
                        <Text
                            accessibilityRole="header"
                            className="font-sans-bold text-foreground pt-1 text-[40px] leading-[46px] tracking-tight"
                        >
                            {headline}
                        </Text>
                        {sub}
                        {stayUnder ? (
                            <View className="pt-3">
                                {stayUnder.value ? (
                                    <Text className="text-subtitle text-muted">{stayUnder.label}</Text>
                                ) : null}
                                <Text
                                    className={cn(
                                        "font-sans-bold text-[18px] leading-6",
                                        stayUnder.danger ? "text-danger" : "text-foreground tabular-nums"
                                    )}
                                >
                                    {stayUnder.value ?? stayUnder.label}
                                </Text>
                            </View>
                        ) : null}
                    </View>

                    <View className="pt-4">{chart}</View>
                </View>

                <View style={{ width: narrow ? RIGHT_NARROW : RIGHT_WIDE }}>
                    {cards}
                    <View className="border-border mt-6 border-t pt-6" ref={everythingRef}>
                        <EverythingElse rows={rows} wide />
                    </View>
                </View>
            </View>
        </View>
    );
}

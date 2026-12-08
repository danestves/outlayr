import type { ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import { FloatingAddButton } from "@/components/floating-add-button";
import { ScreenPane, useScreenSize } from "@/navigation/screen-frame";

const FAB_CLEARANCE = 100;
/** The summary pane beside the list alone. */
const WIDE_SUMMARY_WIDTH = 380;
const THREE_COLUMN_SUMMARY_WIDTH = 320;
const THREE_COLUMN_DETAIL_MIN_WIDTH = 400;
const THREE_COLUMN_LIST_MAX_WIDTH = 480;
const THREE_COLUMN_LIST_MIN_WIDTH = 360;

// No flexGrow: a horizontal ScrollView grows into spare height, which would stretch the shelf cards.
const SUMMARY_PANE_CONTENT = { paddingBottom: FAB_CLEARANCE, paddingHorizontal: 20 };

const styles = StyleSheet.create({
    fillPane: { flex: 1 },
    listRow: { flex: 1, flexDirection: "row" },
    separator: { width: StyleSheet.hairlineWidth },
});

/** The list width that leaves the detail its minimum, clamped to a readable range. */
function threeColumnListWidth(screenWidth: number): number {
    const available = screenWidth - THREE_COLUMN_SUMMARY_WIDTH - THREE_COLUMN_DETAIL_MIN_WIDTH;
    return Math.max(THREE_COLUMN_LIST_MIN_WIDTH, Math.min(THREE_COLUMN_LIST_MAX_WIDTH, available));
}

interface LogPanesProps {
    children: ReactNode;
    /** A third column, the selected entry's detail. */
    detail?: ReactNode;
    hasDetail?: boolean;
    separator: string;
    summary: ReactNode;
}

/**
 * Summary left, list right, and the detail after it on a wide iPad; the add button belongs to the summary, not over
 * the list. One tree for both, so rotating an iPad keeps the list's place.
 */
export function LogPanes({ children, detail, hasDetail = false, separator, summary }: LogPanesProps) {
    const { width } = useScreenSize();
    const summaryWidth = hasDetail ? THREE_COLUMN_SUMMARY_WIDTH : WIDE_SUMMARY_WIDTH;
    const listWidth = hasDetail ? threeColumnListWidth(width) : width - summaryWidth - StyleSheet.hairlineWidth;
    return (
        // The header blurs only the first scroll view down the first-subview chain, so the list leads the tree even
        // when it sits in the middle: the reversed row's first child holds it, then the outer row reverses again.
        <View className="bg-background flex-1 flex-row-reverse">
            <View style={styles.listRow}>
                {/* Always a width: swapping it for `flex` on rotation leaves the list at its old width. */}
                <ScreenPane style={{ width: listWidth }} width={listWidth}>
                    {children}
                </ScreenPane>
                {hasDetail ? (
                    <>
                        <View style={[styles.separator, { backgroundColor: separator }]} />
                        <ScreenPane style={styles.fillPane}>{detail}</ScreenPane>
                    </>
                ) : null}
            </View>
            <View style={[styles.separator, { backgroundColor: separator }]} />
            <ScreenPane style={{ width: summaryWidth }} width={summaryWidth}>
                <ScrollView
                    className="bg-background"
                    contentContainerStyle={SUMMARY_PANE_CONTENT}
                    contentInsetAdjustmentBehavior="automatic"
                >
                    {summary}
                </ScrollView>
                <FloatingAddButton />
            </ScreenPane>
        </View>
    );
}

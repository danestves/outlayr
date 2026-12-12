import Cancel01Icon from "@hugeicons-pro/core-stroke-rounded/Cancel01Icon";
import Search01Icon from "@hugeicons-pro/core-stroke-rounded/Search01Icon";
import Settings01Icon from "@hugeicons-pro/core-stroke-rounded/Settings01Icon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import { useRouter } from "expo-router";
import { useState } from "react";
import type { ViewStyle, StyleProp } from "react-native";
import { Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LinkRow, SettingsSection } from "@/components/list/list-row";
import { Ori } from "@/components/ori";
import { Text, TextInput } from "@/components/text";
import { useAccessibilityTextSize } from "@/hooks/use-accessibility-text-size";
import { useTranslation } from "@/i18n/context";
import { useReadableGutter, useScreenSize } from "@/navigation/screen-frame";
import { matchingSettings } from "@/screens/settings/search-index";
import { withAlpha } from "@/theme/shade";
import { useColors } from "@/theme/use-colors";
import { useMaterialColors } from "@/theme/use-material-colors";

import { ExploreHighlights } from "./highlights";
import { ToolIcon } from "./tool-icon";
import { useExploreSections } from "./tools";
import type { Tool } from "./tools";

type Columns = 1 | 2 | 3;
type SectionKind = ReturnType<typeof useExploreSections>[number]["kind"];

const GRID_GAP = { data: 4, grid: 5, money: 8, rows: 5 } as const;
const GRID_MIN_HEIGHT_IOS = { data: 94, grid: 76, money: 85, rows: 76 } as const;
const GRID_MIN_HEIGHT_ANDROID = { data: 98, grid: 98, money: 91, rows: 98 } as const;

function useColumns(gutter: number): Columns {
    const { width } = useScreenSize();
    const { fontScale } = useWindowDimensions();
    const accessible = useAccessibilityTextSize();
    const room = (width - gutter * 2) / fontScale;
    if (accessible || room < 240) {
        return 1;
    }
    return fontScale > 1.16 || room < 312 ? 2 : 3;
}

function cellWidth(android: boolean, columns: Columns, horizontal: boolean, list: boolean) {
    if (horizontal) {
        return android && columns > 1 ? "50%" : "100%";
    }
    if (list) {
        return "100%";
    }
    return columns === 3 ? "33.3333%" : "50%";
}

function headingStyle(android: boolean, kind: SectionKind) {
    if (android) {
        return styles.headingAndroid;
    }
    return kind === "money" ? styles.headingMoney : styles.headingSmall;
}

function sectionTop(android: boolean, plan: boolean) {
    if (android) {
        return 24;
    }
    return plan ? 40 : 14;
}

function ToolCell({
    android,
    columns,
    index,
    kind,
    tool,
}: {
    android: boolean;
    columns: Columns;
    index: number;
    kind: SectionKind;
    tool: Tool;
}) {
    const colors = useColors();
    const horizontal = kind === "rows";
    const list = horizontal || columns === 1;
    const width = cellWidth(android, columns, horizontal, list);
    const cell: StyleProp<ViewStyle> = list
        ? [
              android ? styles.listCellAndroid : styles.listCellIos,
              { width },
              android ? { padding: 5 } : { paddingLeft: 16 },
          ]
        : [
              styles.gridCell,
              {
                  width,
                  gap: android ? 6 : GRID_GAP[kind],
                  justifyContent: android || kind !== "data" ? "center" : "flex-start",
                  minHeight: (android ? GRID_MIN_HEIGHT_ANDROID : GRID_MIN_HEIGHT_IOS)[kind],
                  paddingTop: !android && kind === "data" ? 9 : 8,
              },
          ];
    const label = android ? styles.labelAndroid : styles.labelIos;

    return (
        <Pressable
            accessibilityLabel={tool.title}
            accessibilityRole="button"
            onPress={tool.onPress}
            style={({ pressed }) => [cell, pressed && styles.pressed]}
        >
            {!android && !list && (index + 1) % columns !== 0 ? (
                <View style={[styles.separatorRight, { backgroundColor: colors.separator }]} />
            ) : null}
            {!android && !list && index >= columns ? (
                <View style={[styles.separatorTop, { backgroundColor: colors.separator }]} />
            ) : null}
            {!android && list && index > 0 ? (
                <View style={[styles.separatorRow, { backgroundColor: colors.separator }]} />
            ) : null}
            <ToolIcon compact={list} tool={tool} />
            <Text
                className={android ? "text-m3-on-surface font-sans" : "text-foreground font-sans"}
                style={[label, list ? styles.listLabel : styles.gridLabel]}
            >
                {tool.title}
            </Text>
        </Pressable>
    );
}

function ToolSection({
    android,
    columns,
    kind,
    section,
    top,
}: {
    android: boolean;
    columns: Columns;
    kind: SectionKind;
    section: { title: string; tools: Tool[] };
    top: number;
}) {
    const colors = useColors();
    const list = kind === "rows" || columns === 1;
    const heading = headingStyle(android, kind);

    return (
        <View style={{ marginTop: top }}>
            <Text
                accessibilityRole="header"
                className={android ? "font-sans-medium text-m3-on-surface" : "font-sans-bold text-foreground"}
                style={heading}
            >
                {section.title}
            </Text>
            <View
                style={[
                    styles.cells,
                    !android && styles.sheet,
                    !android && { backgroundColor: colors.surface },
                    !android && !list && kind === "money" && styles.gridSheet,
                ]}
            >
                {section.tools.map((tool, index) => (
                    <ToolCell android={android} columns={columns} index={index} key={tool.id} kind={kind} tool={tool} />
                ))}
            </View>
        </View>
    );
}

function ExploreHeader({
    android,
    stacked,
    onChangeText,
    query,
}: {
    android: boolean;
    stacked: boolean;
    onChangeText: (text: string) => void;
    query: string;
}) {
    const router = useRouter();
    const t = useTranslation();
    const colors = useColors();
    const m3 = useMaterialColors();
    const settings = t("settings.screenTitle");
    const gear = (
        <Pressable
            accessibilityLabel={settings}
            accessibilityRole="button"
            hitSlop={4}
            onPress={() => router.push("/settings")}
            style={({ pressed }) => [android ? styles.gearAndroid : styles.gearIos, pressed && styles.pressed]}
            testID="explore-settings"
        >
            <HugeiconsIcon
                color={android ? m3.onSurface : colors.foreground}
                icon={Settings01Icon}
                size={android ? 24 : 21}
            />
        </Pressable>
    );

    return (
        <>
            {android ? null : <View style={styles.bar}>{gear}</View>}
            <View style={android ? styles.titleRowAndroid : styles.titleRow}>
                <Text
                    accessibilityRole="header"
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    className={android ? "text-m3-on-surface font-sans" : "font-sans-bold text-foreground"}
                    style={[android ? styles.titleAndroid : styles.titleIos, stacked && { marginRight: 0 }]}
                >
                    {t("nav.tab.explore")}
                </Text>
                {android ? gear : null}
                {stacked ? null : (
                    <View pointerEvents="none" style={android ? styles.oriAndroid : styles.oriIos}>
                        <Ori pose="point" size={android ? 67 : 68} />
                    </View>
                )}
            </View>
            <View
                style={[
                    styles.search,
                    {
                        backgroundColor: android ? m3.surfaceContainerHigh : withAlpha(colors.foreground, 0.075),
                        borderRadius: android ? 30 : 23,
                        gap: android ? 14 : 7,
                        minHeight: android ? 56 : 42,
                        paddingHorizontal: android ? 18 : 13,
                    },
                ]}
            >
                <HugeiconsIcon
                    color={android ? m3.onSurface : colors.muted}
                    icon={Search01Icon}
                    size={android ? 22 : 19}
                />
                <TextInput
                    accessibilityLabel={t("nav.search")}
                    testID="explore-search"
                    autoCapitalize="none"
                    autoCorrect={false}
                    onChangeText={onChangeText}
                    placeholder={t("explore.search")}
                    placeholderTextColor={android ? m3.onSurfaceVariant : colors.muted}
                    returnKeyType="search"
                    style={[
                        styles.input,
                        { color: android ? m3.onSurface : colors.foreground, fontSize: android ? 16 : 17 },
                    ]}
                    value={query}
                />
                {query.length > 0 ? (
                    <Pressable
                        accessibilityLabel={t("common.clearSearch")}
                        accessibilityRole="button"
                        hitSlop={6}
                        onPress={() => onChangeText("")}
                        style={styles.clear}
                    >
                        <HugeiconsIcon
                            color={android ? m3.onSurface : colors.foreground}
                            icon={Cancel01Icon}
                            size={20}
                        />
                    </Pressable>
                ) : null}
            </View>
        </>
    );
}

export function Explore() {
    const router = useRouter();
    const t = useTranslation();
    const insets = useSafeAreaInsets();
    const android = Platform.OS === "android";
    const gutter = useReadableGutter(android ? 16 : 17);
    const columns = useColumns(gutter);
    const [query, setQuery] = useState("");
    const sections = useExploreSections(query);
    const featured = query.trim() === "";
    const settings = t("settings.screenTitle");
    const results = matchingSettings(t, query).filter(
        (entry) => !sections.some((section) => section.tools.some((item) => item.title === t(entry.title)))
    );
    const manage = sections.find((section) => section.kind === "money");
    const rest = sections.filter((section) => section !== manage);

    return (
        <ScrollView
            automaticallyAdjustKeyboardInsets
            className={android ? "bg-m3-surface flex-1" : "bg-background flex-1"}
            contentContainerStyle={{
                paddingBottom: android ? insets.bottom + 32 : 84,
                paddingHorizontal: gutter,
                paddingTop: android ? insets.top : 0,
            }}
            contentInsetAdjustmentBehavior="automatic"
            keyboardDismissMode="on-drag"
            keyboardShouldPersistTaps="handled"
        >
            <ExploreHeader android={android} stacked={columns === 1} onChangeText={setQuery} query={query} />
            {sections.length === 0 && results.length === 0 ? (
                <Text
                    accessibilityLiveRegion="polite"
                    className={
                        android
                            ? "text-body text-m3-on-surface py-8 text-center"
                            : "text-body text-foreground py-8 text-center"
                    }
                >
                    {t("settings.search.empty", { query: query.trim() })}
                </Text>
            ) : null}
            {featured ? <ExploreHighlights columns={columns} kind="pins" sections={sections} /> : null}
            {!android && manage ? (
                <ToolSection android={android} columns={columns} kind="money" section={manage} top={25} />
            ) : null}
            {featured ? <ExploreHighlights columns={columns} kind="suggestions" sections={sections} /> : null}
            {android && manage ? (
                <ToolSection android={android} columns={columns} kind="money" section={manage} top={24} />
            ) : null}
            {rest.map((section) => (
                <ToolSection
                    android={android}
                    columns={columns}
                    key={section.title}
                    kind={section.kind}
                    section={section}
                    top={sectionTop(android, section.kind === "grid")}
                />
            ))}
            {results.length > 0 ? (
                <SettingsSection title={settings}>
                    {results.map(({ id, icon, title, target, trail }) => (
                        <LinkRow
                            detail={trail?.map((key) => t(key)).join(" › ")}
                            icon={icon}
                            key={id}
                            onPress={() =>
                                router.push(
                                    target === "row" ? { pathname: "/settings", params: { focus: id } } : target.page
                                )
                            }
                            title={t(title)}
                        />
                    ))}
                </SettingsSection>
            ) : null}
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    bar: { alignItems: "flex-end", height: 42, justifyContent: "center" },
    cells: { flexDirection: "row", flexWrap: "wrap" },
    clear: { alignItems: "center", height: 32, justifyContent: "center", width: 32 },
    gearAndroid: { alignItems: "center", flexDirection: "row", height: 44, justifyContent: "center", width: 42 },
    gearIos: {
        alignItems: "center",
        borderRadius: 19,
        boxShadow: "0 2px 6px #33241222",
        height: 38,
        justifyContent: "center",
        width: 38,
    },
    gridCell: { alignItems: "center", paddingHorizontal: 3, paddingBottom: 8 },
    gridLabel: { maxWidth: "100%", textAlign: "center" },
    gridSheet: { paddingHorizontal: 5, paddingVertical: 3 },
    headingAndroid: { fontSize: 20, letterSpacing: -0.35, lineHeight: 26, marginBottom: 8, marginHorizontal: 4 },
    headingMoney: { fontSize: 20, letterSpacing: -0.65, lineHeight: 25, marginBottom: 10, marginHorizontal: 2 },
    headingSmall: { fontSize: 18, letterSpacing: -0.65, lineHeight: 22, marginBottom: 7, marginLeft: 5 },
    input: { flex: 1, paddingHorizontal: 0, paddingVertical: 8 },
    labelAndroid: { fontSize: 16, letterSpacing: -0.2, lineHeight: 20 },
    labelIos: { fontSize: 17, letterSpacing: -0.41, lineHeight: 22 },
    listCellAndroid: { alignItems: "center", flexDirection: "row", gap: 9, minHeight: 66 },
    listCellIos: {
        alignItems: "center",
        flexDirection: "row",
        gap: 13,
        minHeight: 47,
        paddingRight: 12,
        paddingVertical: 6,
    },
    listLabel: { flex: 1 },
    oriAndroid: { bottom: -13, position: "absolute", right: 61 },
    oriIos: { bottom: -14, position: "absolute", right: 43 },
    pressed: { opacity: 0.55 },
    search: { alignItems: "center", flexDirection: "row" },
    separatorRight: { bottom: 13, position: "absolute", right: 0, top: 13, width: StyleSheet.hairlineWidth },
    separatorRow: { left: 57, position: "absolute", right: 0, top: 0, height: StyleSheet.hairlineWidth },
    separatorTop: { height: StyleSheet.hairlineWidth, left: 0, position: "absolute", right: 0, top: 0 },
    sheet: { borderRadius: 20, overflow: "hidden" },
    titleAndroid: { flex: 1, marginRight: 86, fontSize: 32, letterSpacing: -0.65, lineHeight: 40 },
    titleIos: { flex: 1, marginRight: 104, fontSize: 34, letterSpacing: -1.1, lineHeight: 41, paddingBottom: 6 },
    titleRow: { alignItems: "flex-end", flexDirection: "row", minHeight: 55, overflow: "hidden" },
    titleRowAndroid: {
        alignItems: "center",
        flexDirection: "row",
        minHeight: 74,
        justifyContent: "space-between",
        overflow: "hidden",
        paddingHorizontal: 4,
    },
});

import Edit02Icon from "@hugeicons-pro/core-stroke-rounded/Edit02Icon";
import MoreHorizontalIcon from "@hugeicons-pro/core-stroke-rounded/MoreHorizontalIcon";
import Tick02Icon from "@hugeicons-pro/core-stroke-rounded/Tick02Icon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Alert, Platform, Pressable, StyleSheet, View } from "react-native";

import accountsArt from "@/assets/images/explore/accounts.webp";
import budgetsArt from "@/assets/images/explore/budgets.webp";
import categoriesArt from "@/assets/images/explore/categories.webp";
import debtsArt from "@/assets/images/explore/debts.webp";
import exportArt from "@/assets/images/explore/export.webp";
import goalsArt from "@/assets/images/explore/goals.webp";
import installmentsArt from "@/assets/images/explore/installments.webp";
import subscriptionsArt from "@/assets/images/explore/subscriptions.webp";
import upcomingArt from "@/assets/images/explore/upcoming.webp";
import walletArt from "@/assets/images/explore/wallet.webp";
import yearArt from "@/assets/images/explore/year.webp";
import { TapMenu } from "@/components/tap-menu";
import { Text } from "@/components/text";
import { useDatabase } from "@/contexts/local-data-context";
import { useMeta } from "@/data/app-meta";
import { PIN_LIMIT } from "@/domain/explore";
import type { Signals, ToolId } from "@/domain/explore";
import { useTranslation } from "@/i18n/context";
import type { TranslateFn } from "@/i18n/context";
import { useAtomAction } from "@/state/use-atom-action";
import { withAlpha } from "@/theme/shade";
import { useColors } from "@/theme/use-colors";
import { useMaterialColors } from "@/theme/use-material-colors";

import { personalize, dismissSuggestion, setPins, usePins, useRecordVisit } from "./preferences";
import { ToolIcon } from "./tool-icon";
import type { Tool } from "./tools";
import { useSuggestions } from "./use-suggestions";

const ART: Partial<Record<ToolId, number>> = {
    accounts: accountsArt,
    categories: categoriesArt,
    budgets: budgetsArt,
    goals: goalsArt,
    debts: debtsArt,
    installments: installmentsArt,
    upcoming: upcomingArt,
    subscriptions: subscriptionsArt,
    export: exportArt,
    wallet: walletArt,
    year: yearArt,
};
const android = Platform.OS === "android";
const headingClass = android ? "font-sans-medium text-foreground" : "font-sans-bold text-foreground";
interface Props {
    columns: 1 | 2 | 3;
    tools: Tool[];
}

function toolsById(tools: Tool[], ids: readonly ToolId[]) {
    return ids.map((id) => tools.find((tool) => tool.id === id)).filter((tool) => tool !== undefined);
}

function Pins({ tools, columns }: Props) {
    const t = useTranslation();
    const db = useDatabase();
    const colors = useColors();
    const m3 = useMaterialColors();
    const saved = usePins();
    const pins = toolsById(tools, saved);
    const unavailable = saved.filter((id) => !pins.some((tool) => tool.id === id));
    const names: Partial<Record<ToolId, string>> = {
        banks: t("explore.banks"),
        messages: t(android ? "settings.wallet.messages" : "settings.wallet.bankSection"),
        webhooks: t("nav.settings.webhooks"),
    };
    const [draft, edit] = useState<ToolId[] | null>(null);
    const save = useAtomAction(setPins, { onSuccess: () => edit(null) });
    const accent = android ? m3.primary : colors.tint;
    const stacked = columns === 1;
    return (
        <View style={styles.group}>
            <View style={styles.header}>
                <Text accessibilityRole="header" className={headingClass} style={styles.heading}>
                    {t("explore.pinned")}
                </Text>
                <Pressable
                    accessibilityRole="button"
                    testID="explore-edit"
                    hitSlop={8}
                    style={styles.edit}
                    onPress={() => (draft ? save({ db, pins: draft }) : edit([...saved]))}
                >
                    {android && !draft ? <HugeiconsIcon icon={Edit02Icon} color={accent} size={16} /> : null}
                    <Text className="font-sans-medium" style={{ color: accent, fontSize: android ? 14 : 17 }}>
                        {t(draft ? "common.done" : "common.edit")}
                    </Text>
                </Pressable>
            </View>
            {draft ? (
                <View style={{ backgroundColor: colors.surface, borderRadius: 22, padding: 14 }}>
                    <Text className="text-muted font-sans" style={{ marginBottom: 10 }}>
                        {t("explore.pinsLimit")}
                    </Text>
                    {[
                        ...tools,
                        ...unavailable.map((id) => ({
                            id,
                            icon: undefined,
                            title: `${names[id]} (${t("explore.unavailable")})`,
                        })),
                    ].map((tool) => {
                        const selected = draft.includes(tool.id);
                        const disabled = !selected && draft.length >= PIN_LIMIT;
                        return (
                            <Pressable
                                key={tool.id}
                                testID={`explore-toggle-${tool.id}`}
                                accessibilityRole="checkbox"
                                accessibilityState={{ checked: selected, disabled }}
                                disabled={disabled}
                                onPress={() =>
                                    edit(selected ? draft.filter((id) => id !== tool.id) : [...draft, tool.id])
                                }
                                style={[styles.choice, disabled && styles.faded]}
                            >
                                {tool.icon ? <ToolIcon tool={tool} compact /> : null}
                                <Text className="text-foreground font-sans" style={styles.choiceLabel}>
                                    {tool.title}
                                </Text>
                                {selected ? <HugeiconsIcon icon={Tick02Icon} size={22} color={accent} /> : null}
                            </Pressable>
                        );
                    })}
                </View>
            ) : null}
            {!draft && pins.length > 0 ? (
                <View
                    style={[
                        styles.pinGrid,
                        android && { backgroundColor: m3.surfaceContainerHigh, borderRadius: 26, paddingVertical: 10 },
                    ]}
                >
                    {pins.map((tool, index) => (
                        <Pressable
                            key={tool.id}
                            accessibilityRole="button"
                            accessibilityLabel={tool.title}
                            testID={`explore-pin-${tool.id}`}
                            onPress={tool.onPress}
                            style={({ pressed }) => [
                                styles.pin,
                                { width: `${100 / columns}%` },
                                stacked && styles.choice,
                                pressed && styles.faded,
                            ]}
                        >
                            {!android && index % columns !== 0 ? (
                                <View style={[styles.divider, { backgroundColor: colors.separator }]} />
                            ) : null}
                            {ART[tool.id] ? (
                                <Image source={ART[tool.id]} contentFit="contain" style={styles.pinArt} />
                            ) : (
                                <View style={styles.fallback}>
                                    <ToolIcon tool={tool} compact />
                                </View>
                            )}
                            <Text
                                className={android ? "font-sans-medium text-foreground" : "text-foreground font-sans"}
                                style={[styles.pinLabel, stacked && styles.choiceLabel]}
                            >
                                {tool.title}
                            </Text>
                        </Pressable>
                    ))}
                </View>
            ) : null}
        </View>
    );
}

function details(id: ToolId, signals: Signals | undefined, t: TranslateFn) {
    switch (id) {
        case "year": {
            return t(signals && signals.months >= 6 ? "explore.yearHistory" : "explore.yearHint");
        }
        case "wallet": {
            return t("explore.walletHint");
        }
        case "goals": {
            return signals?.progress == null
                ? t("explore.goalsHint")
                : t("explore.progress", { percent: signals.progress });
        }
        case "subscriptions": {
            return !signals || signals.subscriptions === 1
                ? t("explore.subOne")
                : t("explore.subs", { count: signals.subscriptions });
        }
        case "installments": {
            if (!signals || signals.overdue) {
                return t("explore.overdue");
            }
            return signals.due === 1 ? t("explore.dueOne") : t("explore.due", { count: signals.due });
        }
        default: {
            return t("explore.budgetsHint");
        }
    }
}

const washes: Partial<Record<ToolId, string>> = {
    year: "#9570D1",
    wallet: "#F6954F",
    subscriptions: "#E3AD6E",
    installments: "#7EA9DC",
    goals: "#72B786",
    budgets: "#79B79E",
};

function Suggestions(props: Props) {
    const db = useDatabase();
    const visits = useMeta(db, "exploreVisits");
    const update = useAtomAction(personalize);
    const t = useTranslation();
    const colors = useColors();
    const m3 = useMaterialColors();
    const enabled = visits !== null;
    const label = t(enabled ? "explore.turnOff" : "explore.personalize");
    const confirm = () =>
        Alert.alert(t("explore.forYou"), t(enabled ? "explore.offDetail" : "explore.optIn"), [
            { text: t("common.cancel"), style: "cancel" },
            { text: label, onPress: () => update({ db, enabled: !enabled }) },
        ]);
    return (
        <View style={styles.group}>
            <View style={styles.header}>
                <Text accessibilityRole="header" className={headingClass} style={styles.heading}>
                    {t("explore.forYou")}
                </Text>
                <Pressable
                    testID="explore-personalize"
                    accessibilityRole="button"
                    accessibilityLabel={enabled ? t("explore.turnOff") : label}
                    accessibilityState={{ selected: enabled }}
                    hitSlop={8}
                    style={styles.edit}
                    onPress={confirm}
                >
                    <Text
                        className="font-sans-medium"
                        style={{
                            color: android ? m3.primary : colors.tint,
                            fontSize: android ? 14 : 17,
                            flexShrink: 1,
                        }}
                    >
                        {enabled ? t("explore.personalized") : label}
                    </Text>
                </Pressable>
            </View>
            {visits === null ? <StarterCards {...props} /> : <PersonalCards {...props} visits={visits} />}
        </View>
    );
}

function PersonalCards({ visits, ...props }: Props & { visits: Readonly<Record<string, number>> }) {
    const { ids, signals } = useSuggestions(visits);
    return <Cards {...props} ids={ids} signals={signals} />;
}

function StarterCards(props: Props) {
    const dismissed = useMeta(useDatabase(), "exploreDismissed");
    const pins = usePins();
    const defaults: ToolId[] = ["budgets", "wallet", "goals", "year"];
    const ids = defaults.filter((id) => !pins.includes(id) && !dismissed.includes(id)).slice(0, 2);
    return <Cards {...props} ids={ids} />;
}

function Cards({ tools, columns, ids, signals }: Props & { ids: readonly ToolId[]; signals?: Signals }) {
    const router = useRouter();
    const db = useDatabase();
    const recordVisit = useRecordVisit();
    const dismiss = useAtomAction(dismissSuggestion);
    const colors = useColors();
    const t = useTranslation();
    const cards = toolsById(tools, ids);
    if (cards.length === 0) {
        return null;
    }
    return (
        <View style={{ flexDirection: columns === 3 ? "row" : "column", gap: 10 }}>
            {cards.map((tool) => {
                const { id } = tool;
                const title = id === "wallet" ? t("explore.wallet") : tool.title;
                const reason = details(id, signals, t);
                const open = () => {
                    if (id === "subscriptions") {
                        recordVisit(id);
                        router.push("/subscriptions/suggested");
                    } else {
                        tool.onPress();
                    }
                };
                return (
                    <View
                        key={id}
                        style={[styles.card, columns === 3 && { flex: 1 }, { backgroundColor: colors.surface }]}
                    >
                        <View
                            pointerEvents="none"
                            style={[
                                StyleSheet.absoluteFill,
                                { backgroundColor: withAlpha(washes[id] ?? colors.tint, android ? 0.18 : 0.12) },
                            ]}
                        />
                        <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`${title}. ${reason}`}
                            testID={`explore-suggestion-${id}`}
                            onPress={open}
                            style={({ pressed }) => [styles.body, pressed && styles.faded]}
                        >
                            <Text
                                className={
                                    android ? "font-sans-medium text-foreground" : "font-sans-semibold text-foreground"
                                }
                                style={styles.cardTitle}
                            >
                                {title}
                            </Text>
                            <Text className="text-foreground font-sans" style={styles.reason}>
                                {reason}
                            </Text>
                            <Image source={ART[id]} contentFit="contain" style={styles.art} />
                        </Pressable>
                        <View style={styles.more}>
                            <TapMenu
                                accessibilityLabel={`${title}, ${t("explore.dismiss")}`}
                                items={[
                                    { id: "hide", label: t("explore.dismiss"), onPress: () => dismiss({ db, id }) },
                                ]}
                            >
                                <View style={styles.menuIcon}>
                                    <HugeiconsIcon size={18} icon={MoreHorizontalIcon} color={colors.muted} />
                                </View>
                            </TapMenu>
                        </View>
                    </View>
                );
            })}
        </View>
    );
}

export function ExploreHighlights({
    sections,
    columns,
    kind,
}: {
    sections: readonly { tools: Tool[] }[];
    columns: Props["columns"];
    kind: "pins" | "suggestions";
}) {
    const tools = sections.flatMap((section) => section.tools);
    return kind === "pins" ? <Pins tools={tools} columns={columns} /> : <Suggestions tools={tools} columns={columns} />;
}

const styles = StyleSheet.create({
    group: { marginTop: android ? 22 : 19 },
    heading: {
        fontSize: 20,
        letterSpacing: android ? -0.35 : -0.6,
        lineHeight: 26,
        marginHorizontal: 3,
        flexShrink: 1,
    },
    header: {
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: 8,
    },
    edit: { flexDirection: "row", maxWidth: "100%", alignItems: "center", gap: 6, minHeight: 30, paddingHorizontal: 5 },
    choice: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "flex-start",
        minHeight: 54,
        gap: 12,
        paddingVertical: 5,
    },
    choiceLabel: { flex: 1, textAlign: "left", fontSize: 17 },
    faded: { opacity: 0.5 },
    pinGrid: { flexDirection: "row", flexWrap: "wrap", rowGap: 10 },
    pin: { alignItems: "center", gap: 5, paddingHorizontal: 2 },
    pinLabel: { fontSize: android ? 15 : 17, lineHeight: 22, textAlign: "center", letterSpacing: -0.35 },
    pinArt: { width: 80, height: android ? 49 : 46 },
    fallback: { height: android ? 49 : 46, justifyContent: "center" },
    divider: { position: "absolute", width: StyleSheet.hairlineWidth, top: 12, bottom: 12, left: 0 },
    card: { borderRadius: android ? 23 : 19, overflow: "hidden" },
    body: { flexGrow: 1, paddingHorizontal: android ? 15 : 13, paddingTop: android ? 15 : 12, paddingBottom: 8 },
    cardTitle: { fontSize: 17, lineHeight: 22, letterSpacing: -0.4, paddingRight: 24 },
    reason: {
        fontSize: 14,
        lineHeight: 18,
        letterSpacing: -0.25,
        opacity: 0.8,
        marginTop: 3,
        marginBottom: 5,
        flexGrow: 1,
    },
    art: { width: android ? 122 : 103, height: android ? 70 : 60, alignSelf: "center" },
    more: { position: "absolute", right: 0, top: 0 },
    menuIcon: { height: 44, width: 44, alignItems: "center", justifyContent: "center" },
});

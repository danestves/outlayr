import { SegmentedButton, SingleChoiceSegmentedButtonRow, Text as ComposeText } from "@expo/ui/jetpack-compose";
import { fillMaxWidth } from "@expo/ui/jetpack-compose/modifiers";
import CancelCircleIcon from "@hugeicons-pro/core-solid-rounded/CancelCircleIcon";
import AlertCircleIcon from "@hugeicons-pro/core-stroke-rounded/AlertCircleIcon";
import CheckmarkCircle02Icon from "@hugeicons-pro/core-stroke-rounded/CheckmarkCircle02Icon";
import Image01Icon from "@hugeicons-pro/core-stroke-rounded/Image01Icon";
import Search01Icon from "@hugeicons-pro/core-stroke-rounded/Search01Icon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import * as Cause from "effect/Cause";
import { Image } from "expo-image";
import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { FlatList, Pressable, ScrollView, View } from "react-native";

import {
    IDENTITY_TAB_LABEL,
    initialIdentityTab,
    TRANSACTION_TABS,
    withEmoji,
    withIcon,
    withPhoto,
} from "@/components/identity-picker-shared";
import type { IdentityPickerContentProps, IdentityTab } from "@/components/identity-picker-shared";
import {
    ColorSwatch,
    ICON_COLUMNS,
    iconCellSize,
    SYMBOL_COLUMNS,
    SYMBOL_GAP,
    SYMBOL_MARGIN,
    SymbolEmojiCell,
    SymbolIconCell,
    symbolCellSize,
} from "@/components/identity-symbol-cells";
import { MaterialHost } from "@/components/material-host";
import { OutlinedTextField } from "@/components/material/outlined-field";
import { SheetHeader } from "@/components/sheet-header";
import { Text, TextInput } from "@/components/text";
import { LINK_FOUND_LABEL, shownLinkStatus, useLinkLogo } from "@/components/use-link-logo";
import type { LinkStatus } from "@/components/use-link-logo";
import { CATEGORY_PALETTE } from "@/data/categories-core";
import {
    CATEGORY_EMOJI_GROUPS,
    CATEGORY_ICON_GROUPS,
    categoryIconLabelKey,
    iconKeysMatching,
} from "@/domain/category-icon-catalog";
import type { TranslateFn } from "@/i18n/context";
import { useTranslation } from "@/i18n/context";
import { chunkRows } from "@/lib/chunk";
import { useHaptics } from "@/lib/use-haptics";
import { useScreenSize } from "@/navigation/screen-frame";
import { SILENT } from "@/state/atom-command";
import { pickHandoffPhotoCommand } from "@/state/identity-commands";
import { useAtomAction } from "@/state/use-atom-action";
import { SANS_BY_WEIGHT } from "@/theme/body-fonts";
import { withAlpha } from "@/theme/shade";
import { useColors } from "@/theme/use-colors";
import { useMaterialColors } from "@/theme/use-material-colors";

export { CATEGORY_TABS, TRANSACTION_TABS } from "@/components/identity-picker-shared";

/** App-icon squircle for the photo well (radius ≈ 0.226 · size, matching the hero). */
const PHOTO_WELL = 132;
const PHOTO_WELL_RADIUS = 30;
const SEARCH_HEIGHT = 48;
const PRESSED_ALPHA = 0.1;
const MIN_TARGET = 48;
/** What a 40dp swatch needs on each side to reach `MIN_TARGET`. */
const SWATCH_SLOP = 4;
const NO_USED_COLORS: string[] = [];

type GridRow =
    | { key: string; kind: "header"; title: string }
    | { key: string; kind: "cells"; items: readonly string[] };

function gridRows(groups: readonly { title: string; items: readonly string[] }[], columns: number): GridRow[] {
    return groups.flatMap((group) => [
        { key: `h:${group.title}`, kind: "header" as const, title: group.title },
        ...chunkRows(group.items, columns).map((items, index) => ({
            items,
            key: `${group.title}:${index}`,
            kind: "cells" as const,
        })),
    ]);
}

function glyphRows(tab: IdentityTab, query: string, t: TranslateFn, labelFor: (key: string) => string): GridRow[] {
    if (tab === "emoji") {
        return gridRows(
            CATEGORY_EMOJI_GROUPS.map((group) => ({ items: group.emoji, title: t(group.titleKey) })),
            SYMBOL_COLUMNS
        );
    }
    if (query.trim() !== "") {
        return chunkRows(iconKeysMatching(query, labelFor), ICON_COLUMNS).map((items, index) => ({
            items,
            key: `q:${index}`,
            kind: "cells" as const,
        }));
    }
    return gridRows(
        CATEGORY_ICON_GROUPS.map((group) => ({ items: group.keys, title: t(group.titleKey) })),
        ICON_COLUMNS
    );
}

/** Picks apply as they are made, so the header's close button is the Done. */
export function IdentityPickerHost({
    value,
    onChange,
    tabs = TRANSACTION_TABS,
    tint,
    usedColors = NO_USED_COLORS,
    showsColorRail = true,
    onDone,
    onLinkedWebsite,
}: IdentityPickerContentProps) {
    const { width } = useScreenSize();
    const t = useTranslation();
    const m3 = useMaterialColors();
    const haptics = useHaptics();
    const iconCell = iconCellSize(width);
    const emojiCell = symbolCellSize(width);
    const [tab, setTab] = useState<IdentityTab>(() => initialIdentityTab(value, tabs));
    const [query, setQuery] = useState("");
    const [photoFailed, setPhotoFailed] = useState(false);
    const glyphTint = tint ?? value.color ?? CATEGORY_PALETTE[0];

    const labelFor = (key: string) => {
        const labelKey = categoryIconLabelKey(key);
        return labelKey === undefined ? "" : t(labelKey);
    };

    const link = useLinkLogo((logo) => {
        onChange(withPhoto(value, logo.photoUri, logo.hue === null ? [] : [logo.hue]));
        onLinkedWebsite?.(logo);
    });

    const pickColor = (color: string) => {
        haptics("selection");
        onChange({ ...value, color });
    };
    const pickGlyph = (item: string) => {
        haptics("selection");
        link.drop();
        onChange(tab === "emoji" ? withEmoji(value, item) : withIcon(value, item));
    };

    // A rejected launch (revoked permission, host torn down) looks like a missed tap, so the prompt says so.
    const picking = useRef(false);
    const pickFromLibrary = useAtomAction(
        pickHandoffPhotoCommand,
        {
            onFailure: (cause) => {
                console.error("Failed to pick a photo", Cause.squash(cause));
                setPhotoFailed(true);
            },
            onSettled: () => {
                picking.current = false;
            },
            onSuccess: (next) => {
                if (next != null) {
                    link.drop();
                    onChange(next);
                }
            },
        },
        SILENT
    );
    const pickPhoto = () => {
        if (picking.current) {
            return;
        }
        picking.current = true;
        setPhotoFailed(false);
        pickFromLibrary(value);
    };

    const rows = tab === "photo" ? [] : glyphRows(tab, query, t, labelFor);
    const cell = tab === "emoji" ? emojiCell : iconCell;
    // Glyph cells shrink below 48dp on narrow phones; the slop restores the target.
    const cellSlop = Math.max(0, (MIN_TARGET - cell) / 2);

    let panel: ReactNode;
    if (tab === "photo") {
        panel = (
            <PhotoPanel
                failed={photoFailed}
                link={link}
                onColorChange={(color) => {
                    haptics("selection");
                    onChange({ ...value, photoColor: color });
                }}
                onPick={pickPhoto}
                photoColor={value.photoColor}
                uri={value.photoUri}
            />
        );
    } else {
        const selected = tab === "emoji" ? value.emoji : value.icon;
        panel = (
            <FlatList
                ListEmptyComponent={
                    <Text className="text-caption pt-16 text-center font-sans" style={{ color: m3.onSurfaceVariant }}>
                        {t("transaction.identity.noIcons")}
                    </Text>
                }
                // Dragging the glyphs is the only way to put the search keyboard away.
                contentContainerStyle={{ paddingBottom: 24, paddingHorizontal: SYMBOL_MARGIN }}
                data={rows}
                initialNumToRender={12}
                keyboardDismissMode="on-drag"
                keyboardShouldPersistTaps="handled"
                renderItem={({ item }) =>
                    item.kind === "header" ? (
                        <Text className="font-sans-medium text-caption py-2" style={{ color: m3.onSurfaceVariant }}>
                            {item.title}
                        </Text>
                    ) : (
                        <View className="flex-row" style={{ gap: SYMBOL_GAP, paddingBottom: SYMBOL_GAP }}>
                            {item.items.map((glyph) =>
                                tab === "emoji" ? (
                                    <SymbolEmojiCell
                                        emoji={glyph}
                                        hitSlop={cellSlop}
                                        key={glyph}
                                        onPress={() => pickGlyph(glyph)}
                                        selected={glyph === selected}
                                        size={cell}
                                        tint={glyphTint}
                                    />
                                ) : (
                                    <SymbolIconCell
                                        hitSlop={cellSlop}
                                        iconKey={glyph}
                                        key={glyph}
                                        label={labelFor(glyph)}
                                        onPress={() => pickGlyph(glyph)}
                                        selected={glyph === selected}
                                        size={cell}
                                        tint={glyphTint}
                                    />
                                )
                            )}
                        </View>
                    )
                }
                showsVerticalScrollIndicator={false}
            />
        );
    }

    return (
        <View className="bg-m3-surface-container-low flex-1">
            <SheetHeader
                onClose={onDone}
                title={t(tabs.includes("photo") ? "transaction.identity.hero.logo" : "transaction.identity.hero.icon")}
            />

            <MaterialHost matchContents={{ vertical: true }} style={{ marginBottom: 12, marginHorizontal: 16 }}>
                <SingleChoiceSegmentedButtonRow modifiers={[fillMaxWidth()]}>
                    {tabs.map((option) => (
                        <SegmentedButton key={option} onClick={() => setTab(option)} selected={tab === option}>
                            <SegmentedButton.Label>
                                <ComposeText style={{ fontFamily: SANS_BY_WEIGHT[400] }}>
                                    {t(IDENTITY_TAB_LABEL[option])}
                                </ComposeText>
                            </SegmentedButton.Label>
                        </SegmentedButton>
                    ))}
                </SingleChoiceSegmentedButtonRow>
            </MaterialHost>

            {/* The emoji palette has no keywords to search against. */}
            {tab === "icons" ? <SearchField onChange={setQuery} query={query} /> : null}

            {/* The photo tab has its own colour control. */}
            {showsColorRail && tab !== "photo" ? (
                <SwatchRail onSelect={pickColor} selected={value.color} usedColors={usedColors} />
            ) : null}

            <View className="flex-1">{panel}</View>
        </View>
    );
}

function SearchField({ query, onChange }: { query: string; onChange: (next: string) => void }) {
    const t = useTranslation();
    const m3 = useMaterialColors();
    return (
        <View
            className="bg-m3-surface-container-high mx-4 mb-3 flex-row items-center rounded-full pl-4"
            style={{ height: SEARCH_HEIGHT }}
        >
            <HugeiconsIcon color={m3.onSurfaceVariant} icon={Search01Icon} size={20} />
            <TextInput
                accessibilityLabel={t("transaction.identity.searchIcons")}
                autoCapitalize="none"
                autoCorrect={false}
                className="text-body flex-1 px-3 font-sans"
                cursorColor={m3.primary}
                onChangeText={onChange}
                placeholder={t("transaction.identity.searchIcons")}
                placeholderTextColor={m3.onSurfaceVariant}
                returnKeyType="search"
                style={{ color: m3.onSurface, height: SEARCH_HEIGHT, paddingVertical: 0 }}
                value={query}
            />
            {query === "" ? null : (
                <Pressable
                    accessibilityLabel={t("common.clearSearch")}
                    accessibilityRole="button"
                    android_ripple={{ borderless: true, color: withAlpha(m3.onSurface, PRESSED_ALPHA), radius: 20 }}
                    className="size-12 items-center justify-center"
                    onPress={() => onChange("")}
                >
                    <HugeiconsIcon color={m3.onSurfaceVariant} icon={CancelCircleIcon} size={20} />
                </Pressable>
            )}
        </View>
    );
}

function SwatchRail({
    selected,
    usedColors,
    onSelect,
}: {
    selected: string | null;
    usedColors: readonly string[];
    onSelect: (hex: string) => void;
}) {
    const t = useTranslation();
    return (
        <ScrollView
            className="mb-2 grow-0"
            contentContainerStyle={{ gap: 8, paddingHorizontal: 12 }}
            horizontal
            showsHorizontalScrollIndicator={false}
        >
            {CATEGORY_PALETTE.map((hex, index) => (
                <ColorSwatch
                    hex={hex}
                    hitSlop={SWATCH_SLOP}
                    key={hex}
                    label={t("transaction.identity.colorSwatch", {
                        position: index + 1,
                        total: CATEGORY_PALETTE.length,
                    })}
                    onPress={() => onSelect(hex)}
                    selected={selected === hex}
                    used={usedColors.includes(hex)}
                />
            ))}
        </ScrollView>
    );
}

/** Always laid out, so the colour row below does not jump as the lookup moves between states. */
function LinkStatusLine({ status }: { status: LinkStatus }) {
    const t = useTranslation();
    const m3 = useMaterialColors();
    const colors = useColors();
    let icon: typeof AlertCircleIcon | null = null;
    let color = m3.onSurfaceVariant;
    let label: string | null = null;
    let detail: string | null = null;
    if (status.kind === "checking") {
        label = t("transaction.website.checking");
    } else if (status.kind === "found") {
        icon = CheckmarkCircle02Icon;
        color = colors.income;
        label = t(LINK_FOUND_LABEL[status.source]);
        detail = `· ${status.host}`;
    } else if (status.kind === "refused" || status.kind === "missing") {
        icon = AlertCircleIcon;
        color = m3.error;
        label =
            status.kind === "refused"
                ? t("transaction.identity.linkRefused", { platform: status.platform })
                : t("transaction.website.missing");
    }
    return (
        <View accessibilityLiveRegion="polite" className="min-h-4 flex-row items-center gap-1.5 px-4 pt-1 pb-4">
            {icon === null ? null : <HugeiconsIcon color={color} icon={icon} size={14} strokeWidth={2} />}
            {label === null ? null : (
                <Text className="text-label font-sans-medium shrink" style={{ color }}>
                    {label}
                </Text>
            )}
            {detail === null ? null : (
                <Text className="text-label shrink font-sans" numberOfLines={1} style={{ color: m3.onSurfaceVariant }}>
                    {detail}
                </Text>
            )}
        </View>
    );
}

function PhotoPanel({
    uri,
    photoColor,
    failed,
    link,
    onPick,
    onColorChange,
}: {
    failed: boolean;
    link: ReturnType<typeof useLinkLogo>;
    uri: string | null;
    photoColor: string | null;
    onPick: () => void;
    onColorChange: (color: string) => void;
}) {
    const m3 = useMaterialColors();
    const t = useTranslation();
    let prompt = t(uri ? "transaction.identity.changePhotoPrompt" : "transaction.identity.selectPhotoPrompt");
    if (failed) {
        prompt = t("alerts.photo.failed");
    }
    return (
        <ScrollView
            contentContainerStyle={{ paddingBottom: 24, paddingHorizontal: SYMBOL_MARGIN, paddingTop: 6 }}
            keyboardShouldPersistTaps="handled"
        >
            <View className="items-center">
                <Pressable
                    accessibilityLabel={t(
                        uri ? "transaction.identity.changePhoto" : "transaction.identity.selectPhoto"
                    )}
                    accessibilityRole="button"
                    android_ripple={{ color: withAlpha(m3.onSurface, PRESSED_ALPHA) }}
                    className="bg-m3-surface-container-high items-center justify-center overflow-hidden"
                    onPress={onPick}
                    style={{ borderRadius: PHOTO_WELL_RADIUS, height: PHOTO_WELL, width: PHOTO_WELL }}
                >
                    {uri ? (
                        <Image contentFit="cover" source={{ uri }} style={{ height: PHOTO_WELL, width: PHOTO_WELL }} />
                    ) : (
                        <HugeiconsIcon color={m3.onSurfaceVariant} icon={Image01Icon} size={42} />
                    )}
                </Pressable>
                <Text
                    className="text-caption pt-2.5 pb-3 text-center font-sans"
                    style={{ color: failed ? m3.error : m3.onSurfaceVariant }}
                >
                    {prompt}
                </Text>
            </View>

            <OutlinedTextField
                autoCapitalize="none"
                autoCorrect={false}
                error={link.status.kind === "refused" || link.status.kind === "missing"}
                inputMode="url"
                label={t("transaction.identity.link")}
                onChangeText={link.change}
                onSubmitEditing={link.submit}
                returnKeyType="go"
                value={link.text}
            />
            <LinkStatusLine status={shownLinkStatus(link.status, uri)} />

            <View className="min-h-14 flex-row items-center gap-4">
                <View
                    className="border-m3-outline-variant size-6 rounded-full border"
                    style={{ backgroundColor: uri ? (photoColor ?? undefined) : undefined }}
                />
                <View className="flex-1">
                    <Text className="text-body font-sans" style={{ color: m3.onSurface }}>
                        {t("transaction.identity.autoDetected")}
                    </Text>
                    <Text className="text-caption font-sans" style={{ color: m3.onSurfaceVariant }}>
                        {t(uri ? "transaction.identity.primaryColor" : "transaction.identity.pickPhotoFirst")}
                    </Text>
                </View>
            </View>

            <View className="-mx-1 flex-row flex-wrap justify-center gap-2 pt-2">
                {CATEGORY_PALETTE.map((hex, index) => (
                    <ColorSwatch
                        hex={hex}
                        hitSlop={SWATCH_SLOP}
                        key={hex}
                        label={t("transaction.identity.colorSwatch", {
                            position: index + 1,
                            total: CATEGORY_PALETTE.length,
                        })}
                        onPress={() => onColorChange(hex)}
                        selected={photoColor === hex}
                    />
                ))}
            </View>
        </ScrollView>
    );
}

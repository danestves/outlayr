import { Host } from "@expo/ui";
import {
    Button,
    ColorPicker,
    HStack,
    Picker,
    RNHostView,
    ScrollView,
    Spacer,
    Image as SwiftImage,
    Text as SwiftText,
    TextField,
    useNativeState,
    VStack,
} from "@expo/ui/swift-ui";
import {
    accessibilityLabel,
    background,
    buttonStyle,
    fixedSize,
    font,
    foregroundStyle,
    frame,
    labelsHidden,
    lineLimit,
    multilineTextAlignment,
    padding,
    pickerStyle,
    scrollDismissesKeyboard,
    tag,
    textCase,
    textInputAutocapitalization,
} from "@expo/ui/swift-ui/modifiers";
import Cancel01Icon from "@hugeicons-pro/core-stroke-rounded/Cancel01Icon";
import Link01Icon from "@hugeicons-pro/core-stroke-rounded/Link01Icon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import * as Cause from "effect/Cause";
import { Image } from "expo-image";
import { SymbolView } from "expo-symbols";
import { InputGroup } from "panelui-native/components/input-group";
import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { PlatformColor, Pressable, View } from "react-native";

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
import { LINK_FOUND_LABEL, shownLinkStatus, useLinkLogo } from "@/components/use-link-logo";
import type { LinkStatus } from "@/components/use-link-logo";
import { CATEGORY_PALETTE } from "@/data/categories-core";
import {
    CATEGORY_EMOJI_GROUPS,
    CATEGORY_ICON_GROUPS,
    categoryIconLabelKey,
    iconKeysMatching,
} from "@/domain/category-icon-catalog";
import { useTranslation } from "@/i18n/context";
import { chunkRows } from "@/lib/chunk";
import { outline } from "@/lib/swift-ui-geometry";
import { useHaptics } from "@/lib/use-haptics";
import { useScreenSize } from "@/navigation/screen-frame";
import { SILENT } from "@/state/atom-command";
import { pickLibraryPhotoCommand } from "@/state/identity-commands";
import { useAtomAction } from "@/state/use-atom-action";
import { withAlpha } from "@/theme/shade";
import { useColors } from "@/theme/use-colors";

export { CATEGORY_TABS, TRANSACTION_TABS } from "@/components/identity-picker-shared";

const SECONDARY_LABEL = PlatformColor("secondaryLabel");
const SEARCH_FIELD_BACKGROUND = PlatformColor("systemGray6");
const SEARCH_FIELD_OUTLINE = outline.roundedRectangle({
    cornerRadius: 10,
    roundedCornerStyle: "continuous",
});
const CARD_OUTLINE = outline.roundedRectangle({
    cornerRadius: 14,
    roundedCornerStyle: "continuous",
});

const GROUP_TITLE = font({
    design: "rounded",
    textStyle: "subheadline",
    weight: "semibold",
});
const SECTION_LABEL = font({
    design: "rounded",
    textStyle: "caption",
    weight: "semibold",
});
const EMPTY_TEXT = font({ design: "rounded", textStyle: "subheadline" });
const SUBHEADLINE = font({ design: "rounded", textStyle: "subheadline" });
const CAPTION2 = font({ design: "rounded", textStyle: "caption2" });
const FOOTNOTE = font({ design: "rounded", textStyle: "footnote", weight: "medium" });
const FOOTNOTE_STRONG = font({ design: "rounded", textStyle: "footnote", weight: "semibold" });

/** App-icon squircle for the photo well (radius ≈ 0.226 · size, matching the hero). */
const PHOTO_WELL = 132;
const PHOTO_WELL_RADIUS = 30;

/** The enclosing `<Host>` and the sheet chrome belong to the route. */
const NO_USED_COLORS: string[] = [];

function IdentityPickerContent({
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
    const iconCell = iconCellSize(width);
    const emojiCell = symbolCellSize(width);
    const [tab, setTab] = useState<IdentityTab>(() => initialIdentityTab(value, tabs));
    // Native state lets the clear button empty the field; React state recomputes the results.
    const queryState = useNativeState("");
    const [query, setQuery] = useState("");
    const [photoFailed, setPhotoFailed] = useState(false);
    const searching = query.trim() !== "";
    const labelFor = (key: string) => {
        const labelKey = categoryIconLabelKey(key);
        return labelKey === undefined ? "" : t(labelKey);
    };
    const searchResults = searching ? iconKeysMatching(query, labelFor) : [];

    const haptics = useHaptics();
    const colors = useColors();
    const effectiveColor = value.color ?? CATEGORY_PALETTE[0];
    const glyphTint = tint ?? effectiveColor;

    const link = useLinkLogo((logo) => {
        onChange(withPhoto(value, logo.photoUri, logo.hue === null ? [] : [logo.hue]));
        onLinkedWebsite?.(logo);
    });

    const pickColor = (color: string) => {
        haptics("selection");
        onChange({ ...value, color });
    };
    const pickEmoji = (emoji: string) => {
        haptics("selection");
        link.drop();
        onChange(withEmoji(value, emoji));
    };
    const pickIcon = (icon: string) => {
        haptics("selection");
        link.drop();
        onChange(withIcon(value, icon));
    };

    const picking = useRef(false);
    const pickFromLibrary = useAtomAction(
        pickLibraryPhotoCommand,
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

    // A rejected launch (revoked permission, host torn down) looks like a missed tap, so it is said out loud,
    // inline under the well: the sheet covers the toast viewport, and an alert would be a second modal.
    const pickPhoto = () => {
        if (picking.current) {
            return;
        }
        picking.current = true;
        setPhotoFailed(false);
        pickFromLibrary(value);
    };

    let panel: ReactNode;
    if (tab === "photo") {
        panel = (
            <PhotoPanel
                failed={photoFailed}
                link={link}
                onColorChange={(color) => onChange({ ...value, photoColor: color })}
                onPick={pickPhoto}
                photoColor={value.photoColor}
                uri={value.photoUri}
            />
        );
    } else if (tab === "emoji") {
        panel = (
            <VStack alignment="leading" modifiers={[padding({ bottom: 24, horizontal: SYMBOL_MARGIN })]} spacing={20}>
                {CATEGORY_EMOJI_GROUPS.map((group) => (
                    <VStack alignment="leading" key={group.titleKey} spacing={SYMBOL_GAP}>
                        <GroupHeader title={t(group.titleKey)} />
                        <EmojiRows
                            cell={emojiCell}
                            emojis={group.emoji}
                            onSelect={pickEmoji}
                            selectedEmoji={value.emoji ?? ""}
                            tint={glyphTint}
                        />
                    </VStack>
                ))}
            </VStack>
        );
    } else if (searching && searchResults.length === 0) {
        panel = (
            <VStack modifiers={[padding({ top: 60 })]}>
                <SwiftText modifiers={[EMPTY_TEXT, foregroundStyle(SECONDARY_LABEL)]}>
                    {t("transaction.identity.noIcons")}
                </SwiftText>
            </VStack>
        );
    } else if (searching) {
        panel = (
            <VStack alignment="leading" modifiers={[padding({ bottom: 24, horizontal: SYMBOL_MARGIN, top: 4 })]}>
                <IconRows
                    cell={iconCell}
                    keys={searchResults}
                    labelFor={labelFor}
                    onSelect={pickIcon}
                    selectedIcon={value.icon ?? ""}
                    tint={glyphTint}
                />
            </VStack>
        );
    } else {
        panel = (
            <VStack alignment="leading" modifiers={[padding({ bottom: 24, horizontal: SYMBOL_MARGIN })]} spacing={20}>
                {CATEGORY_ICON_GROUPS.map((group) => (
                    <VStack alignment="leading" key={group.titleKey} spacing={SYMBOL_GAP}>
                        <GroupHeader title={t(group.titleKey)} />
                        <IconRows
                            cell={iconCell}
                            keys={group.keys}
                            labelFor={labelFor}
                            onSelect={pickIcon}
                            selectedIcon={value.icon ?? ""}
                            tint={glyphTint}
                        />
                    </VStack>
                ))}
            </VStack>
        );
    }

    return (
        <VStack modifiers={[background(colors.groupedBackground)]} spacing={0}>
            <HStack modifiers={[padding({ bottom: 8, horizontal: 20, top: 16 })]}>
                <Spacer />
                <Button label={t("common.done")} modifiers={[font({ weight: "semibold" })]} onPress={onDone} />
            </HStack>

            <Picker
                modifiers={[pickerStyle("segmented"), padding({ bottom: 12, horizontal: 20 })]}
                // SAFETY: the picker reports an index into the options this component
                // renders, which are exactly `IdentityTab`'s members.
                onSelectionChange={(next) => setTab(next as IdentityTab)}
                selection={tab}
            >
                {tabs.map((option) => (
                    <SwiftText key={option} modifiers={[tag(option)]}>
                        {t(IDENTITY_TAB_LABEL[option])}
                    </SwiftText>
                ))}
            </Picker>

            {/* The emoji palette has no keywords to search against. */}
            {tab === "icons" ? (
                <HStack
                    modifiers={[
                        padding({ horizontal: 10, vertical: 8 }),
                        background(SEARCH_FIELD_BACKGROUND, SEARCH_FIELD_OUTLINE),
                        padding({ bottom: 12, horizontal: 20 }),
                    ]}
                    spacing={8}
                >
                    <SwiftImage color={SECONDARY_LABEL} size={15} systemName="magnifyingglass" />
                    <TextField
                        modifiers={[textInputAutocapitalization("never")]}
                        onTextChange={setQuery}
                        placeholder={t("transaction.identity.searchIcons")}
                        text={queryState}
                    />
                    {searching ? (
                        <Button
                            modifiers={[buttonStyle("plain"), accessibilityLabel(t("common.clearSearch"))]}
                            onPress={() => {
                                queryState.set("");
                                setQuery("");
                            }}
                        >
                            <SwiftImage color={SECONDARY_LABEL} size={15} systemName="xmark.circle.fill" />
                        </Button>
                    ) : null}
                </HStack>
            ) : null}

            {/* The photo tab has its own colour control. */}
            {showsColorRail && tab !== "photo" ? (
                <ColorRail onSelect={pickColor} selected={value.color} usedColors={usedColors} />
            ) : null}

            {/* Dragging the glyphs is the only way to put the search keyboard away. */}
            <ScrollView modifiers={[scrollDismissesKeyboard("immediately")]} showsIndicators={false}>
                {panel}
            </ScrollView>
        </VStack>
    );
}

/** Not pinned: @expo/ui's ScrollView has no `pinnedViews` equivalent. */
function GroupHeader({ title }: { title: string }) {
    return (
        <SwiftText modifiers={[GROUP_TITLE, foregroundStyle(SECONDARY_LABEL), padding({ vertical: 8 })]}>
            {title}
        </SwiftText>
    );
}

function IconRows({
    keys,
    tint,
    selectedIcon,
    cell,
    labelFor,
    onSelect,
}: {
    keys: readonly string[];
    tint: string;
    selectedIcon: string;
    cell: number;
    labelFor: (key: string) => string;
    onSelect: (key: string) => void;
}) {
    return (
        <VStack alignment="leading" spacing={SYMBOL_GAP}>
            {chunkRows(keys, ICON_COLUMNS).map((row, index) => (
                <HStack alignment="top" key={String(index)} spacing={SYMBOL_GAP}>
                    {row.map((key) => (
                        <RNHostView key={key} matchContents>
                            <SymbolIconCell
                                iconKey={key}
                                label={labelFor(key)}
                                onPress={() => onSelect(key)}
                                selected={key === selectedIcon}
                                size={cell}
                                tint={tint}
                            />
                        </RNHostView>
                    ))}
                </HStack>
            ))}
        </VStack>
    );
}

function EmojiRows({
    emojis,
    tint,
    selectedEmoji,
    cell,
    onSelect,
}: {
    emojis: readonly string[];
    tint: string;
    selectedEmoji: string;
    cell: number;
    onSelect: (emoji: string) => void;
}) {
    return (
        <VStack alignment="leading" spacing={SYMBOL_GAP}>
            {chunkRows(emojis, SYMBOL_COLUMNS).map((row, index) => (
                <HStack key={String(index)} spacing={SYMBOL_GAP}>
                    {row.map((emoji) => (
                        <RNHostView key={emoji} matchContents>
                            <SymbolEmojiCell
                                emoji={emoji}
                                onPress={() => onSelect(emoji)}
                                selected={emoji === selectedEmoji}
                                size={cell}
                                tint={tint}
                            />
                        </RNHostView>
                    ))}
                </HStack>
            ))}
        </VStack>
    );
}

function ColorRail({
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
        <ScrollView axes="horizontal" modifiers={[padding({ bottom: 8 })]} showsIndicators={false}>
            <HStack modifiers={[padding({ horizontal: 20 })]} spacing={12}>
                {CATEGORY_PALETTE.map((hex, index) => (
                    <RNHostView key={hex} matchContents>
                        <ColorSwatch
                            hex={hex}
                            label={t("transaction.identity.colorSwatch", {
                                position: index + 1,
                                total: CATEGORY_PALETTE.length,
                            })}
                            onPress={() => onSelect(hex)}
                            selected={selected === hex}
                            used={usedColors.includes(hex)}
                        />
                    </RNHostView>
                ))}
                {/* Bare on purpose: the wheel streams a colour per finger move and would buzz the whole drag. */}
                <ColorPicker
                    label={t("transaction.identity.color")}
                    modifiers={[labelsHidden(), fixedSize()]}
                    onSelectionChange={onSelect}
                    selection={selected ?? CATEGORY_PALETTE[0]}
                />
            </HStack>
        </ScrollView>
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
    const colors = useColors();
    const t = useTranslation();
    return (
        <VStack modifiers={[padding({ bottom: 24, horizontal: SYMBOL_MARGIN, top: 6 })]} spacing={0}>
            <RNHostView matchContents>
                <PhotoWell colors={colors} onPress={onPick} uri={uri} />
            </RNHostView>

            <SwiftText
                modifiers={[
                    SUBHEADLINE,
                    foregroundStyle(failed ? colors.danger : SECONDARY_LABEL),
                    multilineTextAlignment("center"),
                    padding({ bottom: 12, top: 10 }),
                ]}
            >
                {failed
                    ? t("alerts.photo.failed")
                    : t(uri ? "transaction.identity.changePhotoPrompt" : "transaction.identity.selectPhotoPrompt")}
            </SwiftText>

            <RNHostView matchContents={{ vertical: true }}>
                <LinkField link={link} />
            </RNHostView>

            <LinkStatusLine status={shownLinkStatus(link.status, uri)} />

            <VStack alignment="leading" spacing={8}>
                <SwiftText modifiers={[SECTION_LABEL, textCase("uppercase"), foregroundStyle(SECONDARY_LABEL)]}>
                    {t("transaction.identity.color")}
                </SwiftText>

                <HStack
                    modifiers={[padding({ horizontal: 15, vertical: 13 }), background(colors.surface, CARD_OUTLINE)]}
                    spacing={12}
                >
                    <SwiftImage
                        color={uri ? colors.income : withAlpha(colors.muted, 0.35)}
                        size={14}
                        systemName="checkmark"
                    />
                    <VStack alignment="leading" spacing={1}>
                        <SwiftText modifiers={[SUBHEADLINE]}>{t("transaction.identity.autoDetected")}</SwiftText>
                        <SwiftText modifiers={[CAPTION2, foregroundStyle(SECONDARY_LABEL)]}>
                            {t(uri ? "transaction.identity.primaryColor" : "transaction.identity.pickPhotoFirst")}
                        </SwiftText>
                    </VStack>
                    <Spacer />
                    <ColorPicker
                        label=""
                        modifiers={[labelsHidden(), fixedSize()]}
                        onSelectionChange={onColorChange}
                        selection={photoColor ?? CATEGORY_PALETTE[0]}
                    />
                </HStack>
            </VStack>
        </VStack>
    );
}

function LinkField({ link }: { link: ReturnType<typeof useLinkLogo> }) {
    const t = useTranslation();
    const colors = useColors();
    return (
        <View>
            <InputGroup>
                <InputGroup.Prefix className="px-2.5" isDecorative>
                    <HugeiconsIcon color={colors.muted} icon={Link01Icon} size={16} strokeWidth={2} />
                </InputGroup.Prefix>
                <InputGroup.Input
                    accessibilityLabel={t("transaction.identity.link")}
                    autoCapitalize="none"
                    autoCorrect={false}
                    clearButtonMode="never"
                    keyboardType="url"
                    onChangeText={link.change}
                    onSubmitEditing={link.submit}
                    placeholder={t("transaction.identity.link")}
                    returnKeyType="go"
                    size="sm"
                    textContentType="URL"
                    value={link.text}
                />
                {link.text === "" ? null : (
                    <InputGroup.Suffix className="px-2.5">
                        <Pressable
                            accessibilityLabel={t("transaction.identity.linkClear")}
                            accessibilityRole="button"
                            hitSlop={{ bottom: 15, left: 10, right: 12, top: 15 }}
                            onPress={link.clear}
                        >
                            <HugeiconsIcon color={colors.muted} icon={Cancel01Icon} size={15} strokeWidth={2} />
                        </Pressable>
                    </InputGroup.Suffix>
                )}
            </InputGroup>
        </View>
    );
}

/** Always laid out, so the colour row below does not jump as the lookup moves between states. */
function LinkStatusLine({ status }: { status: LinkStatus }) {
    const t = useTranslation();
    const colors = useColors();
    let line: ReactNode = null;
    if (status.kind === "checking") {
        line = (
            <SwiftText modifiers={[FOOTNOTE, foregroundStyle(SECONDARY_LABEL)]}>
                {t("transaction.website.checking")}
            </SwiftText>
        );
    } else if (status.kind === "found") {
        line = (
            <HStack spacing={6}>
                <SwiftImage color={colors.income} size={15} systemName="checkmark.circle.fill" />
                <SwiftText modifiers={[FOOTNOTE_STRONG, foregroundStyle(colors.income)]}>
                    {t(LINK_FOUND_LABEL[status.source])}
                </SwiftText>
                <SwiftText modifiers={[FOOTNOTE, foregroundStyle(SECONDARY_LABEL), lineLimit(1)]}>
                    {`· ${status.host}`}
                </SwiftText>
            </HStack>
        );
    } else if (status.kind === "refused" || status.kind === "missing") {
        line = (
            <HStack spacing={6}>
                <SwiftImage color={colors.danger} size={15} systemName="exclamationmark.circle" />
                <SwiftText modifiers={[FOOTNOTE, foregroundStyle(colors.danger)]}>
                    {status.kind === "refused"
                        ? t("transaction.identity.linkRefused", { platform: status.platform })
                        : t("transaction.website.missing")}
                </SwiftText>
            </HStack>
        );
    }
    return (
        <HStack modifiers={[frame({ alignment: "leading", minHeight: 18 }), padding({ bottom: 22, top: 8 })]}>
            {line ?? <Spacer />}
        </HStack>
    );
}

function PhotoWell({
    uri,
    colors,
    onPress,
}: {
    uri: string | null;
    colors: ReturnType<typeof useColors>;
    onPress: () => void;
}) {
    const t = useTranslation();
    return (
        <Pressable
            accessibilityLabel={t(uri ? "transaction.identity.changePhoto" : "transaction.identity.selectPhoto")}
            accessibilityRole="button"
            onPress={onPress}
            style={({ pressed }) => ({
                alignItems: "center",
                backgroundColor: withAlpha(colors.muted, 0.12),
                borderRadius: PHOTO_WELL_RADIUS,
                height: PHOTO_WELL,
                justifyContent: "center",
                opacity: pressed ? 0.8 : 1,
                overflow: "hidden",
                width: PHOTO_WELL,
            })}
        >
            {uri ? (
                <Image contentFit="cover" source={{ uri }} style={{ height: PHOTO_WELL, width: PHOTO_WELL }} />
            ) : (
                <SymbolView name="photo" size={42} tintColor={colors.muted} type="monochrome" />
            )}
        </Pressable>
    );
}

export function IdentityPickerHost(props: IdentityPickerContentProps) {
    return (
        <Host style={{ flex: 1 }}>
            <IdentityPickerContent {...props} />
        </Host>
    );
}

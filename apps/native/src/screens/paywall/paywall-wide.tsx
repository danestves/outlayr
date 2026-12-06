import { Image } from "expo-image";
import type { ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import oriWave from "@/assets/images/ori/wave.webp";
import { Text } from "@/components/text";
import { ScreenPane } from "@/navigation/screen-frame";

import { BoltMark, StickerCard, StickerSync } from "./paywall-icons";
import { PAYWALL } from "./paywall-palette";
import type { BandCopy } from "./paywall-parts";
import { BandGlow } from "./paywall-parts";

/** The mock's 420pt panel, at 45% so a 650pt modal still leaves the offer about 355pt. */
const PANEL_BASIS = "45%";
const PANEL_MAX = 420;
const PANEL_PADDING = 36;
const ORI_SIZE = 240;
const ORI_INSET = 10;
const ORI_BOTTOM = 24;
const STICKER_INSET = ORI_INSET + 18;
const STICKER_TOP_IN_ORI = 148;
const SYNC_SIZE = 58;
const CARD_HEIGHT = 64;
const TILES_BOTTOM = 37;
const PANE_LEFT = 48;
const PANE_RIGHT = 44;
const PANE_TOP = 64;
const PANE_BOTTOM = 24;
const DOCK_GAP = 32;

function stickerBottom(size: number) {
    return ORI_BOTTOM + ORI_SIZE - STICKER_TOP_IN_ORI - size;
}

export function PaywallWide({
    body,
    copy,
    dock,
    pro,
    sticker,
    tiles,
}: {
    body: ReactNode;
    copy: BandCopy;
    dock: ReactNode;
    pro: boolean;
    sticker: "card" | "sync" | null;
    tiles: readonly ReactNode[];
}) {
    const insets = useSafeAreaInsets();
    return (
        <View style={{ backgroundColor: PAYWALL.ground, flex: 1, flexDirection: "row" }}>
            <View
                style={{
                    backgroundColor: PAYWALL.orange,
                    flexBasis: PANEL_BASIS,
                    flexGrow: 0,
                    flexShrink: 0,
                    maxWidth: PANEL_MAX,
                    overflow: "hidden",
                }}
            >
                <BandGlow />
                <View style={{ paddingHorizontal: PANEL_PADDING, paddingTop: insets.top + 52 }}>
                    <View style={{ alignItems: "center", flexDirection: "row", gap: 9 }}>
                        <BoltMark size={26} />
                        <Text
                            className="font-mono text-[10.5px] tracking-[1.3px] uppercase"
                            style={{ color: PAYWALL.ink }}
                        >
                            {copy.eyebrow}
                        </Text>
                    </View>
                    <Text
                        accessibilityRole="header"
                        className="font-sans-bold text-[48px] leading-[46px]"
                        style={{ color: PAYWALL.ink, letterSpacing: -2, marginTop: 18 }}
                    >
                        {copy.heading}
                    </Text>
                    <Text
                        className="font-sans-bold text-[15px] leading-[20px]"
                        style={{ color: PAYWALL.ink, marginTop: 4 }}
                    >
                        {copy.sub}
                    </Text>
                </View>
                <View style={{ flex: 1, minHeight: 0, overflow: "hidden" }}>
                    <Image
                        contentFit="contain"
                        source={oriWave}
                        style={{
                            bottom: ORI_BOTTOM,
                            height: ORI_SIZE,
                            position: "absolute",
                            right: ORI_INSET,
                            width: ORI_SIZE,
                        }}
                    />
                    {sticker === "sync" ? (
                        <View style={{ bottom: stickerBottom(SYNC_SIZE), position: "absolute", right: STICKER_INSET }}>
                            <StickerSync size={SYNC_SIZE} />
                        </View>
                    ) : null}
                    {sticker === "card" ? (
                        <View
                            style={{ bottom: stickerBottom(CARD_HEIGHT), position: "absolute", right: STICKER_INSET }}
                        >
                            <StickerCard />
                        </View>
                    ) : null}
                </View>
                {tiles.length === 0 ? null : (
                    <View
                        style={{
                            flexDirection: "row",
                            gap: 12,
                            paddingBottom: TILES_BOTTOM + insets.bottom,
                            paddingHorizontal: PANEL_PADDING,
                        }}
                    >
                        {tiles}
                    </View>
                )}
            </View>
            <ScreenPane style={{ flex: 1 }}>
                <View
                    style={{
                        flex: 1,
                        paddingBottom: PANE_BOTTOM + insets.bottom,
                        paddingLeft: PANE_LEFT,
                        paddingRight: PANE_RIGHT,
                        paddingTop: PANE_TOP,
                    }}
                >
                    <ScrollView
                        alwaysBounceVertical={false}
                        showsVerticalScrollIndicator={false}
                        style={pro ? { flexGrow: 1, flexShrink: 1 } : { flexGrow: 0, flexShrink: 1 }}
                    >
                        {body}
                    </ScrollView>
                    <View
                        style={
                            pro
                                ? {
                                      borderColor: PAYWALL.line,
                                      borderTopWidth: 1,
                                      marginTop: DOCK_GAP,
                                      paddingTop: 16,
                                  }
                                : { marginTop: DOCK_GAP }
                        }
                    >
                        {dock}
                    </View>
                </View>
            </ScreenPane>
        </View>
    );
}

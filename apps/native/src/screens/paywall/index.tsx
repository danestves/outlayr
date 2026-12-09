import { Image } from "expo-image";
import type { ReactNode } from "react";
import { Platform, Pressable, ScrollView, View } from "react-native";
import Animated, { FadeIn, LayoutAnimationConfig, ReduceMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import oriWave from "@/assets/images/ori/wave.webp";
import { Text } from "@/components/text";
import type { PaywallTrigger } from "@/domain/paywall-trigger";
import { useAccessibilityTextSize } from "@/hooks/use-accessibility-text-size";
import { useLongWait } from "@/hooks/use-long-wait";
import { useTranslation } from "@/i18n/context";
import { openWebLink } from "@/lib/web-link";
import { useWideScreen } from "@/navigation/screen-frame";

import { BandChrome } from "./band-chrome";
import { FeatureRow, KeepRow } from "./feature-rows";
import { LegalRow } from "./legal-row";
import { PaywallCta } from "./paywall-cta";
import { BoltMark, StickerCard, StickerSync } from "./paywall-icons";
import { PAYWALL } from "./paywall-palette";
import type { BandCopy, PaywallPersonal } from "./paywall-parts";
import {
    BandGlow,
    ctaLabelOf,
    Cta,
    Dock,
    fromPrice,
    KeepLine,
    rowsOf,
    TierTile,
    TILE_HEIGHT,
    TrialTerms,
} from "./paywall-parts";
import { PaywallWide } from "./paywall-wide";
import { PlanChoices } from "./plan-choices";
import { ProStatusBody, proActionOf, proSubline } from "./pro-status";
import { PurchaseFailure, NoCloudNotice } from "./sale-notices";
import { StoreTerms } from "./store-terms";
import { usePaywallFlow } from "./use-paywall-flow";
import type { LeaveOutcome, PaywallFlow } from "./use-paywall-flow";

const BAND_HEIGHT = 272;
const PERSONAL_BAND_HEIGHT = BAND_HEIGHT + 16;
const TILE_OVERLAP = 48;
const TILE_TOP = BAND_HEIGHT - TILE_OVERLAP;
const PERSONAL_TILE_TOP = TILE_TOP + 16;
const HERO_HEIGHT = TILE_TOP + TILE_HEIGHT;
const PERSONAL_HERO_HEIGHT = PERSONAL_TILE_TOP + TILE_HEIGHT;
const ORI_SIZE = 230;
const MODE_ENTERING = FadeIn.duration(220).reduceMotion(ReduceMotion.System);
const SYNC_STICKER_SIZE = 58;

function Band({ copy, height, sticker }: { copy: BandCopy; height?: number; sticker: "card" | "sync" | null }) {
    const insets = useSafeAreaInsets();
    return (
        <View style={{ backgroundColor: PAYWALL.orange, height, overflow: "hidden" }}>
            <BandGlow />
            <View
                style={{
                    paddingBottom: height === undefined ? 28 : 0,
                    paddingLeft: 20,
                    paddingRight: 20,
                    // Android draws an opaque header above the band, which already clears the status bar.
                    paddingTop: (Platform.OS === "ios" ? insets.top : 0) + 8,
                }}
            >
                <View style={{ alignItems: "center", flexDirection: "row", gap: 9 }}>
                    <BoltMark size={26} />
                    <Text className="font-mono text-[10.5px] tracking-[1.3px] uppercase" style={{ color: PAYWALL.ink }}>
                        {copy.eyebrow}
                    </Text>
                </View>
                <Text
                    accessibilityRole="header"
                    className="font-sans-bold text-[40px] leading-[40px]"
                    style={{ color: PAYWALL.ink, letterSpacing: -1.6, marginTop: 18, width: 210 }}
                >
                    {copy.heading}
                </Text>
                <Text
                    className="font-sans-bold text-[14px] leading-[18px]"
                    style={{ color: PAYWALL.ink, marginTop: 4, width: 210 }}
                >
                    {copy.sub}
                </Text>
            </View>
            <Image
                contentFit="contain"
                source={oriWave}
                style={{ height: ORI_SIZE, position: "absolute", right: -6, top: 18, width: ORI_SIZE }}
            />
            {sticker === "sync" ? (
                <View style={{ position: "absolute", right: 12, top: 166 }}>
                    <StickerSync size={SYNC_STICKER_SIZE} />
                </View>
            ) : null}
            {sticker === "card" ? (
                <View style={{ position: "absolute", right: 0, top: 160 }}>
                    <StickerCard />
                </View>
            ) : null}
        </View>
    );
}

/** The status screen's one action: confirm a purchase the server missed, or open the store's own sheet. */
function ProStatusActions({ flow, wide }: { flow: PaywallFlow; wide: boolean }) {
    const t = useTranslation();
    const action = proActionOf(flow);
    const checking = useLongWait(flow.busy === "confirm");
    return (
        <>
            {action === null ? null : (
                <Cta
                    busy={action.kind === "confirm" && checking}
                    busyLabel={t("pro.checking")}
                    disabled={flow.busy !== null || (action.kind === "confirm" && checking)}
                    label={t(action.label, action.params)}
                    onPress={action.kind === "confirm" ? flow.confirm : () => openWebLink(action.url)}
                    testID={action.kind === "confirm" ? "paywall-confirm" : "paywall-manage"}
                />
            )}
            {flow.failure === null ? null : <PurchaseFailure message={t(flow.failure)} />}
            {flow.ownsLeave ? (
                <View style={{ paddingTop: 8 }}>
                    <PaywallCta
                        busy={false}
                        busyLabel=""
                        disabled={false}
                        label={t("common.continue")}
                        onPress={() => flow.leave("pro")}
                        testID="paywall-continue"
                    />
                </View>
            ) : null}
            <LegalRow
                disabled={flow.busy !== null}
                noCloud={flow.noCloud}
                onRestore={flow.restore}
                restoring={flow.busy === "restore"}
                wrap={wide}
            />
        </>
    );
}

// Large text grows the band to its copy and stacks the tiles below it instead of overlapping a fixed band.
function Hero({
    band,
    height,
    overlap,
    tileTop,
    tiles,
}: {
    band: ReactNode;
    height: number;
    overlap: boolean;
    tileTop: number;
    tiles: readonly ReactNode[];
}) {
    if (tiles.length === 0) {
        return band;
    }
    if (overlap) {
        return (
            <View style={{ height }}>
                {band}
                <View
                    style={{ flexDirection: "row", gap: 12, left: 20, position: "absolute", right: 20, top: tileTop }}
                >
                    {tiles}
                </View>
            </View>
        );
    }
    return (
        <>
            {band}
            <View style={{ gap: 12, paddingHorizontal: 20, paddingTop: 16 }}>{tiles}</View>
        </>
    );
}

export function Paywall({
    onLeave,
    personal,
    trigger,
}: {
    onLeave?: (outcome: LeaveOutcome) => void;
    personal?: PaywallPersonal;
    trigger?: typeof PaywallTrigger.Type;
}) {
    const flow = usePaywallFlow({ onLeave, trigger });
    return <PaywallView flow={flow} personal={personal} />;
}

export function PaywallView({ flow, personal }: { flow: PaywallFlow; personal?: PaywallPersonal }) {
    const t = useTranslation();
    const largeText = useAccessibilityTextSize();
    const wideScreen = useWideScreen();
    // Android keeps the stacked phone layout; the two-panel offer is drawn for the Duo.
    const wide = Platform.OS === "ios" && wideScreen && !largeText;
    const buys = flow.mode === "buy" || flow.mode === "upgrade";
    // The status page keeps its own copy: a saved purchase is not an offer.
    const offer = flow.mode === "pro" ? undefined : personal;

    let copy: BandCopy;
    if (flow.mode === "pro") {
        copy = { eyebrow: t("pro.v2.eyebrow"), heading: t("pro.v2.pro.title"), sub: proSubline(flow, t) };
    } else if (flow.tier === "pro_banking") {
        copy = {
            eyebrow: t("pro.v2.banking.eyebrow"),
            heading: offer?.heading ?? t("pro.v2.title"),
            sub: t("pro.v2.banking.sub"),
        };
    } else if (offer === undefined) {
        copy = { eyebrow: t("pro.v2.eyebrow"), heading: t("pro.v2.title"), sub: t("pro.v2.sub") };
    } else {
        copy = { eyebrow: t("pro.v2.eyebrow"), heading: offer.heading, sub: offer.sub };
    }

    let sticker: "card" | "sync" | null = null;
    if (flow.tier === "pro_banking") {
        sticker = "card";
    } else if (buys) {
        sticker = "sync";
    }
    const fixed = buys && !largeText;
    let bandHeight: number | undefined;
    if (fixed) {
        bandHeight = offer === undefined ? BAND_HEIGHT : PERSONAL_BAND_HEIGHT;
    }
    const band = <Band copy={copy} height={bandHeight} sticker={largeText ? null : sticker} />;
    const tiers = buys ? flow.tiers : [];
    const overlap = fixed && tiers.length > 0;
    const tileTop = offer === undefined ? TILE_TOP : PERSONAL_TILE_TOP;
    const heroHeight = offer === undefined ? HERO_HEIGHT : PERSONAL_HERO_HEIGHT;
    const tiles = tiers.map((tier) => (
        <TierTile
            current={flow.mode === "upgrade" && tier === "pro"}
            grow={wide}
            key={tier}
            onPress={() => flow.selectTier(tier)}
            price={fromPrice(flow.plans, tier)}
            selected={tier === flow.tier}
            stacked={!wide && !overlap}
            tier={tier}
        />
    ));
    const hero = <Hero band={band} height={heroHeight} overlap={overlap} tileTop={tileTop} tiles={tiles} />;

    const keep = offer?.keep;
    const rows = rowsOf(flow.tier).filter((row) => row.title !== "pro.v2.row.accounts" || keep === undefined);
    const body =
        flow.mode === "pro" ? (
            <ProStatusBody flow={flow} />
        ) : (
            <View style={{ gap: 14 }}>
                {keep === undefined ? null : <KeepRow detail={keep.detail} domains={keep.domains} title={keep.title} />}
                {rows.map((row) => (
                    <FeatureRow detail={row.detail} icon={row.icon} key={row.title} title={row.title} />
                ))}
            </View>
        );

    const dock =
        flow.mode === "pro" ? (
            <ProStatusActions flow={flow} wide={wide} />
        ) : (
            <>
                {flow.noCloud ? <NoCloudNotice /> : null}
                {flow.canBuy ? (
                    <>
                        <PlanChoices
                            disabled={flow.busy !== null}
                            empty={flow.empty}
                            onRetry={flow.retry}
                            onSelect={flow.select}
                            plans={flow.plans === null ? null : flow.choices}
                            selected={flow.period}
                        />
                        <StoreTerms plan={flow.plan} />
                        {flow.plan?.trial == null ? <KeepLine /> : null}
                        {flow.failure === null ? null : <PurchaseFailure message={t(flow.failure)} />}
                        <Cta
                            busy={flow.busy === "buy"}
                            busyLabel={t("pro.cta.unlocking")}
                            disabled={flow.plan === null || flow.busy !== null}
                            label={ctaLabelOf(flow.plan, flow.mode, t)}
                            onPress={flow.buy}
                            testID="paywall-cta"
                        />
                        <TrialTerms plan={flow.plan} />
                    </>
                ) : null}
                {/* Onboarding locks Back, so without this a free user has no way past the offer. */}
                {flow.ownsLeave ? (
                    <Pressable
                        accessibilityRole="button"
                        disabled={flow.busy !== null}
                        onPress={() => flow.leave("dismissed")}
                        testID="paywall-not-now"
                    >
                        <Text
                            className="font-sans-medium text-subtitle pt-3 text-center"
                            style={{ color: PAYWALL.muted }}
                        >
                            {t("auth.signIn.notNow")}
                        </Text>
                    </Pressable>
                ) : null}
                <LegalRow
                    disabled={flow.busy !== null}
                    noCloud={flow.noCloud}
                    onRestore={flow.restore}
                    restoring={flow.busy === "restore"}
                    wrap={wide}
                />
            </>
        );

    // Keyed by mode so the sale a status page opens fades in at its headline, not the status scroll offset.
    let content: ReactNode;
    if (wide) {
        content = (
            <PaywallWide
                body={body}
                copy={copy}
                dock={dock}
                pro={flow.mode === "pro"}
                sticker={sticker}
                tiles={tiles}
            />
        );
    } else if (largeText) {
        content = (
            <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
                {hero}
                <View style={{ flexGrow: 1, paddingHorizontal: 20, paddingTop: 26 }}>{body}</View>
                <Dock>{dock}</Dock>
            </ScrollView>
        );
    } else {
        content = (
            <>
                {/* A pinned hero plus the dock outgrow short Android screens,
                    which pushed the dock under the nav bar. */}
                <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 16 }}>
                    {hero}
                    <View style={{ paddingHorizontal: 20, paddingTop: 26 }}>{body}</View>
                </ScrollView>
                <Dock>{dock}</Dock>
            </>
        );
    }

    return (
        <LayoutAnimationConfig skipEntering>
            <View className="flex-1" style={{ backgroundColor: PAYWALL.ground }}>
                <BandChrome />
                <Animated.View className="flex-1" entering={MODE_ENTERING} key={flow.mode}>
                    {content}
                </Animated.View>
            </View>
        </LayoutAnimationConfig>
    );
}

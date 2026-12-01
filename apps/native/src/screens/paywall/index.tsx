import type { Tier } from "@outlayr/money/pro-catalog";
import { Image } from "expo-image";
import { useId } from "react";
import type { ReactNode } from "react";
import { Platform, Pressable, ScrollView, View } from "react-native";
import Animated, { FadeIn, LayoutAnimationConfig, ReduceMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from "react-native-svg";

import oriWave from "@/assets/images/ori/wave.webp";
import { BusyText } from "@/components/busy-text";
import { Text } from "@/components/text";
import type { PaywallTrigger } from "@/domain/paywall-trigger";
import type { Plan, Plans } from "@/domain/pro-plans";
import { useAccessibilityTextSize } from "@/hooks/use-accessibility-text-size";
import { useLongWait } from "@/hooks/use-long-wait";
import { useTranslation } from "@/i18n/context";
import type { TranslateFn } from "@/i18n/context";
import { openWebLink } from "@/lib/web-link";

import { BandChrome } from "./band-chrome";
import { ADDON_ROWS, BANKING_ROWS, FeatureRow, PRO_ROWS } from "./feature-rows";
import { LegalRow } from "./legal-row";
import { PaywallCta } from "./paywall-cta";
import { BoltMark, FeatureIcon, StickerCard, StickerSync, TileCheck } from "./paywall-icons";
import { PAYWALL } from "./paywall-palette";
import { PlanChoices } from "./plan-choices";
import { ProStatusBody, proActionOf, proSubline } from "./pro-status";
import { PurchaseFailure, NoCloudNotice } from "./sale-notices";
import type { PaywallMode } from "./sale-state";
import { StoreTerms } from "./store-terms";
import { usePaywallFlow } from "./use-paywall-flow";
import type { LeaveOutcome, PaywallFlow } from "./use-paywall-flow";

const BAND_HEIGHT = 272;
const TILE_HEIGHT = 132;
const TILE_OVERLAP = 48;
const TILE_TOP = BAND_HEIGHT - TILE_OVERLAP;
const HERO_HEIGHT = TILE_TOP + TILE_HEIGHT;
const ORI_SIZE = 230;
const MODE_ENTERING = FadeIn.duration(220).reduceMotion(ReduceMotion.System);
const SYNC_STICKER_SIZE = 58;

interface BandCopy {
    eyebrow: string;
    heading: string;
    sub: string;
}

/** The tier's "from" figure: the annual plan's own per-month price, else the monthly one. */
function fromPrice(plans: Plans | null, tier: Tier): string | null {
    const choices = plans?.[tier] ?? [];
    const annual = choices.find((plan) => plan.period === "annual");
    if (annual?.perMonth != null) {
        return annual.perMonth;
    }
    return choices.find((plan) => plan.period === "monthly")?.priceString ?? null;
}

function BandGlow() {
    const id = useId().replaceAll(/[^a-zA-Z0-9]/g, "");
    return (
        <Svg height={360} style={{ position: "absolute", right: -70, top: -40 }} width={360}>
            <Defs>
                <RadialGradient cx="50%" cy="50%" id={id} r="50%">
                    <Stop offset="0" stopColor={PAYWALL.orangeGlow} />
                    <Stop offset="0.66" stopColor={PAYWALL.orange} />
                    <Stop offset="1" stopColor={PAYWALL.orange} />
                </RadialGradient>
            </Defs>
            <Circle cx={180} cy={180} fill={`url(#${id})`} r={180} />
        </Svg>
    );
}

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

function TierTile({
    current,
    onPress,
    price,
    selected,
    stacked,
    tier,
}: {
    current: boolean;
    onPress: () => void;
    price: string | null;
    selected: boolean;
    stacked: boolean;
    tier: Tier;
}) {
    const t = useTranslation();
    const name = tier === "pro" ? t("pro.v2.tile.pro") : t("pro.v2.tile.proBanking");
    const ink = selected ? PAYWALL.surface : PAYWALL.ink;
    const quiet = selected ? PAYWALL.creamDeep : PAYWALL.faint;
    const priceLine = price === null ? null : t("pro.v2.tile.from", { price });
    let priceNote: ReactNode = null;
    if (current) {
        priceNote = (
            <Text className="text-micro tracking-eyebrow font-mono uppercase" style={{ color: quiet }}>
                {t("pro.v2.tile.current")}
            </Text>
        );
    } else if (priceLine !== null) {
        priceNote = (
            <Text
                adjustsFontSizeToFit
                className="text-micro tracking-eyebrow font-mono uppercase"
                minimumFontScale={0.7}
                numberOfLines={1}
                style={{ color: quiet }}
            >
                {priceLine}
            </Text>
        );
    }
    let indicator: ReactNode = (
        <View
            style={{
                borderColor: PAYWALL.radio,
                borderRadius: 12,
                borderWidth: 2,
                height: 24,
                position: "absolute",
                right: 14,
                top: 14,
                width: 24,
            }}
        />
    );
    if (current) {
        indicator = null;
    } else if (selected) {
        indicator = (
            <View style={{ position: "absolute", right: 12, top: 12 }}>
                <TileCheck size={24} />
            </View>
        );
    }
    return (
        <Pressable
            accessibilityLabel={[name, current ? t("pro.v2.tile.current") : priceLine].filter(Boolean).join(", ")}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected, disabled: current, selected }}
            disabled={current}
            onPress={onPress}
            style={{
                backgroundColor: selected ? PAYWALL.ink : PAYWALL.surface,
                borderColor: selected ? PAYWALL.ink : PAYWALL.ring,
                borderRadius: 22,
                borderWidth: 1.5,
                ...(stacked ? { minHeight: TILE_HEIGHT } : { flex: 1, height: TILE_HEIGHT }),
                paddingHorizontal: 14,
                paddingVertical: 12,
            }}
            testID={`paywall-tile-${tier}`}
        >
            <FeatureIcon name={tier === "pro" ? "sync" : "bank"} size={58} />
            <View style={{ marginTop: 6 }}>
                <Text className="font-sans-bold text-[17px] leading-[22px]" style={{ color: ink }}>
                    {name}
                </Text>
                {priceNote}
            </View>
            {indicator}
        </Pressable>
    );
}

function GoodMark({ size }: { size: number }) {
    return (
        <Svg height={size} viewBox="0 0 22 22" width={size}>
            <Circle cx={11} cy={11} fill={PAYWALL.good} r={11} />
            <Path
                d="M6 11.4l3.1 3.1 6.6-6.6"
                fill="none"
                stroke={PAYWALL.surface}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
            />
        </Svg>
    );
}

function AddonStatus() {
    const t = useTranslation();
    return (
        <View style={{ alignItems: "center", flexDirection: "row", gap: 10, paddingBottom: 4 }}>
            <GoodMark size={22} />
            <Text className="font-sans-bold text-[15.5px]" style={{ color: PAYWALL.ink }}>
                {t("pro.v2.addon.status")}
            </Text>
        </View>
    );
}

function KeepLine() {
    const t = useTranslation();
    return (
        <View
            style={{
                alignItems: "center",
                flexDirection: "row",
                gap: 7,
                justifyContent: "center",
                marginTop: 10,
                paddingHorizontal: 12,
            }}
        >
            <Svg height={15} viewBox="0 0 16 16" width={15}>
                <Path
                    d="M2 8.6 6 12.6 14 3.6"
                    fill="none"
                    stroke={PAYWALL.good}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                />
            </Svg>
            <Text className="shrink text-[12.5px] leading-[17px]" style={{ color: PAYWALL.muted }}>
                {t("pro.v2.keep")}
            </Text>
        </View>
    );
}

function Cta({
    busy = false,
    busyLabel,
    disabled,
    label,
    onPress,
    testID,
}: {
    busy?: boolean;
    busyLabel: string;
    disabled: boolean;
    label: string;
    onPress: () => void;
    testID: string;
}) {
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityState={{ busy, disabled }}
            disabled={disabled}
            onPress={onPress}
            style={{
                alignItems: "center",
                backgroundColor: PAYWALL.indigo,
                borderRadius: 26,
                height: 52,
                justifyContent: "center",
                marginTop: 8,
                opacity: disabled && !busy ? 0.64 : 1,
            }}
            testID={testID}
        >
            {busy ? (
                <BusyText className="font-sans-bold text-[16.5px]" color={PAYWALL.surface}>
                    {busyLabel}
                </BusyText>
            ) : (
                <Text className="font-sans-bold text-[16.5px]" style={{ color: PAYWALL.surface }}>
                    {label}
                </Text>
            )}
        </Pressable>
    );
}

function Dock({ children }: { children: ReactNode }) {
    const insets = useSafeAreaInsets();
    return (
        <View
            style={{
                backgroundColor: PAYWALL.surface,
                borderColor: PAYWALL.line,
                borderTopLeftRadius: 26,
                borderTopRightRadius: 26,
                borderTopWidth: 1,
                paddingBottom: insets.bottom + 8,
                paddingHorizontal: 20,
                paddingTop: 10,
            }}
        >
            {children}
        </View>
    );
}

function ctaLabelOf(plan: Plan | null, mode: PaywallMode, t: TranslateFn): string {
    if (plan === null) {
        return t("common.continue");
    }
    const price = plan.priceString;
    if (mode === "addon") {
        return plan.period === "annual" ? t("pro.v2.cta.addonYear", { price }) : t("pro.v2.cta.addonMonth", { price });
    }
    if (mode === "upgrade") {
        return plan.period === "annual"
            ? t("pro.v2.cta.switchYear", { price })
            : t("pro.v2.cta.switchMonth", { price });
    }
    if (plan.period === "annual") {
        return t("pro.v2.cta.subscribeYear", { price });
    }
    return t("pro.v2.cta.subscribeMonth", { price });
}

function rowsOf(mode: PaywallMode, tier: Tier | null) {
    if (mode === "addon") {
        return ADDON_ROWS;
    }
    return tier === "pro_banking" ? BANKING_ROWS : PRO_ROWS;
}

/** The status screen's one action: confirm a purchase the server missed, or open the store's own sheet. */
function ProStatusDock({ flow }: { flow: PaywallFlow }) {
    const t = useTranslation();
    const action = proActionOf(flow);
    const checking = useLongWait(flow.busy === "confirm");
    return (
        <Dock>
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
            />
        </Dock>
    );
}

// Large text grows the band to its copy and stacks the tiles below it instead of overlapping a fixed band.
function Hero({ band, overlap, tiles }: { band: ReactNode; overlap: boolean; tiles: readonly ReactNode[] }) {
    if (tiles.length === 0) {
        return band;
    }
    if (overlap) {
        return (
            <View style={{ height: HERO_HEIGHT }}>
                {band}
                <View
                    style={{ flexDirection: "row", gap: 12, left: 20, position: "absolute", right: 20, top: TILE_TOP }}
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
    trigger,
}: {
    onLeave?: (outcome: LeaveOutcome) => void;
    trigger?: typeof PaywallTrigger.Type;
}) {
    const flow = usePaywallFlow({ onLeave, trigger });
    return <PaywallView flow={flow} />;
}

export function PaywallView({ flow }: { flow: PaywallFlow }) {
    const t = useTranslation();
    const largeText = useAccessibilityTextSize();
    const buys = flow.mode === "buy" || flow.mode === "upgrade";

    let copy: BandCopy;
    if (flow.mode === "addon") {
        copy = {
            eyebrow: t("pro.v2.addon.eyebrow"),
            heading: t("pro.v2.addon.title"),
            sub: t("pro.v2.addon.sub"),
        };
    } else if (flow.mode === "pro") {
        copy = { eyebrow: t("pro.v2.eyebrow"), heading: t("pro.v2.pro.title"), sub: proSubline(flow, t) };
    } else if (flow.tier === "pro_banking") {
        copy = {
            eyebrow: t("pro.v2.banking.eyebrow"),
            heading: t("pro.v2.title"),
            sub: t("pro.v2.banking.sub"),
        };
    } else {
        copy = { eyebrow: t("pro.v2.eyebrow"), heading: t("pro.v2.title"), sub: t("pro.v2.sub") };
    }

    let sticker: "card" | "sync" | null = null;
    if (flow.mode === "addon" || flow.tier === "pro_banking") {
        sticker = "card";
    } else if (buys) {
        sticker = "sync";
    }
    const fixed = buys && !largeText;
    const band = <Band copy={copy} height={fixed ? BAND_HEIGHT : undefined} sticker={largeText ? null : sticker} />;
    const tiers = buys ? flow.tiers : [];
    const overlap = fixed && tiers.length > 0;
    const tiles = tiers.map((tier) => (
        <TierTile
            current={flow.mode === "upgrade" && tier === "pro"}
            key={tier}
            onPress={() => flow.selectTier(tier)}
            price={fromPrice(flow.plans, tier)}
            selected={tier === flow.tier}
            stacked={!overlap}
            tier={tier}
        />
    ));
    const hero = <Hero band={band} overlap={overlap} tiles={tiles} />;

    const body =
        flow.mode === "pro" ? (
            <ProStatusBody flow={flow} />
        ) : (
            <View style={{ gap: 14 }}>
                {flow.mode === "addon" ? <AddonStatus /> : null}
                {rowsOf(flow.mode, flow.tier).map((row) => (
                    <FeatureRow detail={row.detail} icon={row.icon} key={row.title} title={row.title} />
                ))}
            </View>
        );

    const dock =
        flow.mode === "pro" ? (
            <ProStatusDock flow={flow} />
        ) : (
            <Dock>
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
                        {flow.mode === "addon" ? (
                            <Text
                                className="text-[12.5px] leading-[17px]"
                                style={{ color: PAYWALL.muted, paddingHorizontal: 12, paddingTop: 4 }}
                            >
                                {t("pro.v2.note.addon")}
                            </Text>
                        ) : null}
                        <StoreTerms plan={flow.plan} />
                        {flow.mode === "addon" ? null : <KeepLine />}
                        {flow.failure === null ? null : <PurchaseFailure message={t(flow.failure)} />}
                        <Cta
                            busy={flow.busy === "buy"}
                            busyLabel={t("pro.cta.unlocking")}
                            disabled={flow.plan === null || flow.busy !== null}
                            label={ctaLabelOf(flow.plan, flow.mode, t)}
                            onPress={flow.buy}
                            testID="paywall-cta"
                        />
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
                />
            </Dock>
        );

    // Keyed by mode so the sale a status page opens fades in at its headline, not the status scroll offset.
    const content = largeText ? (
        <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
            {hero}
            <View style={{ flexGrow: 1, paddingHorizontal: 20, paddingTop: 26 }}>{body}</View>
            {dock}
        </ScrollView>
    ) : (
        <>
            {/* A pinned hero plus the dock outgrow short Android screens, which pushed the dock under the nav bar. */}
            <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 16 }}>
                {hero}
                <View style={{ paddingHorizontal: 20, paddingTop: 26 }}>{body}</View>
            </ScrollView>
            {dock}
        </>
    );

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

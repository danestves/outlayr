import type { Tier } from "@outlayr/money/pro-catalog";
import { Image } from "expo-image";
import { Button } from "panelui-native/components/button";
import { useId } from "react";
import type { ReactNode } from "react";
import { Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from "react-native-svg";

import oriWave from "@/assets/images/ori/wave.webp";
import { BusyText } from "@/components/busy-text";
import { Text } from "@/components/text";
import { useNow } from "@/data/use-now";
import { formatChargeDate } from "@/domain/dates";
import type { PaywallTrigger } from "@/domain/paywall-trigger";
import type { Plan, Plans } from "@/domain/pro-plans";
import type { ProStatus } from "@/domain/pro-status";
import { useAccessibilityTextSize } from "@/hooks/use-accessibility-text-size";
import type { TranslationKey } from "@/i18n/catalog";
import { useLanguage, useTranslation } from "@/i18n/context";
import type { TranslateFn } from "@/i18n/context";
import type { Language } from "@/i18n/languages";
import { openWebLink } from "@/lib/web-link";

import { BandChrome } from "./band-chrome";
import { LegalRow } from "./legal-row";
import { PaywallCta } from "./paywall-cta";
import type { FeatureIconName } from "./paywall-icons";
import { BoltMark, FeatureIcon, StickerCard, StickerSync, TileCheck } from "./paywall-icons";
import { PAYWALL } from "./paywall-palette";
import { PlanChoices } from "./plan-choices";
import { PurchaseFailure, NoCloudNotice, UnconfirmedNotice } from "./sale-notices";
import type { PaywallMode } from "./sale-state";
import { StoreTerms } from "./store-terms";
import { usePaywallFlow } from "./use-paywall-flow";
import type { LeaveOutcome } from "./use-paywall-flow";

const BAND_HEIGHT = 272;
const TILE_HEIGHT = 132;
const TILE_OVERLAP = 48;
const TILE_TOP = BAND_HEIGHT - TILE_OVERLAP;
const HERO_HEIGHT = TILE_TOP + TILE_HEIGHT;
const ORI_SIZE = 230;
const SYNC_STICKER_SIZE = 58;

interface BandCopy {
    eyebrow: string;
    heading: string;
    sub: string;
}

interface FeatureRowCopy {
    detail: TranslationKey;
    icon: FeatureIconName;
    title: TranslationKey;
}

const PRO_ROWS = [
    { detail: "pro.v2.row.everyPhone.detail", icon: "sync", title: "pro.v2.row.everyPhone" },
    { detail: "pro.v2.row.autolog.detail", icon: "autolog", title: "pro.v2.row.autolog" },
    { detail: "pro.v2.row.captures.detail", icon: "captures", title: "pro.v2.row.captures" },
    { detail: "pro.v2.row.accounts.detail", icon: "currencies", title: "pro.v2.row.accounts" },
] as const satisfies readonly FeatureRowCopy[];

const BANKING_ROWS = [
    { detail: "pro.v2.row.bank.detail", icon: "bank", title: "pro.v2.row.bank" },
    { detail: "pro.v2.row.everyPhone.detail", icon: "sync", title: "pro.v2.row.everyPhone" },
    { detail: "pro.v2.row.bankAll.detail", icon: "autolog", title: "pro.v2.row.bankAll" },
    { detail: "pro.v2.row.accounts.detail", icon: "currencies", title: "pro.v2.row.accounts" },
] as const satisfies readonly FeatureRowCopy[];

const ADDON_ROWS = [
    { detail: "pro.v2.row.addonAccounts.detail", icon: "bank", title: "pro.v2.row.addonAccounts" },
    { detail: "pro.v2.row.addonKeeps.detail", icon: "keeps", title: "pro.v2.row.addonKeeps" },
    { detail: "pro.v2.row.addonStop.detail", icon: "stop", title: "pro.v2.row.addonStop" },
] as const satisfies readonly FeatureRowCopy[];

function statusLine(status: ProStatus | null, now: Date, t: TranslateFn, language: Language): string {
    if (status === null) {
        return t("pro.alreadyActive");
    }
    if (status.kind === "lifetime") {
        return t("pro.status.lifetime");
    }
    return t(`pro.status.${status.kind}`, { date: formatChargeDate(status.on, now, language) });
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

function FeatureRow({ detail, icon, title }: FeatureRowCopy) {
    const t = useTranslation();
    const heading = t(title);
    const line = t(detail);
    return (
        <View accessibilityLabel={`${heading}. ${line}`} accessible style={{ flexDirection: "row", gap: 14 }}>
            <FeatureIcon name={icon} size={40} />
            <View style={{ flex: 1, justifyContent: "center" }}>
                <Text className="font-sans-bold text-[15.5px] leading-[20px]" style={{ color: PAYWALL.ink }}>
                    {heading}
                </Text>
                <Text className="text-[13px] leading-[18px]" style={{ color: PAYWALL.muted }}>
                    {line}
                </Text>
            </View>
        </View>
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

function InfoNote({ children }: { children: string }) {
    return (
        <View style={{ alignItems: "center", flexDirection: "row", gap: 10, paddingHorizontal: 12, paddingTop: 4 }}>
            <View
                style={{
                    alignItems: "center",
                    backgroundColor: PAYWALL.indigoWash,
                    borderRadius: 11,
                    height: 22,
                    justifyContent: "center",
                    width: 22,
                }}
            >
                <Text className="font-sans-bold text-[12px]" style={{ color: PAYWALL.indigo }}>
                    i
                </Text>
            </View>
            <Text className="shrink text-[12.5px] leading-[17px]" style={{ color: PAYWALL.muted }}>
                {children}
            </Text>
        </View>
    );
}

function Cta({
    busy = false,
    disabled,
    label,
    onPress,
    testID,
}: {
    busy?: boolean;
    disabled: boolean;
    label: string;
    onPress: () => void;
    testID: string;
}) {
    const t = useTranslation();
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
                    {t("pro.cta.unlocking")}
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
    if (plan.period === "monthly") {
        return t("pro.v2.cta.subscribeMonth", { price });
    }
    return t("pro.v2.cta.buyOnce", { price });
}

function rowsOf(mode: PaywallMode, tier: Tier | null): readonly FeatureRowCopy[] {
    if (mode === "addon") {
        return ADDON_ROWS;
    }
    return tier === "pro_banking" ? BANKING_ROWS : PRO_ROWS;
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
    const t = useTranslation();
    const { language } = useLanguage();
    const largeText = useAccessibilityTextSize();
    const now = useNow();
    const flow = usePaywallFlow({ onLeave, trigger });
    const buys = flow.mode === "buy" || flow.mode === "upgrade";
    const status = statusLine(flow.status, new Date(now), t, language);

    let copy: BandCopy;
    if (flow.mode === "addon") {
        copy = {
            eyebrow: t("pro.v2.addon.eyebrow"),
            heading: t("pro.v2.addon.title"),
            sub: t("pro.v2.addon.sub"),
        };
    } else if (flow.mode === "pro") {
        copy = { eyebrow: t("pro.v2.eyebrow"), heading: t("pro.v2.pro.title"), sub: status };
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

    let body: ReactNode;
    if (flow.mode === "pro") {
        body = flow.isMirrored ? null : (
            <View style={{ alignItems: "center", gap: 10, paddingTop: 24 }}>
                <UnconfirmedNotice
                    checking={flow.busy === "confirm"}
                    disabled={flow.busy !== null}
                    onConfirm={flow.confirm}
                />
            </View>
        );
    } else {
        body = (
            <View style={{ gap: 14 }}>
                {flow.mode === "addon" ? <AddonStatus /> : null}
                {rowsOf(flow.mode, flow.tier).map((row) => (
                    <FeatureRow detail={row.detail} icon={row.icon} key={row.title} title={row.title} />
                ))}
            </View>
        );
    }

    const bankingMonthly = flow.plans?.banking.find((plan) => plan.period === "monthly")?.priceString ?? null;
    const { manageUrl } = flow;

    const dock =
        flow.mode === "pro" ? (
            <Dock>
                {manageUrl === null ? null : (
                    <View style={{ paddingBottom: 8 }}>
                        <Button
                            className="rounded-full"
                            fullWidth
                            onPress={() => openWebLink(manageUrl)}
                            size="md"
                            testID="paywall-manage"
                            variant="secondary"
                        >
                            {t("pro.play.manage")}
                        </Button>
                    </View>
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
                        {flow.mode !== "addon" && flow.tier === "pro_banking" && bankingMonthly !== null ? (
                            <InfoNote>{t("pro.v2.note.noLifetime", { price: bankingMonthly })}</InfoNote>
                        ) : null}
                        <StoreTerms plan={flow.plan} />
                        {flow.mode === "addon" ? null : <KeepLine />}
                        {flow.failure === null ? null : <PurchaseFailure message={t(flow.failure)} />}
                        <Cta
                            busy={flow.busy === "buy"}
                            disabled={flow.plan === null || flow.busy !== null}
                            label={ctaLabelOf(flow.plan, flow.mode, t)}
                            onPress={flow.buy}
                            testID="paywall-cta"
                        />
                    </>
                ) : null}
                <LegalRow
                    disabled={flow.busy !== null}
                    noCloud={flow.noCloud}
                    onRestore={flow.restore}
                    restoring={flow.busy === "restore"}
                />
            </Dock>
        );

    if (largeText) {
        return (
            <View className="flex-1" style={{ backgroundColor: PAYWALL.ground }}>
                <BandChrome />
                <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
                    {hero}
                    <View style={{ flexGrow: 1, paddingHorizontal: 20, paddingTop: 26 }}>{body}</View>
                    {dock}
                </ScrollView>
            </View>
        );
    }

    return (
        <View className="flex-1" style={{ backgroundColor: PAYWALL.ground }}>
            <BandChrome />
            {/* A pinned hero plus the dock outgrow short Android screens, which pushed the dock under the nav bar. */}
            <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 16 }}>
                {hero}
                <View style={{ paddingHorizontal: 20, paddingTop: 26 }}>{body}</View>
            </ScrollView>
            {dock}
        </View>
    );
}

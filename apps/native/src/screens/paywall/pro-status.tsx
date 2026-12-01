import type { HeldPlan, Period } from "@outlayr/money/pro-catalog";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import type { Store } from "react-native-purchases";

import { Text } from "@/components/text";
import { useNow } from "@/data/use-now";
import { formatTargetDate } from "@/domain/dates";
import { priceOfProduct } from "@/domain/pro-plans";
import type { ProStatus } from "@/domain/pro-status";
import type { TranslationKey } from "@/i18n/catalog";
import { useLanguage, useTranslation } from "@/i18n/context";
import type { TranslateFn } from "@/i18n/context";
import type { Language } from "@/i18n/languages";
import type { TranslationParams } from "@/i18n/translate";

import { BANKING_ROWS, FeatureRow, PRO_ROWS } from "./feature-rows";
import type { FeatureIconName } from "./paywall-icons";
import { FeatureIcon } from "./paywall-icons";
import { PAYWALL } from "./paywall-palette";
import { DEVICE_STORE } from "./use-paywall-flow";
import type { PaywallFlow } from "./use-paywall-flow";

const DAY_MS = 86_400_000;

const MONO_LABEL = "font-mono text-[10.5px] tracking-[1.3px] uppercase";

const PERIOD_NAME = {
    annual: "pro.plan.annual",
    lifetime: "pro.status.lifetime",
    monthly: "pro.plan.monthly",
} as const satisfies Record<Period, TranslationKey>;

// Captures and currencies read from the phone's own ledger; these three wait for the account.
const NEEDS_SERVER: ReadonlySet<FeatureIconName> = new Set(["sync", "autolog", "bank"]);

/** The period reads as an adjective inside "Pro anual", so it drops the catalog's capital. */
const lowerFirst = (text: string) => `${text.charAt(0).toLowerCase()}${text.slice(1)}`;

function planLabelOf(plan: HeldPlan, banking: boolean, t: TranslateFn): string {
    const period = lowerFirst(t(PERIOD_NAME[plan.period]));
    if (plan.period === "lifetime") {
        const base = `${t("pro.v2.tile.pro")} ${period}`;
        return banking ? `${base} + Banking` : base;
    }
    return `${banking ? t("pro.v2.tile.proBanking") : t("pro.v2.tile.pro")} ${period}`;
}

/** The store's own name, a brand, so it stays untranslated. */
function storeNameOf(store: Store | null): string | null {
    if (store === "APP_STORE") {
        return "App Store";
    }
    return store === "PLAY_STORE" ? "Google Play" : null;
}

/** The band's one-line plan statement, or why there is none. */
export function proSubline(flow: PaywallFlow, t: TranslateFn): string {
    if (!flow.isMirrored) {
        return t("pro.status.unconfirmed");
    }
    if (flow.status === null) {
        return t("pro.alreadyActive");
    }
    if (flow.status.kind === "trial") {
        return t("pro.status.subTrial");
    }
    const lifetime = flow.status.kind === "lifetime";
    if (flow.banking) {
        return t(lifetime ? "pro.status.subLifetimeBanking" : "pro.v2.tile.proBanking");
    }
    return t(lifetime ? "pro.status.lifetime" : "pro.v2.tile.pro");
}

export type ProAction =
    | {
          readonly kind: "confirm";
          readonly label: TranslationKey;
          readonly params?: undefined;
          readonly url: null;
      }
    | {
          readonly kind: "manage";
          readonly label: TranslationKey;
          readonly params?: TranslationParams;
          readonly url: string;
      };

/** Null when there is nothing a Pro owner can press: a lifetime plan outside the add-on has no renewal. */
export function proActionOf(flow: PaywallFlow): ProAction | null {
    if (!flow.isMirrored) {
        return { kind: "confirm", label: "pro.retry", url: null };
    }
    const { manageUrl, status } = flow;
    if (manageUrl === null) {
        return null;
    }
    const subscription = status !== null && status.kind !== "lifetime";
    const otherStore = subscription && flow.store !== DEVICE_STORE ? storeNameOf(flow.store) : null;
    if (otherStore !== null) {
        return { kind: "manage", label: "pro.status.manageStore", params: { store: otherStore }, url: manageUrl };
    }
    // Web (Stripe) and promotional terms still get RevenueCat's portal, under the generic label.
    const label = subscription && status.kind === "ends" ? "pro.year.keep" : "pro.play.manage";
    return { kind: "manage", label, url: manageUrl };
}

interface TrialProgress {
    readonly day: number;
    readonly total: number;
}

function trialProgressOf(since: Date | null, endsOn: Date, now: number): TrialProgress | null {
    if (since === null) {
        return null;
    }
    const total = Math.max(1, Math.round((endsOn.getTime() - since.getTime()) / DAY_MS));
    const elapsed = Math.floor((now - since.getTime()) / DAY_MS) + 1;
    return { day: Math.min(Math.max(elapsed, 1), total), total };
}

function ValueText({ color, text }: { color?: string; text: string }) {
    return (
        <Text
            className="font-sans-bold text-[15px] leading-[20px]"
            style={{ color: color ?? PAYWALL.ink, fontVariant: ["tabular-nums"], textAlign: "right" }}
        >
            {text}
        </Text>
    );
}

function PriceText({ text }: { text: string }) {
    return (
        <Text className="font-mono text-[11.5px]" style={{ color: PAYWALL.muted, fontVariant: ["tabular-nums"] }}>
            {text}
        </Text>
    );
}

function LedgerRow({ below, children, label }: { below?: ReactNode; children: ReactNode; label: string }) {
    return (
        <View
            style={{
                borderBottomWidth: 1,
                borderColor: PAYWALL.line,
                paddingBottom: 12,
                paddingTop: 12,
            }}
        >
            <View style={{ alignItems: "center", flexDirection: "row", gap: 16, justifyContent: "space-between" }}>
                <Text className={MONO_LABEL} style={{ color: PAYWALL.faint }}>
                    {label}
                </Text>
                <View style={{ alignItems: "flex-end", flexShrink: 1 }}>{children}</View>
            </View>
            {below}
        </View>
    );
}

function TrialBar({ date, language, progress }: { date: Date; language: Language; progress: TrialProgress }) {
    const t = useTranslation();
    return (
        <View style={{ paddingTop: 10 }}>
            <View
                style={{
                    backgroundColor: PAYWALL.ring,
                    borderRadius: 2,
                    flexDirection: "row",
                    height: 3,
                    overflow: "hidden",
                }}
            >
                <View style={{ backgroundColor: PAYWALL.orange, flex: progress.day }} />
                <View style={{ flex: progress.total - progress.day }} />
            </View>
            <Text className="text-[11.5px] leading-[16px]" style={{ color: PAYWALL.muted, marginTop: 6 }}>
                {t("pro.status.trialLine", {
                    date: formatTargetDate(date, language),
                    day: progress.day,
                    total: progress.total,
                })}
            </Text>
        </View>
    );
}

function OfferRow({ flow, offer }: { flow: PaywallFlow; offer: "addon" | "upgrade" }) {
    const t = useTranslation();
    const title = t("pro.v2.row.bank");
    const detail = t(offer === "addon" ? "pro.status.offer.addon" : "pro.status.offer.upgrade");
    const action = t(offer === "addon" ? "pro.status.offer.add" : "pro.status.offer.see");
    return (
        <Pressable
            accessibilityLabel={`${title}. ${detail}. ${action}`}
            accessibilityRole="button"
            onPress={flow.openOffer}
            style={{ alignItems: "center", flexDirection: "row", gap: 14 }}
            testID="paywall-open-offer"
        >
            <View style={{ opacity: 0.45 }}>
                <FeatureIcon name="bank" size={40} />
            </View>
            <View style={{ flex: 1, justifyContent: "center" }}>
                <Text className="font-sans-bold text-[15.5px] leading-[20px]" style={{ color: PAYWALL.ink }}>
                    {title}
                </Text>
                <Text className="text-[13px] leading-[18px]" style={{ color: PAYWALL.muted }}>
                    {detail}
                </Text>
            </View>
            <Text className="font-sans-semibold text-[14px]" style={{ color: PAYWALL.indigo }}>
                {action}
            </Text>
        </Pressable>
    );
}

function Included({ flow, language }: { flow: PaywallFlow; language: Language }) {
    const t = useTranslation();
    const rows = flow.banking ? BANKING_ROWS : PRO_ROWS;
    const paused = !flow.isMirrored;
    const { status } = flow;
    const heading =
        status?.kind === "ends" ? (
            <Text className={MONO_LABEL} style={{ color: PAYWALL.red }}>
                {t("pro.status.losing", { date: formatTargetDate(status.on, language) })}
            </Text>
        ) : (
            <Text className={MONO_LABEL} style={{ color: PAYWALL.ink }}>
                {t("pro.status.included")}
            </Text>
        );
    return (
        <View>
            {heading}
            <View style={{ backgroundColor: PAYWALL.ink, height: 1, marginTop: 8 }} />
            <View style={{ gap: 14, marginTop: 14 }}>
                {rows.map((row) => {
                    const waiting = paused && NEEDS_SERVER.has(row.icon);
                    return (
                        <FeatureRow
                            detail={waiting ? "pro.status.paused" : row.detail}
                            dimmed={waiting}
                            icon={row.icon}
                            key={row.title}
                            title={row.title}
                        />
                    );
                })}
                {flow.offer === null ? null : <OfferRow flow={flow} offer={flow.offer} />}
            </View>
        </View>
    );
}

export function ProStatusBody({ flow }: { flow: PaywallFlow }) {
    const t = useTranslation();
    const { language } = useLanguage();
    const now = useNow();
    const { bankingProductId, held: plan, productId, since, status } = flow;
    const storeLabel = storeNameOf(flow.store);

    const chargeRow = (active: Exclude<ProStatus, { kind: "lifetime" }>, below?: ReactNode) => {
        const ends = active.kind === "ends";
        const addon = status?.kind === "lifetime";
        const price = ends ? null : priceOfProduct(flow.plans, addon ? bankingProductId : productId);
        let label: TranslationKey = "pro.status.row.next";
        if (ends) {
            label = addon ? "pro.status.row.bankingEnds" : "pro.status.row.ends";
        }
        return (
            <LedgerRow below={below} key="charge" label={t(label)}>
                <View style={{ alignItems: "baseline", flexDirection: "row", gap: 8 }}>
                    <ValueText color={ends ? PAYWALL.red : PAYWALL.ink} text={formatTargetDate(active.on, language)} />
                    {price === null ? null : <PriceText text={price} />}
                </View>
            </LedgerRow>
        );
    };

    let nextCharge: ReactNode = null;
    if (status?.kind === "lifetime") {
        const addon = flow.bankingStatus;
        nextCharge =
            addon === null || addon.kind === "lifetime" ? (
                <LedgerRow key="charge" label={t("pro.status.row.next")}>
                    <ValueText color={PAYWALL.good} text={t("pro.status.row.never")} />
                </LedgerRow>
            ) : (
                chargeRow(addon)
            );
    } else if (status !== null) {
        const progress = status.kind === "trial" ? trialProgressOf(since, status.on, now) : null;
        nextCharge = chargeRow(
            status,
            progress === null ? null : <TrialBar date={status.on} language={language} progress={progress} />
        );
    }

    return (
        <View>
            {status === null ? null : (
                <View style={{ borderColor: PAYWALL.line, borderTopWidth: 1 }}>
                    {plan === null ? null : (
                        <LedgerRow key="plan" label={t("pro.status.row.plan")}>
                            <ValueText text={planLabelOf(plan, flow.banking, t)} />
                        </LedgerRow>
                    )}
                    {since === null ? null : (
                        <LedgerRow key="since" label={t("pro.status.row.since")}>
                            <ValueText text={formatTargetDate(since, language)} />
                        </LedgerRow>
                    )}
                    {nextCharge}
                    {storeLabel === null ? null : (
                        <LedgerRow key="store" label={t("pro.status.row.store")}>
                            <View style={{ alignItems: "flex-end" }}>
                                <ValueText text={storeLabel} />
                                {flow.store === DEVICE_STORE ? null : (
                                    <Text
                                        className="text-[11.5px] leading-[16px]"
                                        style={{ color: PAYWALL.faint, marginTop: 2, textAlign: "right" }}
                                    >
                                        {t("pro.status.managedThere")}
                                    </Text>
                                )}
                            </View>
                        </LedgerRow>
                    )}
                </View>
            )}
            <View style={{ marginTop: status === null ? 0 : 26 }}>
                <Included flow={flow} language={language} />
            </View>
        </View>
    );
}

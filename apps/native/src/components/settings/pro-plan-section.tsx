import { useAtomValue } from "@effect/atom-react/Hooks";
import type { Period, Tier } from "@outlayr/money/pro-catalog";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { Pressable, View } from "react-native";

import { SettingsSection } from "@/components/list/list-row";
import { Text } from "@/components/text";
import { useRevenueCat } from "@/contexts/revenuecat-context";
import { formatSentenceDate } from "@/domain/dates";
import type { HeldProduct } from "@/domain/held-products";
import type { TranslationKey } from "@/i18n/catalog";
import { useLanguage, useTranslation } from "@/i18n/context";
import type { TranslateFn } from "@/i18n/context";
import type { Language } from "@/i18n/languages";
import { proTermAtom, UNKNOWN_PRO_TERM } from "@/lib/pro-status";
import { openWebLink } from "@/lib/web-link";

const TIER_NAME = {
    banking: "settings.proPlan.banking",
    pro: "settings.proPlan.pro",
    pro_banking: "settings.proPlan.proBanking",
} as const satisfies Record<Tier, TranslationKey>;

const PERIOD_NAME = {
    annual: "settings.proPlan.annual",
    lifetime: "settings.proPlan.lifetime",
    monthly: "settings.proPlan.monthly",
} as const satisfies Record<Period, TranslationKey>;

function nameOf({ plan }: HeldProduct, t: TranslateFn): string {
    if (plan === null) {
        return t(TIER_NAME.pro);
    }
    return `${t(TIER_NAME[plan.tier])} · ${t(PERIOD_NAME[plan.period])}`;
}

function statusOf({ status }: HeldProduct, t: TranslateFn, language: Language): string | null {
    if (status === null) {
        return null;
    }
    if (status.kind === "lifetime") {
        return t("pro.status.lifetime");
    }
    const date = formatSentenceDate(status.on, language);
    if (status.kind === "trial") {
        return t("pro.status.trial", { date });
    }
    return status.kind === "renews" ? t("pro.status.renews", { date }) : t("pro.status.ends", { date });
}

export function ProPlanSection() {
    const t = useTranslation();
    const { language } = useLanguage();
    const entitlement = useRevenueCat();
    const { held, manageUrl } = AsyncResult.getOrElse(
        useAtomValue(proTermAtom(entitlement.kind !== "unconfigured")),
        () => UNKNOWN_PRO_TERM
    );
    if (entitlement.kind !== "pro" || held.length === 0) {
        return null;
    }
    const manage =
        manageUrl === null ? undefined : (
            <Pressable accessibilityRole="link" className="active:opacity-60" onPress={() => openWebLink(manageUrl)}>
                <Text className="text-tint text-subtitle font-sans-semibold">{t("settings.proPlan.manage")}</Text>
            </Pressable>
        );
    return (
        <SettingsSection accessory={manage} title={t("settings.proPlan.title")}>
            {held.map((product) => (
                <View className="border-border flex-row items-center gap-3 border-b py-3.5" key={product.productId}>
                    <Text className="text-body text-foreground flex-1">{nameOf(product, t)}</Text>
                    <Text className="text-muted text-subtitle shrink text-right">{statusOf(product, t, language)}</Text>
                </View>
            ))}
        </SettingsSection>
    );
}

import { useAtomValue } from "@effect/atom-react/Hooks";
import { addMonths } from "@outlayr/money/calendar";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { useRouter } from "expo-router";
import { Button } from "panelui-native/components/button";
import { useRef } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { HeroNumber } from "@/components/amount-text";
import { CloseToolbar } from "@/components/close-toolbar";
import { MonoLabel } from "@/components/mono-label";
import { Text } from "@/components/text";
import { cn } from "@/components/tw";
import { useDisplaySettings } from "@/contexts/display-settings-context";
import { useDatabase } from "@/contexts/local-data-context";
import { useGlobalCurrency } from "@/data/app-meta";
import { useMonthRecap } from "@/data/use-month-recap";
import { useNow } from "@/data/use-now";
import { monthLongTitle } from "@/domain/dates";
import { formatAmount } from "@/domain/money";
import { recapOfferMark } from "@/domain/monthly-recap-offer";
import { paywallHref } from "@/domain/paywall-trigger";
import { recapMonth, recapMonthKey } from "@/domain/recap-month";
import { useLanguage, useTranslation } from "@/i18n/context";
import { useAuthSession } from "@/lib/auth-session";
import { useOnMount, useOnUnmount } from "@/lib/lifecycle";
import { paywallPlansAtom } from "@/lib/paywall-plans";
import { posthog } from "@/lib/posthog";
import { SILENT } from "@/state/atom-command";
import { setNumberSettingCommand } from "@/state/settings-commands";
import { useAtomAction } from "@/state/use-atom-action";

const NARROW_FIGURE = 40;

function changeTone(change: number | null): string {
    if (change === null || change === 0) {
        return "text-foreground";
    }
    return change > 0 ? "text-danger" : "text-income";
}

export function RecapOffer({ month: monthKey }: { month: string | undefined }) {
    const db = useDatabase();
    const t = useTranslation();
    const router = useRouter();
    const { language } = useLanguage();
    const { bottom } = useSafeAreaInsets();
    const { showCents } = useDisplaySettings().state;
    const currency = useGlobalCurrency(db);
    const nowMs = useNow();
    const { billingId } = useAuthSession();
    const month = recapMonth(monthKey, new Date(nowMs));
    const recap = useMonthRecap(db, nowMs, month);
    const loaded = useAtomValue(paywallPlansAtom({ accountId: billingId, attempt: 0 }));
    const plans = AsyncResult.isSuccess(loaded) ? loaded.value : null;
    const plansLoading = AsyncResult.isInitial(loaded);
    const plan = plans?.pro.find((candidate) => candidate.period === "annual") ?? null;
    const money = (amount: number) => formatAmount(Math.abs(amount), currency, showCents, language);
    const change = recap.spentChange;
    const [top] = recap.topCategories;
    const markSeen = useAtomAction(setNumberSettingCommand, {}, SILENT);
    const tapped = useRef(false);
    const via = useRef<"close" | "not_now">("close");

    useOnMount(() => {
        // Exact counts would be a kind of detail the privacy policy does not list, so the event carries only the month.
        posthog?.capture("monthly_recap_viewed", { month: recapMonthKey(month) });
        markSeen({ db, key: "recapOfferSeen", value: recapOfferMark(month) });
    });

    useOnUnmount(() => {
        if (tapped.current) {
            return;
        }
        posthog?.capture("monthly_recap_dismissed", { month: recapMonthKey(month), via: via.current });
    });

    if (recap.entries === 0) {
        return <CloseToolbar placement="left" />;
    }

    const changeLabel = change === null ? "" : `${change > 0 ? "+" : ""}${Math.round(change * 100)}%`;

    const openOffer = () => {
        tapped.current = true;
        posthog?.capture("monthly_recap_offer_tapped", {
            month: recapMonthKey(month),
            offering_id: plan?.offer.presentedOfferingContext?.offeringIdentifier ?? null,
            period: plan?.period ?? null,
            product_id: plan?.offer.product.identifier ?? null,
        });
        router.replace(paywallHref("monthly_recap"));
    };

    const notNow = () => {
        via.current = "not_now";
        router.back();
    };

    return (
        <>
            <CloseToolbar placement="left" />
            <View className="bg-background flex-1">
                <ScrollView
                    contentContainerClassName="px-5 pt-6 pb-6"
                    contentInsetAdjustmentBehavior="automatic"
                    showsVerticalScrollIndicator={false}
                >
                    <MonoLabel>{t("insights.recap.eyebrow", { month: monthLongTitle(month, language) })}</MonoLabel>
                    <Text className="font-sans-semibold text-title text-foreground pt-1">
                        {t("pro.recap.headline", { days: recap.daysLogged, entries: recap.entries })}
                    </Text>

                    <View className="pt-4">
                        <MonoLabel>{t("pro.recap.spent")}</MonoLabel>
                        <View className="pt-0.5">
                            <HeroNumber
                                amount={recap.spent}
                                brandFace
                                code={currency}
                                showCents={showCents}
                                sign="-"
                                size={NARROW_FIGURE}
                            />
                        </View>
                    </View>

                    {change === null && top === undefined ? null : (
                        <View className="border-border mt-4 flex-row border-t pt-3">
                            {change === null ? null : (
                                <View className="flex-1 gap-0.5">
                                    <MonoLabel>
                                        {t("insights.recap.versus", {
                                            month: monthLongTitle(addMonths(month, -1), language),
                                        })}
                                    </MonoLabel>
                                    <Text
                                        className={cn("font-sans-semibold text-title tabular-nums", changeTone(change))}
                                    >
                                        {changeLabel}
                                    </Text>
                                </View>
                            )}
                            {top === undefined ? null : (
                                <View className="flex-1 gap-0.5">
                                    <MonoLabel>{t("pro.recap.topCategory")}</MonoLabel>
                                    <Text className="font-sans-semibold text-title text-foreground" numberOfLines={1}>
                                        {top.name}
                                    </Text>
                                    <Text className="text-footnote text-muted tabular-nums" numberOfLines={1}>
                                        {money(top.amount)}
                                    </Text>
                                </View>
                            )}
                        </View>
                    )}

                    <View className="border-border mt-5 gap-1 border-t pt-4">
                        {plan === null ? null : (
                            <>
                                <Text className="font-sans-semibold text-title text-foreground">
                                    {t("pro.recap.yearly", { price: plan.priceString })}
                                </Text>
                                {plan.perMonth === null ? null : (
                                    <Text className="text-subtitle text-muted">
                                        {t("pro.plan.perMonth", { price: plan.perMonth })}
                                    </Text>
                                )}
                                {plan.trial === null ? null : (
                                    <Text className="text-subtitle text-muted">
                                        {t("pro.plan.trialThen", { days: plan.trial.days, price: plan.priceString })}
                                    </Text>
                                )}
                            </>
                        )}
                        {plan === null && plansLoading ? (
                            <Text className="text-subtitle text-muted">{t("pro.plan.loading")}</Text>
                        ) : null}
                        <Text className="text-footnote text-muted">{t("pro.recap.pitch")}</Text>
                    </View>
                </ScrollView>
                <View className="gap-2.5 px-5 pt-2" style={{ paddingBottom: Math.max(bottom, 16) }}>
                    <Button className="rounded-full" fullWidth onPress={openOffer} size="md" variant="primary">
                        {t("pro.recap.cta")}
                    </Button>
                    <Button className="rounded-full" fullWidth onPress={notNow} size="md" variant="ghost">
                        {t("pro.recap.notNow")}
                    </Button>
                </View>
            </View>
        </>
    );
}

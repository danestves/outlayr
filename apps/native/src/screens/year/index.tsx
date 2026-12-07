import { addDays } from "@outlayr/money/calendar";
import { useRouter } from "expo-router";
import { Button } from "panelui-native/components/button";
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
import { useYearSavings } from "@/data/use-month-savings";
import { useNow } from "@/data/use-now";
import { formatChargeDate, formatTargetMonth } from "@/domain/dates";
import { formatAmount, formatFixed } from "@/domain/money";
import { YEAR_MONTHS } from "@/domain/month-savings";
import { listNames } from "@/domain/savings-names";
import { YEAR_SHEET_LEAD_DAYS } from "@/domain/year-sheet";
import { useHeldSubscription } from "@/hooks/use-held-subscription";
import { useLanguage, useTranslation } from "@/i18n/context";
import { openWebLink } from "@/lib/web-link";
import { useWideScreen } from "@/navigation/screen-frame";
import { SavingsBar, SavingsRow, SavingsSection } from "@/screens/recap/savings-rows";

const PREVIEW_PRICE = 59.99;
const NARROW_FIGURE = 40;
const WIDE_FIGURE = 88;
const WIDE_BAR_HEIGHT = 8;
const WIDE_BOTTOM_PAD = 24;

interface KeptBlockProps {
    amount: number;
    code: string;
    range: string;
    showCents: boolean;
    size: number;
}

function KeptBlock({ amount, code, range, showCents, size }: KeptBlockProps) {
    const t = useTranslation();
    return (
        <>
            <MonoLabel>{range}</MonoLabel>
            <View className="pt-0.5">
                <HeroNumber amount={amount} brandFace code={code} showCents={showCents} sign="" size={size} />
            </View>
            <Text className="text-footnote text-muted pt-0.5">{t("pro.year.keptLine")}</Text>
        </>
    );
}

interface KeptMeterProps {
    height: number;
    kept: number;
    keptLabel: string;
    price: number;
    proLabel: string;
}

function KeptMeter({ height, kept, keptLabel, price, proLabel }: KeptMeterProps) {
    return (
        <>
            <SavingsBar height={height} kept={kept} price={price} />
            <View className="flex-row items-baseline justify-between pt-2">
                <MonoLabel className="text-income">{keptLabel}</MonoLabel>
                <MonoLabel className="text-foreground">{proLabel}</MonoLabel>
            </View>
        </>
    );
}

const STAT_TONE = { foreground: "text-foreground", income: "text-income" } as const;

interface YearStatProps {
    detail?: string;
    divided?: boolean;
    figure: string;
    label: string;
    tone?: keyof typeof STAT_TONE;
}

function YearStat({ detail, divided = false, figure, label, tone = "foreground" }: YearStatProps) {
    return (
        <View className={cn("flex-1", divided && "border-border border-l pl-6")}>
            <MonoLabel>{label}</MonoLabel>
            <Text
                adjustsFontSizeToFit
                className={cn("font-sans-bold text-[44px] leading-[50px] tabular-nums", STAT_TONE[tone])}
                numberOfLines={1}
            >
                {figure}
            </Text>
            {detail === undefined ? null : (
                <Text className="text-footnote text-muted pt-0.5" numberOfLines={2}>
                    {detail}
                </Text>
            )}
        </View>
    );
}

export function Year({ preview }: { preview: boolean }) {
    const db = useDatabase();
    const t = useTranslation();
    const router = useRouter();
    const { language } = useLanguage();
    const { bottom } = useSafeAreaInsets();
    const { showCents } = useDisplaySettings().state;
    const currency = useGlobalCurrency(db);
    const nowMs = useNow();
    const year = useYearSavings(db, nowMs);
    const held = useHeldSubscription();
    const wide = useWideScreen();
    const now = new Date(nowMs);

    const stored =
        held?.plan.period === "annual" && held.status.kind === "renews"
            ? {
                  currency: held.plan.offer.product.currencyCode,
                  manageUrl: held.manageUrl,
                  price: held.plan.offer.product.price,
                  priceString: held.plan.priceString,
                  renewsOn: held.status.on,
              }
            : null;
    const annual =
        stored ??
        (__DEV__ && preview
            ? {
                  currency,
                  manageUrl: null,
                  price: PREVIEW_PRICE,
                  priceString: formatAmount(PREVIEW_PRICE, currency, true, language),
                  renewsOn: addDays(now, YEAR_SHEET_LEAD_DAYS - 2),
              }
            : null);

    if (annual === null) {
        return <CloseToolbar placement="left" />;
    }

    const money = (amount: number) => formatAmount(amount, currency, showCents, language);
    const { manageUrl } = annual;
    const range = t("pro.year.range", {
        from: formatTargetMonth(year.from, language),
        to: formatTargetMonth(year.to, language),
    });
    const keptLabel = t("pro.year.keptLabel", { amount: money(year.kept) });
    const proLabel = t("pro.year.proLabel", { price: annual.priceString });

    if (wide) {
        return (
            <>
                <CloseToolbar placement="left" />
                <View className="bg-background flex-1">
                    <ScrollView
                        contentContainerClassName="px-6 pt-6 pb-6"
                        contentInsetAdjustmentBehavior="automatic"
                        showsVerticalScrollIndicator={false}
                    >
                        <View className="flex-row items-end gap-12">
                            <View className="shrink-0">
                                <KeptBlock
                                    amount={year.kept}
                                    code={currency}
                                    range={range}
                                    showCents={showCents}
                                    size={WIDE_FIGURE}
                                />
                            </View>
                            {annual.currency === currency ? (
                                <View className="flex-1 pb-[30px]">
                                    <KeptMeter
                                        height={WIDE_BAR_HEIGHT}
                                        kept={year.kept}
                                        keptLabel={keptLabel}
                                        price={annual.price}
                                        proLabel={proLabel}
                                    />
                                </View>
                            ) : null}
                        </View>

                        <View className="border-foreground mt-14 flex-row border-t pt-4">
                            <YearStat
                                figure={t("pro.year.outOf", {
                                    count: year.monthsUnder,
                                    total: YEAR_MONTHS,
                                })}
                                label={t("pro.year.underBudget")}
                            />
                            {year.belowAverage > 0 ? (
                                <YearStat
                                    detail={listNames(year.belowNames, t)}
                                    divided
                                    figure={money(year.belowAverage)}
                                    label={t("pro.year.below")}
                                    tone="income"
                                />
                            ) : null}
                            <YearStat
                                divided
                                figure={formatFixed(year.entries, 0, language)}
                                label={t("pro.year.entries")}
                            />
                        </View>
                    </ScrollView>
                    <View
                        className="border-border flex-row items-center justify-between gap-4 border-t px-6 pt-4"
                        style={{ paddingBottom: Math.max(bottom, WIDE_BOTTOM_PAD) }}
                    >
                        <Text className="text-footnote text-muted flex-1">
                            {t("pro.year.renews", {
                                date: formatChargeDate(annual.renewsOn, now, language),
                                price: annual.priceString,
                            })}
                        </Text>
                        <View className="flex-row items-center gap-3">
                            {manageUrl === null ? null : (
                                <Button
                                    className="rounded-full"
                                    onPress={() => openWebLink(manageUrl)}
                                    size="md"
                                    variant="secondary"
                                >
                                    {t("pro.year.manage")}
                                </Button>
                            )}
                            <Button className="rounded-full" onPress={() => router.back()} size="md" variant="primary">
                                {t("pro.year.keep")}
                            </Button>
                        </View>
                    </View>
                </View>
            </>
        );
    }

    return (
        <>
            <CloseToolbar placement="left" />
            <View className="bg-background flex-1">
                <ScrollView
                    contentContainerClassName="px-5 pt-6 pb-6"
                    contentInsetAdjustmentBehavior="automatic"
                    showsVerticalScrollIndicator={false}
                >
                    <KeptBlock
                        amount={year.kept}
                        code={currency}
                        range={range}
                        showCents={showCents}
                        size={NARROW_FIGURE}
                    />

                    {annual.currency === currency ? (
                        <View className="pt-5">
                            <KeptMeter
                                height={6}
                                kept={year.kept}
                                keptLabel={keptLabel}
                                price={annual.price}
                                proLabel={proLabel}
                            />
                        </View>
                    ) : null}

                    <View className="pt-6">
                        <SavingsSection label={t("pro.year.months")} title={t("pro.year.monthByMonth")}>
                            <SavingsRow
                                figure={t("pro.year.outOf", { count: year.monthsUnder, total: YEAR_MONTHS })}
                                label={t("pro.year.underBudget")}
                                tone="foreground"
                            />
                            {year.belowAverage > 0 ? (
                                <SavingsRow
                                    detail={listNames(year.belowNames, t)}
                                    figure={money(year.belowAverage)}
                                    label={t("pro.year.below")}
                                />
                            ) : null}
                            <SavingsRow
                                figure={formatFixed(year.entries, 0, language)}
                                label={t("pro.year.entries")}
                                tone="foreground"
                            />
                        </SavingsSection>
                    </View>

                    <Text className="text-footnote text-muted pt-4">
                        {t("pro.year.renews", {
                            date: formatChargeDate(annual.renewsOn, now, language),
                            price: annual.priceString,
                        })}
                    </Text>
                </ScrollView>
                <View className="gap-2.5 px-5 pt-2" style={{ paddingBottom: Math.max(bottom, 16) }}>
                    <Button
                        className="rounded-full"
                        fullWidth
                        onPress={() => router.back()}
                        size="md"
                        variant="primary"
                    >
                        {t("pro.year.keep")}
                    </Button>
                    {manageUrl === null ? null : (
                        <Button
                            className="rounded-full"
                            fullWidth
                            onPress={() => openWebLink(manageUrl)}
                            size="md"
                            variant="secondary"
                        >
                            {t("pro.year.manage")}
                        </Button>
                    )}
                </View>
            </View>
        </>
    );
}

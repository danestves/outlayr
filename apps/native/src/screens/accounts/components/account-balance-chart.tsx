import type { RateTable } from "@outlayr/money/valuation";
import { LineChart } from "panelui-native/components/line-chart";
import { View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";

import { MonoLabel } from "@/components/mono-label";
import { useSetting } from "@/contexts/display-settings-context";
import { useNow } from "@/data/use-now";
import { accountBalanceSeries } from "@/domain/account-balance-series";
import { formatSignedAmount } from "@/domain/account-display";
import { formatDayMonth } from "@/domain/dates";
import { projectedBalanceSeries } from "@/domain/fixed-yield-projection";
import type { PlottedCell } from "@/domain/goal-balance-series";
import { numberLocale } from "@/domain/money";
import { useLanguage, useTranslation } from "@/i18n/context";
import { CHART_DASH, CHART_DRAW, compactMagnitude, roundAxisDomain } from "@/theme/chart";
import { useColors } from "@/theme/use-colors";

const Y_TICKS = 2;
const PROJECTION_DASH = CHART_DASH.projection.join(",");

interface AccountBalanceChartProps {
    account: {
        currency: string;
        initialBalance: number;
        initialBalanceDate: Date;
    };
    cells: readonly PlottedCell[];
    now?: Date;
    /** Only an asset's fixed yield projects; a debt or a person has none. */
    projection?: { rate: number | null; maturity: Date | null };
    rates: RateTable;
    showCents: boolean;
}

export function AccountBalanceChart({ account, cells, now, projection, rates, showCents }: AccountBalanceChartProps) {
    const clock = useNow();
    const colors = useColors();
    const t = useTranslation();
    const { language } = useLanguage();
    const reduceMotion = useReducedMotion();
    const animated = useSetting("animatedCharts") && !reduceMotion;
    const at = now ?? new Date(clock);
    const history = accountBalanceSeries(account, cells, rates, at).map(({ date, exact, value }) => ({
        date,
        exact: exact ? 1 : 0,
        value,
    }));
    const latest = history.at(-1);
    if (!latest) {
        return null;
    }
    const forecast =
        projection === undefined ? [] : projectedBalanceSeries(latest, projection.rate, projection.maturity, at);
    if (history.length + forecast.length < 2) {
        return null;
    }
    // The seam point carries both keys so the dashed line starts where the solid one ends.
    const data = [
        ...history.map((point) => ({ ...point, projected: point === latest ? point.value : null })),
        ...forecast.map((point) => ({ date: point.date, exact: 1, projected: point.value, value: null })),
    ];
    const domain = roundAxisDomain(
        data.flatMap((point) => [point.value, point.projected]).filter((value): value is number => value !== null),
        Y_TICKS
    );
    const summary = t(latest.exact === 1 ? "accounts.chart.summary" : "accounts.chart.summaryApproximate", {
        amount: formatSignedAmount(latest.value, account.currency, showCents, language),
        date: formatDayMonth(latest.date, language),
    });
    const axisDate = (datum: { date?: string | number | null; exact?: string | number | null }): string => {
        const date = formatDayMonth(String(datum.date ?? ""), language);
        return datum.exact === 0 ? `${date} · ${t("accounts.chart.approximate")}` : date;
    };
    // The axis has no room for the suffix, so only the tooltip says a point is projected.
    const tooltipDate = (datum: {
        date?: string | number | null;
        exact?: string | number | null;
        projected?: string | number | null;
        value?: string | number | null;
    }): string =>
        datum.projected != null && datum.value == null
            ? `${formatDayMonth(String(datum.date ?? ""), language)} · ${t("accounts.chart.projected")}`
            : axisDate(datum);

    return (
        <View className="w-full gap-2 pt-4">
            <View accessibilityLabel={summary} accessibilityRole="image" accessible testID="account-balance-summary">
                <MonoLabel>{t("accounts.chart.heading")}</MonoLabel>
            </View>
            <View
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                testID="account-balance-panel-chart"
            >
                <LineChart
                    animationDuration={animated ? CHART_DRAW.durationMs : 0}
                    aspectRatio={2.2}
                    data={data}
                    domainDuration={animated ? CHART_DRAW.durationMs : 0}
                    xDataKey="date"
                    yDomain={domain}
                >
                    <LineChart.Grid rows={Y_TICKS} />
                    <LineChart.Area color={colors.tint} dataKey="value" opacity={0.12} />
                    <LineChart.Line color={colors.tint} dataKey="value" strokeWidth={2.5} />
                    {forecast.length === 0 ? null : (
                        <LineChart.Line
                            color={colors.tint}
                            dashArray={PROJECTION_DASH}
                            dataKey="projected"
                            strokeWidth={2.5}
                        />
                    )}
                    <LineChart.XAxis format={axisDate} ticks={3} />
                    <LineChart.YAxis
                        format={(value) =>
                            compactMagnitude(value, numberLocale(language).decimal, (domain[1] - domain[0]) / Y_TICKS)
                        }
                        ticks={Y_TICKS}
                    />
                    <LineChart.Tooltip
                        formatValue={(value) => formatSignedAmount(value, account.currency, showCents, language)}
                        formatX={tooltipDate}
                    />
                </LineChart>
            </View>
        </View>
    );
}

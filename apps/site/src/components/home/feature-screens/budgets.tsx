import { useIntlayer } from "react-intlayer";

import type { Burndown } from "@/components/app-ui/budgets-burndown";
import { AppScreen } from "@/components/app-ui/canvas";
import { BurndownChart } from "@/components/app-ui/chart-burndown";
import { GlassCircle, TabBar } from "@/components/app-ui/chrome";
import { CategoryIconTile } from "@/components/app-ui/tile";

import { BUDGET_LEFT_USD, BUDGET_LIMIT_USD } from "./budget-figures";
import { FlEyebrow, FlTitle, ScreenStage, useScreenMoney, useScreenPlay } from "./kit";
import type { ScreenProps } from "./kit";
import { monthName } from "./timing";

const PACE: Burndown = {
    points: [
        4382, 4172, 4076, 3696, 3554, 3286, 3194, 2869, 2781, 2541, 2541, 2131, 1976, 1976, 1686, 1554, 1554, 1268,
    ].map((balance, index) => ({ balance, day: index + 1, spent: BUDGET_LIMIT_USD - balance })),
    projectedBalance: -555,
    runwayDate: null,
    runwayDay: null,
    totalDays: 30,
};

const BIGGEST = { color: "#2D7A3E", icon: "ShoppingCart01", spent: 1165 } as const;

function Plus() {
    return (
        <svg fill="none" height="20" viewBox="0 0 20 20" width="20">
            <path d="M10 3.5v13M3.5 10h13" stroke="var(--glass-ink)" strokeLinecap="round" strokeWidth="2" />
        </svg>
    );
}

export function FeatureBudgetsScreen({ locale, theme }: ScreenProps) {
    const copy = useIntlayer("landing-feature-screens");
    const { format, local, money, signed } = useScreenMoney();
    const { play, ref } = useScreenPlay();
    const month = monthName(8, locale);
    const limit = local(BUDGET_LIMIT_USD);
    const left = local(BUDGET_LEFT_USD);
    const spent = limit - left;

    return (
        <AppScreen fit label={copy.budgets.description.value} locale={locale} theme={theme}>
            <ScreenStage play={play} stageRef={ref}>
                <div style={{ position: "absolute", top: 112, right: 20, left: 20 }}>
                    <div className="ld-fl-seg" style={{ marginTop: 0 }}>
                        <span>{copy.budgets.accounts.value}</span>
                        <span data-on>{copy.budgets.categories.value}</span>
                    </div>
                    <div className="ld-fl-stepper">
                        <span className="ld-fl-stepper-arrow">
                            <svg fill="none" height="16" viewBox="0 0 10 16" width="10">
                                <path
                                    d="M8 1 1.5 8 8 15"
                                    stroke="currentColor"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth="1.8"
                                />
                            </svg>
                        </span>
                        <FlEyebrow style={{ color: "var(--foreground)", fontSize: 11 }}>{month}</FlEyebrow>
                        <span className="ld-fl-stepper-arrow" style={{ opacity: 0.3 }}>
                            <svg fill="none" height="16" viewBox="0 0 10 16" width="10">
                                <path
                                    d="m2 1 6.5 7L2 15"
                                    stroke="currentColor"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth="1.8"
                                />
                            </svg>
                        </span>
                    </div>

                    <div
                        style={{
                            display: "flex",
                            flexDirection: "row",
                            alignItems: "baseline",
                            justifyContent: "space-between",
                            gap: 10,
                            paddingTop: 6,
                        }}
                    >
                        <FlEyebrow>{copy.budgets.budgetMonth.value}</FlEyebrow>
                        <FlEyebrow>{copy.budgets.daysLeft.value}</FlEyebrow>
                    </div>
                    <div className="ld-fl-hero-amount" style={{ marginTop: 6 }}>
                        {format(left)}
                    </div>
                    <span className="ld-fl-hero-sub">{copy.budgets.left.value}</span>

                    <div className="ld-fl-chart ld-fl-a-wipe" style={{ marginTop: 12 }}>
                        <BurndownChart
                            burndown={PACE}
                            height={198}
                            limit={BUDGET_LIMIT_USD}
                            name="feat-budget"
                            width={402}
                        />
                    </div>
                    <div className="ld-fl-proj">
                        <span className="ld-fl-a-fade">{copy.budgets.endOfMonth({ amount: signed(-555) })}</span>
                    </div>

                    <div className="ld-fl-measures" style={{ marginTop: 12 }}>
                        <div className="ld-fl-measure">
                            <FlEyebrow>{copy.budgets.limit.value}</FlEyebrow>
                            <span className="ld-fl-measure-value">{format(limit)}</span>
                        </div>
                        <div className="ld-fl-measure">
                            <FlEyebrow>{copy.budgets.spent.value}</FlEyebrow>
                            <span className="ld-fl-measure-value">{format(spent)}</span>
                        </div>
                        <div className="ld-fl-measure">
                            <FlEyebrow>{copy.budgets.perDay.value}</FlEyebrow>
                            <span className="ld-fl-measure-value">{format(left / 12)}</span>
                        </div>
                    </div>

                    <div className="ld-fl-verdict ld-fl-a-fade" style={{ marginTop: 16 }}>
                        {copy.budgets.verdict({ amount: money(555) })}
                    </div>

                    <div
                        className="ld-fl-card ld-fl-a-rise"
                        style={{
                            marginTop: 18,
                            padding: 14,
                            display: "flex",
                            flexDirection: "row",
                            gap: 12,
                            alignItems: "center",
                        }}
                    >
                        <CategoryIconTile color={BIGGEST.color} icon={BIGGEST.icon} size={34} />
                        <div style={{ display: "flex", flex: 1, flexDirection: "column", gap: 2 }}>
                            <span
                                style={{
                                    color: "var(--foreground)",
                                    fontSize: 13,
                                    fontWeight: 600,
                                    lineHeight: "18px",
                                }}
                            >
                                {copy.budgets.biggest.value}
                            </span>
                            <span style={{ color: "var(--muted)", fontSize: 11, lineHeight: "16px" }}>
                                {copy.budgets.biggestLine.value}
                            </span>
                        </div>
                        <span
                            style={{
                                color: "var(--foreground)",
                                fontSize: 13,
                                fontVariantNumeric: "tabular-nums",
                                fontWeight: 600,
                            }}
                        >
                            {format(local(BIGGEST.spent))}
                        </span>
                    </div>
                </div>

                <FlTitle>{copy.budgets.title.value}</FlTitle>
                <GlassCircle left={342} size={44} top={62}>
                    <Plus />
                </GlassCircle>
                <TabBar selected="balances" />
            </ScreenStage>
        </AppScreen>
    );
}

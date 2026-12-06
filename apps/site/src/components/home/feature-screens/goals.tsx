import { useIntlayer } from "react-intlayer";

import { AppScreen } from "@/components/app-ui/canvas";

import { FlBack, FlCheck, FlGoalRing, FlTitle, ScreenStage, useScreenMoney, useScreenPlay } from "./kit";
import type { ScreenProps } from "./kit";
import { dayMonthYear } from "./timing";

const DUE = new Date(Date.UTC(2027, 2, 12));
const MONTHS_LEFT = 6;

export function GoalsScreen({ locale, theme }: ScreenProps) {
    const copy = useIntlayer("landing-feature-screens");
    const { format, ledger } = useScreenMoney();
    const { play, ref } = useScreenPlay();
    const savings = ledger.accounts.find((account) => account.id === "acc-savings") ?? ledger.accounts[0];
    const saved = savings?.balance ?? 0;
    const target = saved > 0 ? Math.round(saved / 0.62 / 10) * 10 : 0;
    const percent = target > 0 ? Math.round((saved / target) * 100) : 0;
    const monthly = target > saved ? (target - saved) / MONTHS_LEFT : 0;
    const percentText = new Intl.NumberFormat(locale, { style: "percent" }).format(percent / 100);

    return (
        <AppScreen fit label={copy.goals.description.value} locale={locale} theme={theme}>
            <ScreenStage play={play} stageRef={ref}>
                <div style={{ position: "absolute", top: 112, right: 20, left: 20 }}>
                    <div className="ld-fl-ring-wrap ld-fl-a-ring">
                        <FlGoalRing percent={percent} />
                        <div className="ld-fl-ring-center">
                            <span className="ld-fl-ring-percent">{percentText}</span>
                            <span className="ld-fl-ring-sub">
                                {copy.goals.of.value} {format(target)}
                            </span>
                        </div>
                    </div>

                    <div
                        style={{
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            gap: 3,
                            marginTop: 6,
                        }}
                    >
                        <span
                            style={{
                                color: "var(--foreground)",
                                fontSize: 13,
                                fontWeight: 600,
                                letterSpacing: "0.01em",
                                lineHeight: "18px",
                            }}
                        >
                            {copy.goals.saved({ amount: format(saved) })}
                        </span>
                        <span className="ld-fl-pace-pill">
                            <FlCheck size={13} />
                            {copy.goals.pace.value}
                        </span>
                    </div>

                    <div className="ld-fl-goal-rows ld-fl-a-rise" style={{ marginTop: 18 }}>
                        <div className="ld-fl-goal-row">
                            <span className="ld-fl-goal-row-label">{copy.goals.objective.value}</span>
                            <span className="ld-fl-goal-row-value">{format(target)}</span>
                        </div>
                        <div className="ld-fl-goal-row">
                            <span className="ld-fl-goal-row-label">{copy.goals.forWhen.value}</span>
                            <span className="ld-fl-goal-row-value">{dayMonthYear(DUE, locale)}</span>
                        </div>
                        <div className="ld-fl-goal-row">
                            <span className="ld-fl-goal-row-label">{copy.goals.account.value}</span>
                            <span className="ld-fl-goal-row-value">
                                {copy.goals.savings.value}
                                {savings ? ` · ${savings.name}` : ""}
                            </span>
                        </div>
                        <div className="ld-fl-goal-row">
                            <span className="ld-fl-goal-row-label">{copy.goals.perMonth.value}</span>
                            <span className="ld-fl-goal-row-value">{format(monthly)}</span>
                        </div>
                        <div className="ld-fl-goal-row">
                            <span className="ld-fl-goal-row-label">{copy.goals.monthsLeft.value}</span>
                            <span className="ld-fl-goal-row-value">{MONTHS_LEFT}</span>
                        </div>
                    </div>
                </div>

                <FlBack />
                <FlTitle>{copy.goals.title.value}</FlTitle>
            </ScreenStage>
        </AppScreen>
    );
}

import { useIntlayer } from "react-intlayer";

import { BUDGET_LEFT_USD, BUDGET_LIMIT_USD } from "./budget-figures";
import { ScreenStage, useScreenMoney, useScreenPlay, vars } from "./kit";
import type { ScreenProps } from "./kit";
import { dayMonth } from "./timing";

const SEP = new Date(Date.UTC(2026, 8, 1));
const OCT = new Date(Date.UTC(2026, 9, 1));
const OCT_3 = new Date(Date.UTC(2026, 9, 3));

function Lock() {
    return (
        <svg fill="none" height="8" viewBox="0 0 8 9" width="7">
            <rect height="5" rx="1" stroke="currentColor" strokeWidth="1" width="6" x="1" y="3.5" />
            <path d="M2.5 3.5V2.5a1.5 1.5 0 0 1 3 0v1" stroke="currentColor" strokeLinecap="round" strokeWidth="1" />
        </svg>
    );
}

export function WebScreen({ locale, theme }: ScreenProps) {
    const copy = useIntlayer("landing-feature-screens");
    const { cast, format, local, money, signed } = useScreenMoney();
    const { play, ref } = useScreenPlay();
    const { grocery } = cast.merchants;
    const limit = local(BUDGET_LIMIT_USD);
    const spent = limit - local(BUDGET_LEFT_USD);

    const moves = [
        {
            amount: -86.4,
            color: cast.colors[grocery.logo] ?? "#2D7A3E",
            name: grocery.name,
            when: copy.common.now.value,
        },
        { amount: -4.5, color: "#00704A", name: "Starbucks", when: copy.common.today.value },
        { amount: -950, color: "#1567B0", name: copy.common.rent.value, when: dayMonth(SEP, locale) },
        { amount: 2100, color: "#00714A", name: copy.common.salary.value, when: dayMonth(SEP, locale) },
    ];
    const budgets = [
        { color: "#2D7A3E", name: copy.common.groceries.value, pct: 89 },
        { color: "#C2371B", name: copy.common.restaurants.value, pct: 104 },
    ];
    const upcoming = [
        { amount: 950, date: dayMonth(OCT, locale), name: copy.common.rent.value },
        { amount: 11.99, date: dayMonth(OCT_3, locale), name: "Spotify" },
    ];

    return (
        <div className="ld-fs-web" data-theme={theme}>
            <ScreenStage play={play} stageRef={ref}>
                <div className="ld-fl-win">
                    <div className="ld-fl-win-bar">
                        <span className="ld-fl-win-dot" />
                        <span className="ld-fl-win-dot" />
                        <span className="ld-fl-address">
                            <Lock />
                            app.tryoutlayr.com
                        </span>
                        <span className="ld-fl-win-dot" />
                    </div>

                    <div className="ld-fl-win-body">
                        <div className="ld-fl-side">
                            <div className="ld-fl-side-brand">
                                <span className="ld-fl-side-mark">O</span>
                                Outlayr
                            </div>
                            <div className="ld-fl-side-group">
                                <span className="ld-fl-side-label">{copy.web.groups.ledger.value}</span>
                                <span className="ld-fl-side-item" data-on>
                                    {copy.web.items.dashboard.value}
                                </span>
                                <span className="ld-fl-side-item">{copy.web.items.transactions.value}</span>
                                <span className="ld-fl-side-item">{copy.web.items.budgets.value}</span>
                                <span className="ld-fl-side-item">{copy.web.items.upcoming.value}</span>
                            </div>
                            <div className="ld-fl-side-group">
                                <span className="ld-fl-side-label">{copy.web.groups.plan.value}</span>
                                <span className="ld-fl-side-item">{copy.web.items.goals.value}</span>
                            </div>
                            <div className="ld-fl-side-group">
                                <span className="ld-fl-side-label">{copy.web.groups.tools.value}</span>
                                <span className="ld-fl-side-item">{copy.web.items.import.value}</span>
                                <span className="ld-fl-side-item">{copy.web.items.export.value}</span>
                            </div>
                        </div>

                        <div className="ld-fl-win-main">
                            <div>
                                <span className="ld-fl-win-eyebrow">{copy.web.items.dashboard.value}</span>
                                <div style={{ marginTop: 2 }}>
                                    <span className="ld-fl-win-eyebrow">{copy.web.spent.value}</span>
                                </div>
                            </div>
                            <div className="ld-fl-win-hero">
                                <strong>{format(spent)}</strong>
                                <span>{copy.web.thisMonth({ amount: format(limit) })}</span>
                            </div>

                            <div className="ld-fl-win-cols">
                                <div className="ld-fl-win-block">
                                    <div className="ld-fl-win-block-head">
                                        <span className="ld-fl-win-block-title">{copy.web.transactions.value}</span>
                                        <span className="ld-fl-win-row-meta">{copy.budgets.month.value}</span>
                                    </div>
                                    {moves.map((move, index) => (
                                        <div
                                            className="ld-fl-win-row ld-fl-a-fade"
                                            key={`${move.name}-${move.when}`}
                                            style={vars({ "--d": `${0.25 + index * 0.12}s` })}
                                        >
                                            <span className="ld-fl-win-bullet" style={{ background: move.color }} />
                                            <span className="ld-fl-win-row-name">{move.name}</span>
                                            <span className="ld-fl-win-row-meta">{move.when}</span>
                                            <span className="ld-fl-win-row-amount">{signed(move.amount)}</span>
                                        </div>
                                    ))}
                                    <span className="ld-fl-win-row-meta">{copy.web.seeAll.value}</span>
                                </div>

                                <div className="ld-fl-win-block">
                                    <div className="ld-fl-win-block-head">
                                        <span className="ld-fl-win-block-title">{copy.web.budgets.value}</span>
                                        <span className="ld-fl-win-row-meta">2</span>
                                    </div>
                                    {budgets.map((budget, index) => (
                                        <div
                                            key={budget.name}
                                            style={{ display: "flex", flexDirection: "column", gap: 3 }}
                                        >
                                            <span className="ld-fl-win-row-name">{budget.name}</span>
                                            <div className="ld-fl-win-meter">
                                                <span
                                                    className="ld-fl-a-grow"
                                                    data-over={budget.pct > 100 ? "" : undefined}
                                                    style={vars({
                                                        "--d": `${0.4 + index * 0.14}s`,
                                                        width: `${budget.pct}%`,
                                                    })}
                                                />
                                            </div>
                                        </div>
                                    ))}
                                    <div className="ld-fl-win-block-head" style={{ marginTop: 6 }}>
                                        <span className="ld-fl-win-block-title">{copy.web.upcoming.value}</span>
                                        <span className="ld-fl-win-row-meta">{copy.web.sevenDays.value}</span>
                                    </div>
                                    {upcoming.map((item) => (
                                        <div className="ld-fl-win-row" key={item.name}>
                                            <span className="ld-fl-win-row-name">{item.name}</span>
                                            <span className="ld-fl-win-row-meta">{item.date}</span>
                                            <span className="ld-fl-win-row-amount">{money(item.amount)}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </ScreenStage>
        </div>
    );
}

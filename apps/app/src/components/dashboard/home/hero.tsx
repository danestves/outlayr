import Analytics01Icon from "@hugeicons/core-free-icons/Analytics01Icon";
import { Frame } from "panelui-web/frame";
import { useMemo } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { kpis } from "@/lib/dashboard-series";
import { NEUTRAL_COLOR } from "@/lib/dashboard-series-ledger";
import type { LedgerCategory } from "@/lib/dashboard-series-ledger";
import { rangeKindOf } from "@/lib/dashboard-series-period";
import { useDisplayFormat } from "@/lib/ledger-settings";

import { Empty } from "./empty";
import { EveryDayPanel } from "./every-day";
import { percentChange, useCategoryName, usePeriodHeading } from "./format";
import { categorySpend, everyDay, spendSplit } from "./model";
import type { SetupState, SpendSlice } from "./model";

const TREND = "dash-figure text-app-caption flex h-auto rounded-full border-0 px-2 py-0.5 font-medium";
const TREND_FLAT = `${TREND} bg-app-fill text-muted-foreground`;
const TREND_POOR = `${TREND} text-app-spend bg-[color-mix(in_oklab,var(--color-app-spend)_16%,transparent)]!`;
const TREND_GOOD = `${TREND} text-app-income bg-[color-mix(in_oklab,var(--color-app-income)_14%,transparent)]!`;
const SEGMENT = "block min-w-0 rounded-full";

function useHeroTitle() {
    const { filters, ledger } = useDashboard();
    const copy = useIntlayer("dashboard-home").hero;
    const period = usePeriodHeading();
    const kind = rangeKindOf(filters.range.key);
    const current = filters.range.from <= ledger.today && ledger.today <= filters.range.to;
    if (current && kind === "quarter") {
        return copy.thisQuarter.value;
    }
    if (current && kind === "year") {
        return copy.thisYear.value;
    }
    return copy.spentIn({ period }).value;
}

/** The period's spending, narrowed to the picked categories when there are any. */
export function useSpentFigures() {
    const { filters, ledger } = useDashboard();
    const scope = useMemo(() => ({ accounts: filters.accounts }), [filters.accounts]);
    const figures = useMemo(() => kpis(ledger, filters.range, scope), [filters.range, ledger, scope]);
    const picked = useMemo(
        () => (filters.categories.length > 0 ? categorySpend(ledger, filters.range, scope, filters.categories) : null),
        [filters.categories, filters.range, ledger, scope]
    );
    return { figures, picked, scope, spent: picked ?? figures.spent };
}

const catColor = (category: LedgerCategory | undefined) => (category ? category.color : undefined);

function Segment({ index, ink, slice }: { index: number; ink: boolean; slice: SpendSlice }) {
    const { ledger } = useDashboard();
    const rest = slice.id === "rest";
    const category = rest ? undefined : ledger.categories.get(slice.id);
    let tone = "";
    if (ink) {
        tone = "bg-app-ink";
    } else if (rest) {
        tone = "bg-app-strong";
    }
    const style: CSSProperties & { "--i": number } = {
        backgroundColor: ink || rest ? undefined : (catColor(category) ?? NEUTRAL_COLOR),
        "--i": index,
        flex: slice.amount,
    };
    return <span className={`${SEGMENT} app-segment-in ${tone}`} style={style} />;
}

export function SpentHero({ quiet, setup }: { quiet: boolean; setup: SetupState | null }) {
    const { filters, ledger } = useDashboard();
    const copy = useIntlayer("dashboard-home").hero;
    const { money } = useDisplayFormat();
    const categoryName = useCategoryName();
    const title = useHeroTitle();
    const { scope, spent: figure } = useSpentFigures();
    const split = useMemo(
        () => spendSplit(ledger, filters.range, scope, filters.categories),
        [filters.categories, filters.range, ledger, scope]
    );
    const days = useMemo(
        () => everyDay(ledger, filters.range, scope, filters.categories),
        [filters.categories, filters.range, ledger, scope]
    );
    const empty = quiet || figure.value <= 0;
    const slices = [...split.slices, ...(split.rest ? [split.rest] : [])];
    const nameOf = (slice: SpendSlice) => {
        if (slice.id === "rest") {
            return copy.rest.value;
        }
        const category = ledger.categories.get(slice.id);
        return category ? categoryName(category) : "";
    };
    const aDay =
        days.entries === 1
            ? copy.aDayOne({ amount: money(days.average, ledger.currency) }).value
            : copy.aDayMany({ amount: money(days.average, ledger.currency), count: String(days.entries) }).value;
    const { delta } = figure;
    let tone = TREND_FLAT;
    if (delta !== null && delta > 0) {
        tone = TREND_POOR;
    } else if (delta !== null && delta < 0) {
        tone = TREND_GOOD;
    }
    const firstEntry = setup !== null && setup.spent === 0 && !setup.done.entry;
    let body: ReactNode;
    if (empty) {
        body = firstEntry ? (
            <Empty icon={Analytics01Icon} line={copy.emptyLine} title={copy.emptyTitle} />
        ) : (
            <Empty icon={Analytics01Icon} line={copy.quietLine} title={copy.quietTitle} />
        );
    } else {
        body = (
            <>
                <div className="mt-2 flex flex-wrap items-baseline gap-x-3">
                    <span className="text-[40px] leading-none font-semibold tracking-tight wrap-anywhere tabular-nums @min-[28rem]:text-[56px]">
                        {money(figure.value, ledger.currency)}
                    </span>
                    {delta === null ? null : <span className={tone}>{percentChange(delta)}</span>}
                </div>
                <p className="text-muted-foreground text-app-label mt-2">{aDay}</p>
                <div className="mt-4 flex h-2.5 gap-0.5 overflow-hidden">
                    {slices.map((slice, index) => (
                        <Segment index={index} ink={index === 0} key={slice.id} slice={slice} />
                    ))}
                </div>
                <div className="mt-3 grid grid-cols-2 gap-y-3 @min-[28rem]:grid-cols-4">
                    {slices.map((slice, index) => {
                        const category = ledger.categories.get(slice.id);
                        const ink = index === 0;
                        let color: string | undefined = NEUTRAL_COLOR;
                        if (ink) {
                            color = undefined;
                        } else if (slice.id !== "rest") {
                            color = catColor(category) ?? NEUTRAL_COLOR;
                        }
                        return (
                            <div
                                className="border-app-rule min-w-0 even:border-s even:ps-3 @min-[28rem]:not-first:border-s @min-[28rem]:not-first:ps-3"
                                key={slice.id}
                            >
                                <div className="text-muted-foreground text-app-caption flex items-center gap-1.5">
                                    <span
                                        aria-hidden
                                        className={`size-1.5 shrink-0 rounded-full ${ink ? "bg-app-ink" : ""}`}
                                        style={ink ? undefined : { backgroundColor: color }}
                                    />
                                    <span className="dash-figure">{slice.percent}%</span>
                                </div>
                                <div className="text-app-label mt-1 truncate font-medium">{nameOf(slice)}</div>
                                <div className="dash-figure text-app-label mt-0.5 whitespace-nowrap">
                                    {money(slice.amount, ledger.currency)}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </>
        );
    }
    return (
        <Frame className="rounded-app-xl mt-4 min-w-0" variant="band">
            <Frame.Panel className="grid min-w-0 grid-cols-1 overflow-visible @4xl:grid-cols-2">
                <div className="@container flex min-w-0 flex-col p-4 @4xl:px-5 @4xl:pb-5">
                    <h2 className="text-app-title font-semibold">{title}</h2>
                    {body}
                </div>
                <div className="border-app-rule min-w-0 border-t @4xl:border-s @4xl:border-t-0">
                    <EveryDayPanel quiet={quiet} setup={setup} />
                </div>
            </Frame.Panel>
        </Frame>
    );
}

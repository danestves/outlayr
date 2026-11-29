import { Link } from "@tanstack/react-router";
import { Button } from "panelui-web/button";
import { useIntlayer, useLocale } from "react-intlayer";

import { useCategoryName } from "@/components/dashboard/home/format";
import { usePlan } from "@/components/dashboard/settings/plan";
import { viewTransition } from "@/lib/motion";
import { cn } from "@/lib/utils";

import type { useInsightsFormat } from "../format";
import { Card, Pill } from "../parts";
import type { Kept, YearChange } from "./model";

const LINE = "border-border flex h-11 items-center gap-2 border-t px-5 text-app-label font-medium first:border-t-0";
const GOOD = "text-app-income";
const POOR = "text-app-spend";
const PERCENT = 100;

type Fmt = ReturnType<typeof useInsightsFormat>;

interface KeptProps {
    choiceLabel: string | null;
    fmt: Fmt;
    here: Kept | null;
    /** A year of Pro in the ledger currency, with how many of them the kept money pays for. */
    pro: { cost: number; times: number } | null;
    recent: Kept | null;
}

function Bar({
    color,
    label,
    muted,
    value,
    width,
}: {
    color: string;
    label: string;
    muted?: boolean;
    value: string;
    width: number;
}) {
    return (
        <>
            <div className="text-muted-foreground text-app-label flex justify-between leading-5">
                <span>{label}</span>
                <span className="dash-figure">{value}</span>
            </div>
            <div className="bg-muted mt-1.5 mb-3 flex h-2 overflow-hidden rounded-full" aria-hidden>
                <span
                    className={cn("block h-full rounded-full", muted && "opacity-45")}
                    style={{ background: color, width: `${Math.min(Math.max(width, 0), 1) * PERCENT}%` }}
                />
            </div>
        </>
    );
}

function KeptBars({ choiceLabel, fmt, here, pro, recent }: KeptProps & { here: Kept }) {
    const copy = useIntlayer("dashboard-insights-year");
    const green = "var(--color-app-income)";
    const widest = Math.max(here.kept, recent?.kept ?? 0);
    if (choiceLabel === null) {
        return (
            <>
                <Bar
                    color={green}
                    label={copy.card.kept.value}
                    value={fmt.whole(here.kept)}
                    width={pro ? 1 : here.kept / Math.max(here.budgeted, 1)}
                />
                {pro ? (
                    <Bar
                        color="var(--color-app-tint)"
                        label={copy.card.pro.value}
                        value={fmt.amount(pro.cost)}
                        width={pro.cost / here.kept}
                    />
                ) : (
                    <Bar
                        color="var(--color-app-strong)"
                        label={copy.budgeted.value}
                        value={fmt.whole(here.budgeted)}
                        width={1}
                    />
                )}
            </>
        );
    }
    return (
        <>
            <Bar
                color={green}
                label={choiceLabel}
                value={fmt.whole(here.kept)}
                width={widest > 0 ? here.kept / widest : 0}
            />
            {recent === null ? null : (
                <Bar
                    color={green}
                    label={copy.seg.recent.value}
                    muted
                    value={fmt.whole(recent.kept)}
                    width={widest > 0 ? recent.kept / widest : 0}
                />
            )}
        </>
    );
}

/** The renewal line, only once the plan query has answered; lifetime and no plan have nothing to renew. */
function PlanFooter() {
    const copy = useIntlayer("dashboard-insights-year");
    const plan = useIntlayer("plan");
    const { locale } = useLocale();
    const { data } = usePlan();
    if (!data || data.expiresAtMs === null) {
        return null;
    }
    const date = new Date(data.expiresAtMs).toLocaleDateString(locale, { day: "numeric", month: "short" });
    const price = data.price
        ? new Intl.NumberFormat(locale, { currency: data.price.currency, style: "currency" }).format(data.price.amount)
        : null;
    const line = (() => {
        if (data.state === "trial") {
            return plan.trialFooter.value;
        }
        if (data.state === "ends") {
            return copy.card.proEnds({ date }).value;
        }
        return data.state === "renews" && price ? plan.renewsFooter({ date, price }).value : null;
    })();
    if (line === null) {
        return null;
    }
    return (
        <div className="mt-auto flex items-center gap-2 px-4 pt-3 pb-3.5">
            <span className="text-muted-foreground text-app-label leading-4.25">{line}</span>
            <Button
                className="ml-auto h-7.5 px-2.5"
                render={<Link viewTransition={viewTransition("push-left")} to="/settings/plan" />}
                size="sm"
                variant="outline"
            >
                {copy.card.manage}
            </Button>
        </div>
    );
}

export function KeptCard({ choiceLabel, fmt, here, pro, recent }: KeptProps) {
    const copy = useIntlayer("dashboard-insights-year");
    return (
        <Card panelClassName="p-0" title={copy.card.kept}>
            <div className="dash-figure text-app-figure flex items-baseline gap-2 px-5 pb-3.5 font-semibold">
                {here === null ? (
                    <span className="text-muted-foreground text-app-body">{copy.noBudgets}</span>
                ) : (
                    fmt.whole(here.kept)
                )}
                {pro && choiceLabel === null ? <Pill tone="good">{`${pro.times}x`}</Pill> : null}
            </div>
            {here === null ? null : (
                <div className="px-4 pt-4">
                    <KeptBars
                        choiceLabel={choiceLabel}
                        fmt={fmt}
                        here={here}
                        pro={choiceLabel === null ? pro : null}
                        recent={recent}
                    />
                </div>
            )}
            {choiceLabel === null ? <PlanFooter /> : null}
        </Card>
    );
}

export function BelowAverage({
    below,
    fmt,
    latest,
}: {
    below: readonly YearChange[];
    fmt: Fmt;
    latest: string | null;
}) {
    const copy = useIntlayer("dashboard-insights-year");
    const categoryName = useCategoryName();
    const saved = below.reduce((sum, each) => sum + Math.max(-each.delta, 0), 0);
    return (
        <Card
            action={
                <span className="dash-figure text-app-label flex items-baseline gap-2 font-medium">
                    {latest === null ? null : (
                        <span className="text-muted-foreground text-app-caption font-normal">{fmt.month(latest)}</span>
                    )}
                    {saved > 0 ? <span className={GOOD}>{fmt.whole(saved)}</span> : null}
                </span>
            }
            panelClassName="p-0"
            title={copy.card.below}
        >
            {below.map((each) => {
                const tone = (() => {
                    if (each.delta < 0) {
                        return GOOD;
                    }
                    return each.delta > 0 ? POOR : "";
                })();
                return (
                    <div className={cn(LINE, each.delta >= 0 && "text-muted-foreground font-normal")} key={each.id}>
                        <span className="min-w-0 truncate">{categoryName({ id: each.id, name: each.label })}</span>
                        <span className={cn("dash-figure ml-auto font-normal", tone)}>
                            {each.delta === 0 ? "0" : fmt.signedWhole(each.delta)}
                        </span>
                    </div>
                );
            })}
        </Card>
    );
}

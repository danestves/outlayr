import Calendar03Icon from "@hugeicons/core-free-icons/Calendar03Icon";
import Cancel01Icon from "@hugeicons/core-free-icons/Cancel01Icon";
import { monthlyRecapOfferMonth, recapOfferMark, recapOfferWorthShowing } from "@outlayr/money/monthly-recap-offer";
import { useWhen } from "@outlayr/shared/lifecycle";
import { Link, useLoaderData } from "@tanstack/react-router";
import { Button } from "panelui-web/button";
import { useState, useSyncExternalStore } from "react";
import { useIntlayer } from "react-intlayer";

import { Glyph } from "@/components/dashboard/accounts/glyph";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { useProLocked } from "@/lib/account-state";
import type { Scope } from "@/lib/dashboard-series-ledger";
import { lastClosedPeriodKey, periodOf } from "@/lib/dashboard-series-period";
import { track } from "@/lib/launch-analytics";
import { useDisplayFormat } from "@/lib/ledger-settings";
import { recapOfferFigures, readRecapOfferMark, subscribeRecapOfferMark, writeRecapOfferMark } from "@/lib/recap-offer";

import { useDateFormat } from "./format";

const EVERY_ACCOUNT: Scope = { accounts: [] };

export function RecapOfferRow() {
    const { ledger } = useDashboard();
    const copy = useIntlayer("dashboard-recap-offer").row;
    const { userId } = useLoaderData({ from: "/_account/_app" });
    const locked = useProLocked();
    const stored = useSyncExternalStore(
        subscribeRecapOfferMark,
        () => readRecapOfferMark(userId),
        () => undefined
    );
    const date = useDateFormat();
    const { money } = useDisplayFormat();
    const [now] = useState(Date.now);
    const month =
        stored === undefined || locked !== true
            ? null
            : monthlyRecapOfferMonth({ blocked: false, locked: true, now: new Date(now), seen: stored ?? 0 });
    // The offer opens on the calendar month, but the figures come from the last period that closed.
    const period =
        month === null
            ? null
            : periodOf(lastClosedPeriodKey(ledger.today, ledger.firstDayOfMonth), ledger.firstDayOfMonth);
    const monthKey = period?.key ?? null;
    const figures = period === null ? null : recapOfferFigures(ledger, EVERY_ACCOUNT, period);
    const visible =
        month !== null &&
        monthKey !== null &&
        figures !== null &&
        recapOfferWorthShowing({ daysLogged: figures.days, entries: figures.entries });

    useWhen(visible, () => {
        if (monthKey !== null) {
            track({ event: "monthly_recap_viewed", properties: { month: monthKey } });
        }
    });

    if (!visible || month === null || monthKey === null || figures === null) {
        return null;
    }
    const mark = recapOfferMark(month);
    const used = () => writeRecapOfferMark(userId, mark);
    const dismiss = () => {
        used();
        track({ event: "monthly_recap_dismissed", properties: { month: monthKey, via: "close" } });
    };

    return (
        <div className="border-app-rule flex flex-wrap items-center gap-x-2 gap-y-1 border-b py-2">
            <Glyph className="text-muted-foreground shrink-0" icon={Calendar03Icon} size={15} />
            <span className="text-app-label font-semibold whitespace-nowrap">
                {copy.title({ month: date.month(monthKey) })}
            </span>
            <span className="text-muted-foreground text-app-label min-w-0">
                {copy.summary({
                    days: <span className="dash-figure text-foreground tabular-nums">{figures.days}</span>,
                    entries: <span className="dash-figure text-foreground tabular-nums">{figures.entries}</span>,
                    spent: (
                        <span className="dash-figure text-foreground tabular-nums">
                            {money(figures.spent, ledger.currency)}
                        </span>
                    ),
                })}
            </span>
            <span className="ms-auto flex items-center gap-1">
                <Link
                    className="text-app-label font-medium whitespace-nowrap hover:underline"
                    onClick={used}
                    search={{ offer: "1", period: monthKey }}
                    to="/insights/recap"
                >
                    {copy.see} ›
                </Link>
                <Button aria-label={copy.dismiss.value} onClick={dismiss} size="icon-sm" variant="ghost">
                    <Glyph icon={Cancel01Icon} size={16} />
                </Button>
            </span>
        </div>
    );
}

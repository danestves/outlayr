import { useContext } from "react";
import { useIntlayer } from "react-intlayer";

import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { HomeActions } from "@/components/dashboard/shell/top-bar";
import { LedgerSettingsContext, useDisplayFormat } from "@/lib/ledger-settings";

import { AccountMenu, CategoryMenu } from "./filter-bar";
import { usePeriodHeading } from "./format";
import { useSpentFigures } from "./hero";
import type { SetupState } from "./model";

const PERCENT = 100;

export function HomeHeader({ quiet, setup }: { quiet: boolean; setup: SetupState | null }) {
    const { ledger } = useDashboard();
    const { incomeTracking } = useContext(LedgerSettingsContext);
    const copy = useIntlayer("dashboard-home").home;
    const { money } = useDisplayFormat();
    const title = usePeriodHeading();
    const { figures, picked, spent } = useSpentFigures();
    // Kept compares all spending with income, so it means nothing once categories narrow the spending.
    const kept = picked ? null : figures.kept.share;
    const parts = [
        { amount: money(spent.value, ledger.currency), label: copy.spent.value },
        ...(incomeTracking ? [{ amount: money(figures.income.value, ledger.currency), label: copy.income.value }] : []),
        ...(incomeTracking && kept !== null
            ? [{ amount: `${Math.round(kept * PERCENT)}%`, label: copy.kept.value }]
            : []),
    ];
    return (
        <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 py-3">
            <div className="min-w-0 flex-1">
                <h1 className="truncate text-[32px] leading-tight font-semibold tracking-tight @max-2xl:text-[26px]">
                    {title}
                </h1>
                <p className="text-muted-foreground text-app-label mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                    {parts.map((part) => (
                        <span className="flex items-baseline gap-x-1.5 whitespace-nowrap" key={part.label}>
                            <span className="dash-figure text-app-ink">{part.amount}</span>
                            <span>{part.label}</span>
                        </span>
                    ))}
                </p>
                {setup ? null : (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                        <AccountMenu compact quiet={quiet} />
                        <CategoryMenu compact />
                    </div>
                )}
            </div>
            <HomeActions />
        </header>
    );
}

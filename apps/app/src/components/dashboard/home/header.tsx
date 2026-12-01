import { useContext } from "react";
import { useIntlayer } from "react-intlayer";

import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { PageBar } from "@/components/dashboard/shell/page-bar";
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
        <PageBar
            below={
                setup ? undefined : (
                    <div className="flex flex-wrap items-center gap-2">
                        <AccountMenu compact quiet={quiet} />
                        <CategoryMenu compact />
                    </div>
                )
            }
            subline={
                <span className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                    {parts.map((part) => (
                        <span className="flex items-baseline gap-x-1.5 whitespace-nowrap" key={part.label}>
                            <span className="dash-figure text-app-ink">{part.amount}</span>
                            <span>{part.label}</span>
                        </span>
                    ))}
                </span>
            }
            title={title}
        >
            <HomeActions />
        </PageBar>
    );
}

import { useMemo } from "react";
import { useIntlayer } from "react-intlayer";

import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { LookTile, MerchantTile } from "@/components/ledger/tiles";
import { addDays } from "@/lib/ledger";
import { useDisplayFormat } from "@/lib/ledger-settings";
import { photoSrc } from "@/lib/photo-src";

import { CardFrame } from "./card-frame";
import { useDateFormat } from "./format";

const UPCOMING_ROWS = 5;
const UPCOMING_DAYS = 30;

export function Upcoming() {
    const { filters, ledger, overview } = useDashboard();
    const { panel: copy } = useIntlayer("dashboard-home");
    const date = useDateFormat();
    const { money } = useDisplayFormat();
    const charges = useMemo(() => {
        const horizon = addDays(ledger.today, UPCOMING_DAYS);
        return overview.upcoming.charges
            .filter(
                (charge) =>
                    charge.nextCharge <= horizon &&
                    (filters.accounts.length === 0 || filters.accounts.includes(charge.accountId ?? ""))
            )
            .slice(0, UPCOMING_ROWS);
    }, [filters.accounts, ledger.today, overview.upcoming.charges]);
    if (charges.length === 0) {
        return null;
    }
    return (
        <CardFrame title={copy.upcoming}>
            <div className="px-4 pt-0.5 pb-2">
                {charges.map((charge) => {
                    const value =
                        charge.valued === null
                            ? { amount: charge.amount, currency: charge.currency }
                            : { amount: charge.valued, currency: overview.upcoming.currency };
                    return (
                        <div className="flex h-10 items-center gap-2.5 font-medium" key={charge.id}>
                            {charge.look.icon || charge.look.emoji ? (
                                <LookTile look={charge.look} plain size="lg" />
                            ) : (
                                <MerchantTile imageUrl={photoSrc(charge.look.imageKey)} name={charge.note} size="lg" />
                            )}
                            <span className="min-w-0 truncate">{charge.note}</span>
                            <span className="dash-figure text-muted-foreground text-app-label font-normal whitespace-nowrap">
                                {date.day(charge.nextCharge)}
                            </span>
                            <span
                                className={`dash-figure ml-auto whitespace-nowrap ${charge.kind === "income" ? "text-app-income" : ""}`}
                            >
                                {money(value.amount, value.currency)}
                            </span>
                        </div>
                    );
                })}
            </div>
        </CardFrame>
    );
}

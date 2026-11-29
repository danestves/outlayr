import { Link } from "@tanstack/react-router";
import { useNavRail } from "panelui-web/nav-rail";
import { useContext, useMemo } from "react";
import { useIntlayer } from "react-intlayer";

import { catalogOf } from "@/components/dashboard/home/catalog";
import { accountBalances } from "@/components/dashboard/home/model";
import { AccountTile } from "@/components/ledger/tiles";
import { periodOf } from "@/lib/dashboard-series-period";
import { useDisplayFormat } from "@/lib/ledger-settings";
import { viewTransition } from "@/lib/motion";

import { DashboardContext } from "./dashboard";

const ROWS = 6;
const ROW = "hover:bg-app-hover rounded-app-sm flex h-8 items-center gap-2 px-1.5";

export function SidebarAccounts() {
    const dashboard = useContext(DashboardContext);
    const copy = useIntlayer("dashboard-shell").sidebarAccounts;
    const { money } = useDisplayFormat();
    const { setMobileOpen } = useNavRail();
    // Plain links skip NavRail.Item, which is what closes the mobile drawer on navigation.
    const close = () => setMobileOpen(false);
    const ledger = dashboard?.ledger;
    const balances = useMemo(() => {
        if (!ledger) {
            return null;
        }
        // Quiet reads the balance now, so the sidebar never follows the period the page shows.
        const now = periodOf(ledger.today.slice(0, 7), ledger.firstDayOfMonth);
        return accountBalances(ledger, now, true, []);
    }, [ledger]);
    const catalog = useMemo(() => (ledger ? catalogOf(ledger) : null), [ledger]);
    if (!dashboard || !ledger || !balances || !catalog) {
        return null;
    }
    const rows = balances.accounts.flatMap(({ balance, id }) => {
        const look = catalog.account(id);
        const name = ledger.accounts.get(id)?.name;
        return look && name !== undefined ? [{ balance, id, look, name }] : [];
    });
    const shown = rows.slice(0, ROWS);
    return (
        // A short rail keeps the nav whole, since a scrolling nav hides Rules.
        // Each height fits the nav plus three accounts; the drawer has no user row.
        <div className="border-app-rule mx-1.5 mb-1 border-t pt-2 group-data-[collapsed]/nav-rail:hidden group-data-[mobile]/nav-rail:[@container(max-height:50.125rem)]:hidden group-not-data-[mobile]/nav-rail:[@container(max-height:53.625rem)]:hidden">
            <div className="text-muted-foreground text-app-caption px-1.5 pb-1 font-medium">{copy.label}</div>
            {shown.length === 0 ? (
                <p className="text-muted-foreground text-app-caption px-1.5 pt-1 pb-1.5">{copy.empty}</p>
            ) : (
                <ul className="flex flex-col">
                    {shown.map((account) => (
                        <li key={account.id}>
                            <Link
                                className={ROW}
                                onClick={close}
                                params={{ accountId: account.id }}
                                to="/accounts/$accountId"
                                viewTransition={viewTransition("push-left")}
                            >
                                <AccountTile account={account.look} size="lg" />
                                <span className="text-app-label min-w-0 flex-1 truncate font-medium">
                                    {account.name}
                                </span>
                                <span className="dash-figure text-app-label whitespace-nowrap">
                                    {money(account.balance, ledger.currency)}
                                </span>
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
            {rows.length > ROWS ? (
                <Link
                    className="text-muted-foreground hover:text-foreground text-app-caption block px-1.5 pt-1"
                    onClick={close}
                    to="/accounts"
                    viewTransition={viewTransition("push-left")}
                >
                    {copy.more({ count: String(rows.length - ROWS) })}
                </Link>
            ) : null}
            <div className="border-app-rule mt-1.5 border-t pt-1.5">
                <div className="text-app-label flex items-center px-1.5">
                    <span className="text-muted-foreground">{copy.netWorth}</span>
                    <span className="dash-figure ml-auto font-medium whitespace-nowrap">
                        {money(balances.net, ledger.currency)}
                    </span>
                </div>
            </div>
        </div>
    );
}

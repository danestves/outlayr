import PlusSignIcon from "@hugeicons/core-free-icons/PlusSignIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import { Link } from "@tanstack/react-router";
import { useContext, useMemo } from "react";
import { useIntlayer } from "react-intlayer";

import { useOpenFlow } from "@/components/dashboard/accounts/flows";
import { catalogOf } from "@/components/dashboard/home/catalog";
import { accountBalances } from "@/components/dashboard/home/model";
import { AccountTile } from "@/components/ledger/tiles";
import { useSidebar } from "@/components/ui/sidebar";
import { periodOf } from "@/lib/dashboard-series-period";
import { useDisplayFormat } from "@/lib/ledger-settings";
import { viewTransition } from "@/lib/motion";

import { DashboardContext } from "./dashboard";

const ROWS = 3;
const ROW =
    "hover:bg-foreground/[0.05] rounded-app-sm flex h-8 items-center gap-2.5 px-1.5 transition-colors duration-150";

export function SidebarAccounts() {
    const dashboard = useContext(DashboardContext);
    const copy = useIntlayer("dashboard-shell").sidebarAccounts;
    const add = useIntlayer("dashboard-accounts").actions.addAccount;
    const openFlow = useOpenFlow();
    const { money } = useDisplayFormat();
    const { setMobileOpen } = useSidebar();
    // Plain links skip Sidebar.Item, which is what closes the mobile drawer on navigation.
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
    const shown = balances.accounts
        .flatMap(({ balance, id }) => {
            const look = catalog.account(id);
            const name = ledger.accounts.get(id)?.name;
            return look && name !== undefined ? [{ balance, id, look, name }] : [];
        })
        .slice(0, ROWS);
    return (
        // A short rail keeps the nav whole, since a scrolling nav hides Rules.
        // Each height fits the nav plus three accounts; the drawer has no user row.
        <div className="mx-1.5 mb-1 pt-2 group-data-[collapsed]/sidebar:hidden group-data-[mobile]/sidebar:[@container(max-height:47.9375rem)]:hidden group-not-data-[mobile]/sidebar:[@container(max-height:51.625rem)]:hidden">
            <div className="flex h-7 items-center ps-1.5 pe-0.5">
                <Link
                    activeOptions={{ exact: true }}
                    className="text-muted-foreground hover:text-foreground text-app-label transition-colors duration-150"
                    onClick={close}
                    to="/accounts"
                    viewTransition={viewTransition("push-left")}
                >
                    {copy.label}
                </Link>
                <button
                    aria-label={add.value}
                    className="app-add text-muted-foreground hover:text-foreground hover:bg-foreground/[0.06] focus-visible:ring-ring ms-auto inline-flex size-6 items-center justify-center rounded-md outline-none focus-visible:ring-2"
                    onClick={() => {
                        close();
                        openFlow({ kind: "create", type: "bank" });
                    }}
                    type="button"
                >
                    <HugeiconsIcon icon={PlusSignIcon} size={15} strokeWidth={1.75} />
                </button>
            </div>
            {shown.length === 0 ? (
                <p className="text-muted-foreground text-app-caption px-1.5 pt-1 pb-1.5">{copy.empty}</p>
            ) : (
                <ul className="app-accounts-in flex flex-col">
                    {shown.map((account) => (
                        <li key={account.id}>
                            <Link
                                className={ROW}
                                onClick={close}
                                params={{ accountId: account.id }}
                                to="/accounts/$accountId"
                                viewTransition={viewTransition("push-left")}
                            >
                                <AccountTile account={account.look} size="sm" />
                                <span className="min-w-0 flex-1 truncate">{account.name}</span>
                                <span className="dash-figure whitespace-nowrap">
                                    {money(account.balance, ledger.currency)}
                                </span>
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
            <div className="border-app-rule mt-1.5 flex h-10 items-center border-t px-1.5">
                <span className="text-muted-foreground">{copy.netWorth}</span>
                <span className="dash-figure text-app-title ms-auto font-medium whitespace-nowrap">
                    {money(balances.net, ledger.currency)}
                </span>
            </div>
        </div>
    );
}

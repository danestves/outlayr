import Analytics01Icon from "@hugeicons/core-free-icons/Analytics01Icon";
import BankIcon from "@hugeicons/core-free-icons/BankIcon";
import CalendarCheckIn01Icon from "@hugeicons/core-free-icons/CalendarCheckIn01Icon";
import Cancel01Icon from "@hugeicons/core-free-icons/Cancel01Icon";
import DashboardSquare01Icon from "@hugeicons/core-free-icons/DashboardSquare01Icon";
import Flag02Icon from "@hugeicons/core-free-icons/Flag02Icon";
import HandCoinsIcon from "@hugeicons/core-free-icons/HandCoinsIcon";
import MagicWand01Icon from "@hugeicons/core-free-icons/MagicWand01Icon";
import PieChartIcon from "@hugeicons/core-free-icons/PieChartIcon";
import RepeatIcon from "@hugeicons/core-free-icons/RepeatIcon";
import Search01Icon from "@hugeicons/core-free-icons/Search01Icon";
import TransactionHistoryIcon from "@hugeicons/core-free-icons/TransactionHistoryIcon";
import Upload04Icon from "@hugeicons/core-free-icons/Upload04Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import type { IconSvgElement } from "@hugeicons/react";
import { Link, useLocation } from "@tanstack/react-router";
import { NavRail, useNavRail } from "panelui-web/nav-rail";
import { useIntlayer } from "react-intlayer";

import { ProfileSwitcher } from "@/components/dashboard/profile/switcher";

import { UserMenu } from "./account-menu";
import { useNotices } from "./notifications";
import { setPaletteOpen } from "./palette-open";
import { useReviewCount } from "./review-count";
import { SidebarAccounts } from "./sidebar-accounts";

type Path =
    | "/"
    | "/accounts"
    | "/budgets"
    | "/debts"
    | "/goals"
    | "/import"
    | "/installments"
    | "/insights"
    | "/recurring"
    | "/rules"
    | "/transactions";

// Below this rail height the nav no longer fits at full row height, desktop user row included.
const ROW = "h-8.5 [@container(max-height:40.1875rem)]:h-8";

const ITEM = `${ROW} font-normal text-foreground/80 hover:text-foreground data-active:text-foreground`;

const BADGE =
    "app-badge h-5 min-w-5 rounded-app-xs! bg-foreground/[0.07] font-app-mono text-[11px] text-foreground/75 group-data-[active]/item:bg-foreground/[0.09] group-data-[active]/item:text-foreground";

function Destination({
    badge = null,
    icon,
    label,
    to,
}: {
    badge?: string | null;
    icon: IconSvgElement;
    label: string;
    to: Path;
}) {
    const active = useLocation({
        select: ({ pathname }) => (to === "/" ? pathname === "/" : pathname === to || pathname.startsWith(`${to}/`)),
    });
    return (
        <NavRail.Item
            active={active}
            className={ITEM}
            href={to}
            icon={<HugeiconsIcon icon={icon} size={18} strokeWidth={1.5} />}
            render={<Link to={to} />}
        >
            {label}
            {/* Keyed by its text so a new count replays the tick. */}
            {badge ? (
                <NavRail.Badge className={BADGE} key={badge}>
                    {badge}
                </NavRail.Badge>
            ) : null}
        </NavRail.Item>
    );
}

function Search({ onOpen }: { onOpen: () => void }) {
    const { nav } = useIntlayer("dashboard");
    return (
        <NavRail.Item
            className={`${ITEM} app-search not-data-[icons-only]:border-app-rule not-data-[icons-only]:hover:border-foreground/20 mb-1.5 not-data-[icons-only]:border [&_[data-slot=nav-rail-label]]:flex [&_[data-slot=nav-rail-label]]:items-center`}
            icon={<HugeiconsIcon icon={Search01Icon} size={18} strokeWidth={1.5} />}
            label={nav.search.value}
            onClick={() => {
                onOpen();
                setPaletteOpen(true);
            }}
        >
            {nav.search}
            <kbd className="text-muted-foreground font-app-mono ml-auto text-[11px] pointer-coarse:hidden">⌘K</kbd>
        </NavRail.Item>
    );
}

function Fold() {
    const { nav } = useIntlayer("dashboard");
    const { mobile } = useNavRail();
    return (
        <NavRail.Trigger collapseLabel={mobile ? nav.close.value : nav.collapse.value} expandLabel={nav.collapse.value}>
            {mobile ? <HugeiconsIcon icon={Cancel01Icon} size={18} strokeWidth={1.5} /> : undefined}
        </NavRail.Trigger>
    );
}

export function Sidebar() {
    const { nav } = useIntlayer("dashboard");
    const { collapsed, mobile, setMobileOpen } = useNavRail();
    const toReview = useReviewCount();
    const { feed } = useNotices();
    const due = feed ? feed.notices.filter((notice) => notice.kind === "recurring").length : 0;
    const close = () => setMobileOpen(false);
    return (
        // Only the expanded rail is a size container: collapsed, its tooltips are position fixed,
        // and containment would trap them.
        <NavRail
            aria-label={nav.label.value}
            className="app-shell app-nav ph-no-capture lg:border-app-rule not-data-collapsed:[container-type:size] max-lg:not-data-mobile:hidden lg:rounded-none lg:border-e lg:ring-0"
            expandedWidth="15.5rem"
        >
            <NavRail.Header className="pt-1 pb-2">
                <ProfileSwitcher />
                <Fold />
            </NavRail.Header>
            <NavRail.Content className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                <Search onOpen={close} />
                <NavRail.Group label={nav.label.value}>
                    <Destination icon={DashboardSquare01Icon} label={nav.dashboard.value} to="/" />
                    <Destination
                        badge={toReview ? String(toReview) : null}
                        icon={TransactionHistoryIcon}
                        label={nav.transactions.value}
                        to="/transactions"
                    />
                    <Destination icon={BankIcon} label={nav.accounts.value} to="/accounts" />
                    <Destination icon={Analytics01Icon} label={nav.insights.value} to="/insights" />
                </NavRail.Group>
                <NavRail.Group label={nav.plan.value}>
                    <Destination icon={PieChartIcon} label={nav.budgets.value} to="/budgets" />
                    <Destination icon={Flag02Icon} label={nav.goals.value} to="/goals" />
                    <Destination
                        badge={due > 0 ? nav.due({ count: String(due) }).value : null}
                        icon={RepeatIcon}
                        label={nav.recurring.value}
                        to="/recurring"
                    />
                    <Destination icon={HandCoinsIcon} label={nav.debts.value} to="/debts" />
                    <Destination icon={CalendarCheckIn01Icon} label={nav.installments.value} to="/installments" />
                </NavRail.Group>
                <NavRail.Group label={nav.tools.value}>
                    <Destination icon={Upload04Icon} label={nav.import.value} to="/import" />
                    <Destination icon={MagicWand01Icon} label={nav.rules.value} to="/rules" />
                </NavRail.Group>
            </NavRail.Content>
            <NavRail.Footer>
                <SidebarAccounts />
                {mobile ? null : (
                    <>
                        <div className="border-app-rule mx-1.5 border-t group-data-[collapsed]/nav-rail:hidden" />
                        <UserMenu collapsed={collapsed} />
                    </>
                )}
            </NavRail.Footer>
            <NavRail.Rail label={nav.collapse.value} />
        </NavRail>
    );
}

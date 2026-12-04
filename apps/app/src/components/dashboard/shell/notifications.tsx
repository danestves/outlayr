import Settings02Icon from "@hugeicons/core-free-icons/Settings02Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import { Link } from "@tanstack/react-router";
import { Button } from "panelui-web/button";
import { useToast } from "panelui-web/toast";
import { createContext, useCallback, useContext, useMemo } from "react";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { useLedgerDb } from "@/components/dashboard/accounts/flows";
import { OrderTile } from "@/components/dashboard/installments/parts";
import { useSeedName } from "@/components/dashboard/recurring/data";
import { ScheduleTile, useAccountName, useChargeMoney, useDay } from "@/components/dashboard/recurring/parts";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { useDisplayFormat, useMeta, writeSettings } from "@/lib/ledger-settings";
import { RECURRING_KEY, recurringBookOf, recurringModel } from "@/lib/recurring";

import { SEEN_KEY, feedOf, isUnread, noticesOf } from "./notices";
import type { Feed, Notice } from "./notices";

interface Notices {
    /** Null until the full ledger lands: a light one cannot see charges missed further back. */
    feed: Feed | null;
    markSeen: () => void;
}

const NoticesContext = createContext<Notices>({ feed: null, markSeen: () => undefined });

export const useNotices = () => useContext(NoticesContext);

export function NoticesProvider({ children }: { children: ReactNode }) {
    const { ledger } = useDashboard();
    const meta = useMeta();
    const nameOf = useSeedName();
    const db = useLedgerDb();
    const toast = useToast();
    const failed = useIntlayer("dashboard-shell").notifications.seenFailed.value;
    const rawBook = meta.get(RECURRING_KEY);
    const rawSeen = meta.get(SEEN_KEY);
    const book = useMemo(() => recurringBookOf(rawBook), [rawBook]);
    const feed = useMemo((): Feed | null => {
        if (ledger.opening !== null) {
            return null;
        }
        return feedOf(noticesOf(ledger, recurringModel(ledger, book, nameOf)), rawSeen);
    }, [book, ledger, nameOf, rawSeen]);
    const unread = feed?.unread ?? 0;
    const markSeen = useCallback(() => {
        if (unread === 0) {
            return;
        }
        writeSettings(db, { [SEEN_KEY]: String(Date.now()) }).catch(() =>
            toast.add({ title: failed, type: "destructive" })
        );
    }, [db, failed, toast, unread]);
    const value = useMemo(() => ({ feed, markSeen }), [feed, markSeen]);
    return <NoticesContext value={value}>{children}</NoticesContext>;
}

export function UnreadChip({ count }: { count: number }) {
    if (count === 0) {
        return null;
    }
    return (
        <span className="bg-app-count text-app-on-count text-app-caption rounded-app-xs px-1.5 font-mono leading-5 font-medium">
            {count}
        </span>
    );
}

export function UnreadDot() {
    return <span className="bg-app-tint ring-app-bg absolute top-0 right-0 size-2 rounded-full ring-2" aria-hidden />;
}

function NoticeRow({ notice, onNavigate, unread }: { notice: Notice; onNavigate: () => void; unread: boolean }) {
    const { ledger } = useDashboard();
    const { notifications } = useIntlayer("dashboard-shell");
    const charge = useChargeMoney();
    const accountName = useAccountName();
    const { money } = useDisplayFormat();
    const { day } = useDay();
    const today = notice.day === ledger.today;
    const when = today ? null : day(notice.day, ledger.today);
    const amount =
        notice.kind === "recurring" ? charge.plain(notice.schedule.worth) : money(notice.amount, notice.plan.currency);
    const detail =
        notice.kind === "recurring"
            ? accountName(notice.schedule.seed.accountId)
            : notifications.progress({ count: notice.plan.count, paid: notice.plan.paidCount });
    const account = notice.kind === "installment" ? notice.plan.account.name : "";
    const body = (
        <>
            {unread ? <span className="bg-app-tint absolute top-5 left-1.5 size-1.5 rounded-full" /> : null}
            <span className="flex shrink-0 [&>img]:size-7 [&>img]:rounded-full [&>img]:ring-1 [&>img]:ring-(--color-app-rule) [&>img]:ring-inset [&>span]:size-7 [&>span]:rounded-full [&>span]:ring-1 [&>span]:ring-(--color-app-rule) [&>span]:ring-inset">
                {notice.kind === "recurring" ? (
                    <ScheduleTile name={notice.schedule.name} seed={notice.schedule.seed} />
                ) : (
                    <OrderTile look={notice.plan.look} />
                )}
            </span>
            <span className="min-w-0 flex-1">
                <span className={`text-app-body block truncate ${unread ? "font-medium" : "font-normal"}`}>
                    {notice.kind === "recurring"
                        ? (today ? notifications.dueToday : notifications.overdue)({ name: notice.schedule.name })
                        : (today ? notifications.installmentDueToday : notifications.installmentOverdue)({
                              name: notice.plan.name,
                          })}
                </span>
                <span className="text-app-label text-muted-foreground block truncate font-mono">
                    <span className="text-foreground">{amount}</span>
                    {detail === "" ? null : ` · ${detail}`}
                    {account === "" ? null : ` · ${account}`}
                </span>
            </span>
            {when === null ? null : (
                <span className="text-app-caption text-muted-foreground shrink-0 self-start pt-2 font-mono">
                    {when}
                </span>
            )}
        </>
    );
    const row =
        "app-row-in app-notice-row hover:bg-app-highlight relative flex min-h-13 items-center gap-2.5 pr-2 pl-4.5";
    return notice.kind === "recurring" ? (
        <Link className={row} onClick={onNavigate} to="/recurring">
            {body}
        </Link>
    ) : (
        <Link className={row} onClick={onNavigate} params={{ planId: notice.plan.id }} to="/installments/$planId">
            {body}
        </Link>
    );
}

function Loading() {
    const { notifications } = useIntlayer("dashboard-shell");
    return (
        <output aria-label={notifications.loading.value} className="flex flex-col py-2">
            {[0, 1, 2].map((bone) => (
                <span className="flex min-h-13 items-center gap-2.5 pr-2 pl-4.5" key={bone}>
                    <span className="bg-app-group size-7 shrink-0 rounded-full" />
                    <span className="flex flex-1 flex-col gap-1.5">
                        <span className="bg-app-group rounded-app-xs h-3.5 w-3/5" />
                        <span className="bg-app-group rounded-app-xs h-3 w-1/4" />
                    </span>
                </span>
            ))}
        </output>
    );
}

function Empty({ onNavigate }: { onNavigate: () => void }) {
    const { notifications } = useIntlayer("dashboard-shell");
    return (
        <div className="flex flex-col items-start gap-1 px-4 py-6">
            <b className="text-app-body font-medium">{notifications.emptyTitle}</b>
            <p className="text-app-label text-muted-foreground">{notifications.emptyBody}</p>
            <Button
                className="mt-3"
                onClick={onNavigate}
                render={<Link search={{ tab: "upcoming" }} to="/recurring" />}
                size="sm"
                variant="outline"
            >
                {notifications.seeComing}
            </Button>
        </div>
    );
}

/** `seenAt` is the read mark as it stood when the panel opened, so rows keep their dots while it stays open. */
export function NoticeList({ onNavigate, seenAt }: { onNavigate: () => void; seenAt: number | null }) {
    const { ledger } = useDashboard();
    const { feed } = useNotices();
    const { notifications } = useIntlayer("dashboard-shell");
    if (feed === null) {
        return <Loading />;
    }
    if (feed.notices.length === 0) {
        return <Empty onNavigate={onNavigate} />;
    }
    const sections = [
        { label: notifications.today, notices: feed.notices.filter((notice) => notice.day === ledger.today) },
        { label: notifications.earlier, notices: feed.notices.filter((notice) => notice.day !== ledger.today) },
    ].filter((section) => section.notices.length > 0);
    return (
        <div className="flex flex-col pb-2">
            {sections.map((section) => (
                <section className="flex flex-col" key={section.label.value}>
                    <h3 className="text-app-caption text-muted-foreground px-4 pt-2 pb-1 font-semibold">
                        {section.label}
                    </h3>
                    {section.notices.map((notice) => (
                        <NoticeRow
                            key={notice.id}
                            notice={notice}
                            onNavigate={onNavigate}
                            unread={isUnread(notice, seenAt)}
                        />
                    ))}
                </section>
            ))}
        </div>
    );
}

export function NoticesSettingsLink({ onNavigate }: { onNavigate: () => void }) {
    const { notifications } = useIntlayer("dashboard-shell");
    return (
        <Link
            aria-label={notifications.settings.value}
            className="text-muted-foreground hover:bg-app-highlight focus-visible:ring-ring rounded-app-sm ml-auto flex size-8 shrink-0 items-center justify-center focus-visible:ring-2 focus-visible:outline-none"
            onClick={onNavigate}
            to="/settings/notifications"
        >
            <HugeiconsIcon icon={Settings02Icon} size={16} strokeWidth={2} />
        </Link>
    );
}

import { Badge } from "panelui-web/badge";
import { Frame } from "panelui-web/frame";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { useDisplayFormat } from "@/lib/ledger-settings";
import { lastPriceChange, monthEvents, upcomingBuckets, upcomingOf } from "@/lib/recurring";
import type { RecurringModel, UpcomingBucket, UpcomingRow } from "@/lib/recurring";

import { DetectedStrip } from "./detected";
import type { ScheduleActions } from "./menu";
import { ScheduleMenu } from "./menu";
import { ScheduleTile, useAccountName, useChargeMoney, useDay, useRepeatText } from "./parts";
import type { RecurringSearch, SetRecurringSearch } from "./search";
import { tabOf } from "./search";

const DAY_MS = 86_400_000;
const PRICE_CENT = 0.005;

const nextMonthOf = (today: string) =>
    new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 1)).toISOString().slice(0, 7);

/** A tray with its count beside the title and a quiet figure, the action or both at the end. */
export function SideCard({
    action,
    aside,
    children,
    count,
    foot,
    title,
}: {
    action?: ReactNode;
    aside?: ReactNode;
    children: ReactNode;
    count?: number;
    foot?: ReactNode;
    title: ReactNode;
}) {
    return (
        <Frame className="min-w-0">
            <Frame.Header className="flex flex-row items-center gap-2">
                <Frame.Title as="h2" className="flex items-center gap-2.5 whitespace-nowrap">
                    {title}
                    {count === undefined ? null : (
                        <span className="dash-figure text-app-tint bg-app-tint/12 text-app-caption rounded-md px-1.5 leading-5 font-medium">
                            {count}
                        </span>
                    )}
                </Frame.Title>
                <span className="ml-auto flex items-center">
                    {aside ? <span className="dash-figure text-muted-foreground text-app-label">{aside}</span> : null}
                    {action}
                </span>
            </Frame.Header>
            <Frame.Panel className="px-5 py-2">{children}</Frame.Panel>
            {foot ? <Frame.Footer className="text-muted-foreground text-app-label!">{foot}</Frame.Footer> : null}
        </Frame>
    );
}

export function Foot({ children }: { children: ReactNode }) {
    return (
        <div className="text-muted-foreground text-app-label mt-auto flex flex-wrap items-center gap-2 py-3.5 ps-4 pe-6">
            {children}
        </div>
    );
}

/** A table's group row, kept for All. */
export function GroupRow({ children, span }: { children: ReactNode; span: number }) {
    return (
        <tr className="bg-background/30">
            <td className="text-muted-foreground text-app-caption! h-8 px-4 font-medium first:ps-4" colSpan={span}>
                {children}
            </td>
        </tr>
    );
}

export function SectionHeader({
    count,
    income,
    spend,
    title,
    tone = "text-muted-foreground",
}: {
    count: number;
    income?: number;
    spend?: number;
    title: ReactNode;
    tone?: string;
}) {
    const cash = useChargeMoney();
    return (
        <div className="bg-background/30 flex h-8 items-center gap-2 border-b px-4">
            <span className={`text-app-caption font-medium ${tone}`}>{title}</span>
            <span className="dash-figure text-muted-foreground text-app-caption">{count}</span>
            <span className="ms-auto flex items-center gap-3">
                {income !== undefined && income > 0 ? (
                    <span className="dash-figure text-app-income text-app-caption">{cash.signed(income, true)}</span>
                ) : null}
                {spend !== undefined && spend > 0 ? (
                    <span className="dash-figure text-app-caption">{cash.signed(spend, false)}</span>
                ) : null}
            </span>
        </div>
    );
}

function totalsOf(rows: readonly UpcomingRow[]) {
    let income = 0;
    let spend = 0;
    for (const row of rows) {
        if (row.schedule.seed.income) {
            income += row.schedule.worth;
        } else {
            spend += row.schedule.worth;
        }
    }
    return { income, spend };
}

function BucketTitle({ bucket }: { bucket: UpcomingBucket }) {
    const copy = useIntlayer("dashboard-recurring");
    const days = useDay();
    const { ledger } = useDashboard();
    const month = bucket.month ?? "";
    if (bucket.kind === "overdue") {
        return copy.timeline.overdue;
    }
    if (bucket.kind === "today") {
        return copy.groups.today;
    }
    if (bucket.kind === "week") {
        return copy.timeline.thisWeek;
    }
    if (bucket.kind === "rest") {
        return copy.timeline.laterIn({ month: days.month(month) });
    }
    if (bucket.kind === "month") {
        return month.slice(0, 4) === ledger.today.slice(0, 4) ? days.month(month) : days.monthYear(month);
    }
    return copy.groups.later;
}

function BucketHeader({ bucket }: { bucket: UpcomingBucket }) {
    const { income, spend } = totalsOf(bucket.rows);
    let tone = "text-muted-foreground";
    if (bucket.kind === "overdue") {
        tone = "text-destructive";
    } else if (bucket.kind === "today") {
        tone = "text-app-warn";
    }
    return (
        <SectionHeader
            count={bucket.rows.length}
            income={income}
            spend={spend}
            title={<BucketTitle bucket={bucket} />}
            tone={tone}
        />
    );
}

function PriceChip({ change }: { change: NonNullable<ReturnType<typeof lastPriceChange>> }) {
    const { money } = useDisplayFormat();
    return (
        <span
            className={`text-app-caption rounded-md px-2 py-0.5 font-medium ${change.change > 0 ? "bg-destructive/12 text-destructive" : "bg-app-income/12 text-app-income"}`}
        >
            {money(change.change, change.currency, "always")}
        </span>
    );
}

function TimelineRow({
    actions,
    change,
    first,
    row,
    selected,
}: {
    actions: ScheduleActions;
    change: ReturnType<typeof lastPriceChange>;
    first: boolean;
    row: UpcomingRow;
    selected: boolean;
}) {
    const copy = useIntlayer("dashboard-recurring");
    const { ledger } = useDashboard();
    const days = useDay();
    const repeat = useRepeatText();
    const accountName = useAccountName();
    const cash = useChargeMoney();
    const { charge, schedule } = row;
    const { income } = schedule.seed;
    const { day } = charge;
    const late = Math.round((Date.parse(ledger.today) - Date.parse(day)) / DAY_MS);
    const subline = [repeat.short(schedule.chain.type, schedule.chain.every), accountName(schedule.seed.accountId)]
        .filter(Boolean)
        .join(" · ");
    return (
        <div
            aria-current={selected ? "true" : undefined}
            className={`app-rise-in group relative border-b last:border-0 ${income && !selected ? "bg-app-income/6" : ""} ${selected ? "bg-muted/50 shadow-[inset_3px_0_0_var(--color-app-tint)]" : "hover:bg-muted/30"}`}
        >
            <button
                className="focus-visible:ring-ring flex min-h-11 w-full cursor-pointer items-center gap-3 px-4 py-0.5 pe-12 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset"
                data-recurring-opener={`${schedule.id}:${day}`}
                onClick={() => actions.open(schedule, `${schedule.id}:${day}`)}
                type="button"
            >
                <div className={`w-20 shrink-0 flex-col ${first ? "hidden md:flex" : "hidden md:invisible md:flex"}`}>
                    <span className="dash-figure text-app-label leading-4">{days.day(day, ledger.today)}</span>
                    <span className="text-muted-foreground text-app-caption leading-4">{days.weekdayShort(day)}</span>
                </div>
                <ScheduleTile name={schedule.name} seed={schedule.seed} />
                <div className="flex min-w-0 flex-1 flex-col">
                    <span className="text-app-body truncate font-medium">{schedule.name}</span>
                    <span className="text-muted-foreground text-app-label truncate">
                        <span className="md:hidden">{days.day(day, ledger.today)} · </span>
                        {subline}
                    </span>
                </div>
                <div className="ms-auto flex shrink-0 items-center gap-2">
                    {late > 0 ? (
                        <Badge
                            className="text-app-caption! bg-destructive/12 text-destructive h-6 rounded-md px-2 font-medium"
                            variant="secondary"
                        >
                            {copy.timeline.daysLate({ count: late })}
                        </Badge>
                    ) : null}
                    {day === ledger.today ? (
                        <Badge
                            className="text-app-caption! bg-app-warn/14 text-app-warn h-6 rounded-md px-2 font-medium"
                            variant="secondary"
                        >
                            {copy.badge.today}
                        </Badge>
                    ) : null}
                    {change && Math.abs(change.change) > PRICE_CENT ? <PriceChip change={change} /> : null}
                    <span
                        className={`dash-figure text-app-body w-24 text-right font-medium whitespace-nowrap ${income ? "text-app-income" : ""}`}
                    >
                        {cash.signed(schedule.worth, income)}
                    </span>
                </div>
            </button>
            <div className="absolute end-2 top-1/2 flex -translate-y-1/2 items-center opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100">
                <ScheduleMenu actions={actions} dueCharge={row.due ? charge : undefined} schedule={schedule} />
            </div>
        </div>
    );
}

function TimelineFooter({ model, rows }: { model: RecurringModel; rows: readonly UpcomingRow[] }) {
    const copy = useIntlayer("dashboard-recurring");
    const { ledger } = useDashboard();
    const days = useDay();
    const cash = useChargeMoney();
    const later = rows.filter((row) => row.group === "later");
    const shown = rows.filter((row) => row.group !== "later");
    const last = (shown.at(-1) ?? rows.at(-1))?.charge.day;
    if (last === undefined) {
        return null;
    }
    const nextMonth = nextMonthOf(ledger.today);
    const events = monthEvents(model, ledger, nextMonth);
    const spend = events.filter((event) => !event.schedule.seed.income).reduce((sum, event) => sum + event.worth, 0);
    const income = events.filter((event) => event.schedule.seed.income).reduce((sum, event) => sum + event.worth, 0);
    return (
        <div className="text-muted-foreground text-app-label flex flex-wrap items-center gap-x-4 gap-y-1 border-t px-4 py-3">
            <span>
                {later.length > 0
                    ? copy.timeline.throughMore({ count: String(later.length), date: days.day(last, ledger.today) })
                    : copy.timeline.through({ date: days.day(last, ledger.today) })}
            </span>
            <span className="ms-auto flex flex-wrap items-center gap-x-4 gap-y-1">
                {spend > 0 ? (
                    <span>
                        {copy.timeline.monthSpend({
                            amount: cash.plain(spend),
                            month: days.month(nextMonth),
                        })}
                    </span>
                ) : null}
                {income > 0 ? <span>{copy.timeline.monthIncome({ amount: cash.plain(income) })}</span> : null}
            </span>
        </div>
    );
}

export function UpcomingTimeline({
    actions,
    model,
    onConfirmAll,
    onOpenCandidate,
    search,
    setSearch,
}: {
    actions: ScheduleActions;
    model: RecurringModel;
    onConfirmAll: () => void;
    onOpenCandidate: (key: string) => void;
    search: RecurringSearch;
    setSearch: SetRecurringSearch;
}) {
    const copy = useIntlayer("dashboard-recurring");
    const { ledger } = useDashboard();
    const tab = tabOf(search);
    const rows = upcomingOf(model, ledger);
    const buckets = upcomingBuckets(rows, ledger.today, ledger.firstWeekday);
    return (
        <div className="flex min-w-0 flex-col" data-recurring-list tabIndex={-1}>
            <DetectedStrip
                actions={actions}
                candidates={model.candidates}
                expanded={tab === "detected"}
                onCollapse={() => setSearch({ tab: null })}
                onConfirmAll={onConfirmAll}
                onExpand={() => setSearch({ tab: "detected" })}
                onSelect={onOpenCandidate}
                selected={search.item ?? null}
            />
            {rows.length === 0 ? (
                <p className="text-muted-foreground text-app-label px-4 py-12 text-center">
                    {copy.timeline.nothingScheduled}
                </p>
            ) : (
                <>
                    {buckets.map((bucket) => (
                        <section key={`${bucket.kind}:${bucket.month ?? ""}`}>
                            <BucketHeader bucket={bucket} />
                            {bucket.rows.map((row, index) => (
                                <TimelineRow
                                    actions={actions}
                                    change={lastPriceChange(model.history.get(row.schedule.id) ?? [])}
                                    first={bucket.rows[index - 1]?.charge.day !== row.charge.day}
                                    key={`${row.schedule.id}:${row.charge.day}`}
                                    row={row}
                                    selected={search.item === row.schedule.id}
                                />
                            ))}
                        </section>
                    ))}
                    <TimelineFooter model={model} rows={rows} />
                </>
            )}
        </div>
    );
}

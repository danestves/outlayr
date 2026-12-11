import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
import Calendar03Icon from "@hugeicons/core-free-icons/Calendar03Icon";
import Download01Icon from "@hugeicons/core-free-icons/Download01Icon";
import ListViewIcon from "@hugeicons/core-free-icons/ListViewIcon";
import Upload04Icon from "@hugeicons/core-free-icons/Upload04Icon";
import { decimalsFor } from "@outlayr/money/currency";
import { useLatest } from "@outlayr/shared/lifecycle";
import { useNavigate } from "@tanstack/react-router";
import { Badge } from "panelui-web/badge";
import { Button } from "panelui-web/button";
import { Frame } from "panelui-web/frame";
import { Kpi } from "panelui-web/kpi";
import { Tabs } from "panelui-web/tabs";
import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer, useLocale } from "react-intlayer";

import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { PageBar } from "@/components/dashboard/shell/page-bar";
import { useDisplayFormat } from "@/lib/ledger-settings";
import { carriedId, monthEvents } from "@/lib/recurring";
import type { Candidate, Charge, RecurringModel, Schedule } from "@/lib/recurring";
import {
    confirmedCandidate,
    createdSchedule,
    deletedSchedule,
    dismissedCandidate,
    editedSchedule,
    loggedAgain,
    loggedCharge,
    pausedSchedule,
    restartedSchedule,
    resumedSchedule,
    skippedDue,
    stoppedSchedule,
} from "@/lib/recurring-writes";
import type { ScheduleDraft } from "@/lib/recurring-writes";

import { Glyph } from "../accounts/glyph";
import { Trend } from "../accounts/parts";
import { Empty } from "../home/empty";
import { useDocked } from "../insights/use-wide";
import { csvOf } from "../transactions/model";
import { useHandler } from "../transactions/use-handler";
import { AllTable, allSchedules, nextDayOf } from "./all";
import { CalendarGrid, CalendarSide } from "./calendar";
import { useRecurringData, useRecurringWrites } from "./data";
import type { RecurringData, RecurringWrites } from "./data";
import { CandidatePanel } from "./detected";
import { ConfirmDialog, DeleteDialog, LogDialog, PauseDialog } from "./dialogs";
import { SchedulePanel } from "./drawer";
import type { ScheduleActions } from "./menu";
import { useCategoryLook, useDay, useRepeatText } from "./parts";
import { PausedBoard, pausedOrder } from "./paused";
import { ScheduleForm } from "./schedule-form";
import { NEW_SCHEDULE, RECURRING_TABS, dayOf, monthOf, sortOf, tabOf } from "./search";
import type { RecurringSearch, RecurringTab, SetRecurringSearch } from "./search";
import { UpcomingTimeline, upcomingView } from "./upcoming";

type Dialogs =
    | { candidate: Candidate; kind: "confirm" }
    | { charge: Charge; kind: "log"; schedule: Schedule }
    | { kind: "pause"; schedule: Schedule }
    | { kind: "remove"; schedule: Schedule };

const now = () => Date.now();

const MIN_CHANGE = 0.05;

// The band answers to the column, since the dock narrows it without the window changing.
const KPI_BAND =
    "rounded-app-3xl @max-[44rem]:grid @max-[44rem]:grid-cols-2 @max-[44rem]:gap-y-5 @max-[44rem]:divide-x-0 @max-[44rem]:*:odd:border-e @max-[44rem]:*:odd:ps-0 @max-[44rem]:*:odd:pe-3 @max-[44rem]:*:even:ps-3 @max-[44rem]:*:even:pe-0 @min-[44rem]:grid @min-[44rem]:auto-cols-fr @min-[44rem]:grid-flow-col @min-[44rem]:divide-x-0 @min-[44rem]:*:not-first:border-s @min-[44rem]:*:not-first:border-border @min-[44rem]:*:not-first:ps-4!";

function download(name: string, body: string) {
    const url = URL.createObjectURL(new Blob([body], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    URL.revokeObjectURL(url);
}

function Figure({
    children,
    label,
    muted,
    sub,
}: {
    children: ReactNode;
    label: ReactNode;
    muted: boolean;
    sub?: ReactNode;
}) {
    return (
        <Kpi className="min-w-0 gap-0">
            <Kpi.Header>
                <Kpi.Title>{label}</Kpi.Title>
            </Kpi.Header>
            <Kpi.Value
                className={`dash-figure text-app-figure @max-sm:text-app-title @min-[44rem]:@max-[56rem]:text-app-heading mt-1 font-semibold whitespace-nowrap ${muted ? "text-muted-foreground" : ""}`}
            >
                {children}
            </Kpi.Value>
            <div className="text-muted-foreground text-app-caption mt-2 flex h-5 min-w-0 items-center gap-2">
                <span className="block min-w-0 truncate">{sub}</span>
            </div>
        </Kpi>
    );
}

const DUE_BADGE = "text-app-caption! h-6 rounded-md px-2 font-medium tracking-normal";

function Kpis({ data, tab }: { data: RecurringData; tab: RecurringTab }) {
    const copy = useIntlayer("dashboard-recurring");
    const { ledger } = useDashboard();
    const { money } = useDisplayFormat();
    const days = useDay();
    const { kpis } = data;
    const cash = (amount: number) => money(amount, ledger.currency);
    const muted = data.model.schedules.length === 0 && data.model.candidates.length === 0;
    const second = (
        <Figure
            label={days.month(ledger.today.slice(0, 7))}
            muted={muted}
            sub={kpis.monthCount === 1 ? copy.chargesOne : copy.charges({ count: String(kpis.monthCount) })}
        >
            {cash(kpis.month)}
        </Figure>
    );
    const dueBadges = (
        <>
            {kpis.missed > 0 ? (
                <Badge className={DUE_BADGE} variant="destructive">
                    {copy.kpi.missed({ count: String(kpis.missed) })}
                </Badge>
            ) : null}
            {kpis.today > 0 ? (
                <Badge className={`bg-app-warn/14 text-app-warn ${DUE_BADGE}`} variant="secondary">
                    {copy.kpi.today({ count: String(kpis.today) })}
                </Badge>
            ) : null}
        </>
    );
    const third =
        tab === "paused" ? (
            <Figure label={copy.kpi.pausedSaves} muted={muted} sub={copy.kpi.aMonth}>
                {cash(kpis.pausedSaves)}
            </Figure>
        ) : (
            <Figure label={copy.kpi.dueNow} muted={muted} sub={kpis.due > 0 ? dueBadges : copy.kpi.nothingDue}>
                {cash(kpis.due)}
            </Figure>
        );
    return (
        <Kpi.Group className={KPI_BAND} surface>
            <Figure
                label={copy.kpi.perMonth}
                muted={muted}
                sub={
                    <>
                        {kpis.change === null || Math.abs(kpis.change) < MIN_CHANGE ? null : (
                            <Trend goodWhenUp={false} value={kpis.change}>
                                {`${kpis.change > 0 ? "+" : "-"}${Math.abs(kpis.change).toFixed(1)}%`}
                            </Trend>
                        )}
                        {copy.kpi.ofIncome({ share: String(kpis.ofIncome ?? 0) })}
                    </>
                }
            >
                {cash(kpis.perMonth)}
            </Figure>
            {second}
            {third}
            <Figure
                label={copy.tabs.detected}
                muted={muted}
                sub={
                    kpis.detectedCount > 0
                        ? copy.kpi.aboutMonth({ amount: cash(kpis.detected) })
                        : copy.kpi.nothingToConfirm
                }
            >
                {String(kpis.detectedCount)}
            </Figure>
        </Kpi.Group>
    );
}

function Count({ pill, value }: { pill: boolean; value: number }) {
    if (pill) {
        return <Tabs.Badge className="dash-figure">{value}</Tabs.Badge>;
    }
    return <span className="dash-figure text-muted-foreground text-app-caption">{value}</span>;
}

function NothingYet({ onAdd }: { onAdd: () => void }) {
    const copy = useIntlayer("dashboard-recurring");
    const navigate = useNavigate();
    return (
        <Empty
            action={
                <>
                    <Button onClick={onAdd}>
                        <Glyph icon={Add01Icon} size={16} />
                        {copy.add}
                    </Button>
                    <Button onClick={() => navigate({ to: "/settings/data" })} variant="outline">
                        <Glyph icon={Upload04Icon} size={16} />
                        {copy.empty.import}
                    </Button>
                </>
            }
            body={copy.empty.line}
            columns={[
                { bar: "w-40", lead: true },
                { bar: "w-24" },
                { bar: "w-20" },
                { bar: "w-20" },
                { bar: "w-16" },
                { align: "end", bar: "w-20" },
                { align: "end", bar: "w-20" },
                { bar: "w-6" },
            ]}
            head={[
                copy.columns.name,
                copy.columns.category,
                copy.columns.account,
                copy.columns.repeats,
                copy.columns.nextDate,
                copy.columns.amount,
                copy.columns.perMonth,
                "",
            ]}
            kind="list"
            title={copy.empty.title}
        />
    );
}

const unique = (schedules: readonly Schedule[]) => [...new Map(schedules.map((each) => [each.id, each])).values()];

interface StepQuery {
    ledger: ReturnType<typeof useDashboard>["ledger"];
    locale: string;
    model: RecurringModel;
    month: string;
    search: RecurringSearch;
    tab: RecurringTab;
}

const orderMemo = new WeakMap<RecurringModel, Map<string, readonly Schedule[]>>();

/** The order the open panel steps through, kept per model so an open panel's step handler survives other params. */
function stepOrder({ ledger, locale, model, month, search, tab }: StepQuery): readonly Schedule[] {
    if (tab === "all") {
        return allSchedules({ locale, model, search, sort: sortOf(search), today: ledger.today });
    }
    const memo = orderMemo.get(model) ?? new Map<string, readonly Schedule[]>();
    orderMemo.set(model, memo);
    const key = tab === "calendar" ? `calendar|${month}` : tab;
    const kept = memo.get(key);
    if (kept) {
        return kept;
    }
    let order: readonly Schedule[] = [];
    if (tab === "upcoming" || tab === "detected") {
        order = unique(upcomingView(model, ledger).rows.map((row) => row.schedule));
    } else if (tab === "calendar") {
        order = unique(monthEvents(model, ledger, month).map((event) => event.schedule));
    } else {
        order = pausedOrder(model);
    }
    memo.set(key, order);
    return order;
}

const openerOf = (key: string) => document.querySelector<HTMLElement>(`[data-recurring-opener="${CSS.escape(key)}"]`);

const firstOpenerOf = (id: string) =>
    openerOf(id) ?? document.querySelector<HTMLElement>(`[data-recurring-opener^="${CSS.escape(id)}:"]`);

function useExport(data: RecurringData) {
    const copy = useIntlayer("dashboard-recurring");
    const { ledger } = useDashboard();
    const repeat = useRepeatText();
    const categoryLook = useCategoryLook();
    return () => {
        const header = [
            copy.columns.name.value,
            copy.columns.repeats.value,
            copy.columns.nextDate.value,
            copy.columns.amount.value,
            copy.columns.perMonth.value,
            copy.columns.category.value,
            copy.columns.account.value,
        ];
        const rows = data.model.schedules.map((schedule) => [
            schedule.name,
            repeat.short(schedule.chain.type, schedule.chain.every),
            schedule.state === "active" ? (nextDayOf(schedule, ledger.today) ?? "") : copy.badge[schedule.state].value,
            (schedule.seed.income ? schedule.worth : -schedule.worth).toFixed(decimalsFor(ledger.currency)),
            schedule.perMonth.toFixed(2),
            categoryLook(schedule.seed.categoryId)?.name ?? "",
            schedule.seed.accountId === null
                ? ""
                : (ledger.books.accounts.find((row) => row.localId === schedule.seed.accountId)?.name ?? ""),
        ]);
        download(`${copy.exportFile.value}-${ledger.today}.csv`, csvOf([header, ...rows]));
    };
}

interface ScreenProps {
    data: RecurringData;
    search: RecurringSearch;
    setSearch: SetRecurringSearch;
    writes: RecurringWrites;
}

function ScreenDialogs({
    dialog,
    model,
    onClose,
    onLogged,
    onRemoved,
    writes,
}: {
    dialog: Dialogs;
    model: RecurringModel;
    onClose: () => void;
    /** Returns what puts the panel back if the log is undone. */
    onLogged: (schedule: Schedule, charge: Charge) => () => void;
    onRemoved: (id: string) => void;
    writes: RecurringWrites;
}) {
    const { toast } = useIntlayer("dashboard-recurring");
    // A write can land under an open dialog, so it resolves against the model each render.
    const schedule =
        dialog.kind === "confirm" ? null : (model.schedules.find((row) => row.id === dialog.schedule.id) ?? null);
    const charge = dialog.kind === "log" ? (schedule?.due.find((each) => each.at === dialog.charge.at) ?? null) : null;
    const candidate =
        dialog.kind === "confirm" ? (model.candidates.find((row) => row.key === dialog.candidate.key) ?? null) : null;
    return (
        <>
            {dialog.kind === "pause" && schedule ? (
                <PauseDialog
                    onClose={onClose}
                    onPause={(mode, until) => {
                        writes.run(
                            toast.paused({ name: schedule.name }).value,
                            pausedSchedule(writes.current(), schedule, mode, until, now())
                        );
                        onClose();
                    }}
                    schedule={schedule}
                />
            ) : null}
            {dialog.kind === "log" && schedule && charge ? (
                <LogDialog
                    charge={charge}
                    onClose={onClose}
                    onLog={(override) => {
                        const rows = loggedCharge(writes.current(), schedule, charge, override, now());
                        writes.run(toast.logged({ name: schedule.name }).value, rows, onLogged(schedule, charge));
                        onClose();
                    }}
                    onSkip={() => {
                        writes.run(
                            toast.skipped({ name: schedule.name }).value,
                            skippedDue(writes.current(), schedule, now())
                        );
                        onClose();
                    }}
                    schedule={schedule}
                />
            ) : null}
            {dialog.kind === "remove" && schedule ? (
                <DeleteDialog
                    entries={(model.history.get(schedule.id) ?? []).map((entry) => entry.id)}
                    onClose={onClose}
                    onDelete={(also) => {
                        const entries = also ? (model.history.get(schedule.id) ?? []).map((entry) => entry.id) : [];
                        writes.run(
                            toast.deleted({ name: schedule.name }).value,
                            deletedSchedule(writes.current(), schedule, entries, now())
                        );
                        onRemoved(schedule.id);
                        onClose();
                    }}
                    schedule={schedule}
                />
            ) : null}
            {dialog.kind === "confirm" && candidate ? (
                <ConfirmDialog
                    candidate={candidate}
                    onClose={onClose}
                    onConfirm={(linkPast, changed) => {
                        writes.run(
                            toast.confirmed({ name: candidate.name }).value,
                            confirmedCandidate(writes.current(), candidate, linkPast, now(), changed)
                        );
                        onClose();
                    }}
                    onDismiss={() => {
                        writes.run(toast.dismissed({ name: candidate.name }).value, {
                            book: dismissedCandidate(candidate.key),
                            rows: [],
                        });
                        onClose();
                    }}
                />
            ) : null}
        </>
    );
}

export function RecurringScreen({ data, search, setSearch, writes }: ScreenProps) {
    const copy = useIntlayer("dashboard-recurring");
    const { locale } = useLocale();
    const { ledger } = useDashboard();
    const navigate = useNavigate();
    const exportCsv = useExport(data);
    const docked = useDocked();
    const [dialog, setDialog] = useState<Dialogs | null>(null);
    const [stepDir, setStepDir] = useState<"next" | "prev" | undefined>(undefined);
    const opened = useRef<{ item: string; key: string } | null>(null);
    const latestSearch = useLatest(search);
    // Both panels keep this prop, so one identity keeps them out of a keystroke's render.
    const closePanel = useHandler(() => {
        const { item } = search;
        const remembered = opened.current;
        const key = remembered !== null && remembered.item === item ? remembered.key : null;
        opened.current = null;
        setStepDir(undefined);
        setSearch({ item: null });
        if (item === undefined) {
            return;
        }
        const target =
            (key === null ? null : openerOf(key)) ??
            firstOpenerOf(item) ??
            document.querySelector<HTMLElement>("[data-recurring-list]");
        target?.focus();
        if (document.activeElement !== target) {
            document.querySelector<HTMLElement>("[data-recurring-list]")?.focus();
        }
    });
    const { model } = data;
    const tab = tabOf(search);
    const month = monthOf(search, ledger.today);
    const { toast } = copy;
    const close = () => setDialog(null);

    const byId = new Map(model.schedules.map((schedule) => [schedule.id, schedule]));
    const schedule = search.item === undefined ? null : (byId.get(search.item) ?? null);
    const editing = search.edit === undefined ? null : (byId.get(search.edit) ?? null);
    const formOpen = search.edit === NEW_SCHEDULE || editing !== null;
    const { candidates } = model;
    const picked =
        schedule === null && search.item !== undefined
            ? (candidates.find((each) => each.key === search.item) ?? null)
            : null;

    const list = schedule ? stepOrder({ ledger, locale, model, month, search, tab }) : [];
    const at = schedule ? list.findIndex((each) => each.id === schedule.id) : -1;
    const scheduleStep =
        list.length > 1 && at !== -1
            ? (by: 1 | -1) => {
                  const next = list[(at + by + list.length) % list.length];
                  if (next) {
                      const key = firstOpenerOf(next.id)?.dataset.recurringOpener ?? next.id;
                      opened.current = { item: next.id, key };
                      setStepDir(by === 1 ? "next" : "prev");
                      setSearch({ item: next.id }, { replace: true });
                  }
              }
            : null;
    const candidateAt = picked ? candidates.findIndex((each) => each.key === picked.key) : -1;
    const candidateStep =
        candidates.length > 1 && candidateAt !== -1
            ? (by: 1 | -1) => {
                  const next = candidates[(candidateAt + by + candidates.length) % candidates.length];
                  if (next) {
                      opened.current = { item: next.key, key: next.key };
                      setStepDir(by === 1 ? "next" : "prev");
                      setSearch({ item: next.key }, { replace: true });
                  }
              }
            : null;

    const live = (each: Schedule) => byId.get(each.id) ?? null;
    const actions: ScheduleActions = {
        confirm: (candidate) => setDialog({ candidate, kind: "confirm" }),
        dismiss: (candidate) =>
            writes.run(toast.dismissed({ name: candidate.name }).value, {
                book: dismissedCandidate(candidate.key),
                rows: [],
            }),
        edit: (each) => {
            if (live(each)) {
                setSearch({ edit: each.id });
            }
        },
        entries: (each) => navigate({ search: { q: each.name }, to: "/transactions" }),
        log: (each, charge) => {
            const current = live(each);
            if (current) {
                setDialog({ charge, kind: "log", schedule: current });
            }
        },
        logAgain: (each) => {
            const current = live(each);
            if (current) {
                writes.run(toast.logged({ name: current.name }).value, loggedAgain(writes.current(), current, now()));
            }
        },
        open: (each, opener) => {
            if (live(each)) {
                opened.current = { item: each.id, key: opener ?? each.id };
                setStepDir(undefined);
                setSearch({ item: each.id });
            }
        },
        pause: (each) => {
            const current = live(each);
            if (current) {
                setDialog({ kind: "pause", schedule: current });
            }
        },
        remove: (each) => {
            const current = live(each);
            if (current) {
                setDialog({ kind: "remove", schedule: current });
            }
        },
        restart: (each) => {
            const current = live(each);
            if (current) {
                writes.run(
                    toast.restarted({ name: current.name }).value,
                    restartedSchedule(writes.current(), current, now())
                );
            }
        },
        resume: (each) => {
            const current = live(each);
            if (current) {
                writes.run(
                    toast.resumed({ name: current.name }).value,
                    resumedSchedule(writes.current(), current, now())
                );
            }
        },
        stop: (each) => {
            const current = live(each);
            if (current) {
                writes.run(toast.stopped({ name: current.name }).value, stoppedSchedule(current, now()));
            }
        },
    };

    const openCandidate = (key: string) => {
        opened.current = { item: key, key };
        setStepDir(undefined);
        setSearch({ item: key });
    };

    // Logging hands the chain to the charge's successor, so an open panel follows it instead of closing.
    const follow = (target: Schedule, charge: Charge) => {
        if (search.item !== target.id) {
            return () => undefined;
        }
        const successor = carriedId(target, charge);
        setSearch({ item: successor }, { replace: true });
        return () => {
            if (latestSearch.current.item === successor) {
                setSearch({ item: target.id }, { replace: true });
            }
        };
    };

    const save = (target: Schedule | null, draft: ScheduleDraft) => {
        const name = draft.note.trim();
        if (target) {
            writes.run(toast.saved({ name }).value, editedSchedule(writes.current(), target, draft, now()));
        } else {
            writes.run(toast.added({ name }).value, createdSchedule(writes.current(), draft, now()));
        }
        setSearch({ edit: null });
    };

    const confirmAll = () => {
        const current = writes.current();
        const stamp = now();
        const rows = candidates.flatMap((candidate) => confirmedCandidate(current, candidate, true, stamp));
        writes.run(toast.confirmedAll({ count: String(candidates.length) }).value, rows);
        setSearch({ item: null, tab: null });
    };
    const confirmNow = (candidate: Candidate) => {
        writes.run(
            toast.confirmed({ name: candidate.name }).value,
            confirmedCandidate(writes.current(), candidate, true, now())
        );
        setSearch({ item: null });
    };

    const fresh = model.schedules.length === 0 && candidates.length === 0;
    const paused = model.schedules.filter((each) => each.state === "paused").length;
    const pausedTotal = model.schedules.filter((each) => each.state !== "active").length;
    const badges: Record<(typeof RECURRING_TABS)[number], number> = {
        all: model.schedules.length,
        paused: pausedTotal,
        upcoming: 0,
    };
    const upcomingTab = tab === "upcoming" || tab === "calendar" || tab === "detected";
    const calendarOn = tab === "calendar";
    const toggle = (
        <div className="rounded-app-md me-3 flex items-center border p-0.5">
            <Button
                aria-label={copy.tabs.list.value}
                aria-pressed={!calendarOn}
                className={calendarOn ? "text-muted-foreground" : "bg-muted text-foreground"}
                onClick={() => setSearch({ day: null, item: null, tab: null })}
                size="icon-sm"
                variant="ghost"
            >
                <Glyph icon={ListViewIcon} size={16} />
            </Button>
            <Button
                aria-label={copy.tabs.calendar.value}
                aria-pressed={calendarOn}
                className={calendarOn ? "bg-muted text-foreground" : "text-muted-foreground"}
                onClick={() => setSearch({ day: null, item: null, tab: "calendar" })}
                size="icon-sm"
                variant="ghost"
            >
                <Glyph icon={Calendar03Icon} size={16} />
            </Button>
        </div>
    );
    const tabs = (
        <div className="border-border flex items-center gap-2 border-b">
            <Tabs
                className="min-w-0 flex-1"
                onValueChange={(value) =>
                    setSearch({
                        day: null,
                        item: null,
                        tab: value === "upcoming" ? null : String(value),
                    })
                }
                value={upcomingTab ? "upcoming" : tab}
                variant="underline"
            >
                <Tabs.List aria-label={copy.title.value}>
                    {RECURRING_TABS.map((each) => (
                        <Tabs.Trigger key={each} value={each}>
                            {copy.tabs[each]}
                            {each === "upcoming" ? null : <Count pill={false} value={badges[each]} />}
                        </Tabs.Trigger>
                    ))}
                </Tabs.List>
            </Tabs>
            {upcomingTab ? toggle : null}
        </div>
    );

    const calendar = {
        actions,
        day: dayOf(search),
        model,
        month,
        onDay: (day: string) => setSearch({ day: search.day === day ? null : day }, { replace: true }),
        onMonth: (next: string | null) => setSearch({ day: null, month: next }, { replace: true }),
    };
    const body = () => {
        if (fresh && (tab === "upcoming" || tab === "all")) {
            return <NothingYet onAdd={() => setSearch({ edit: NEW_SCHEDULE })} />;
        }
        if (tab === "calendar") {
            return <CalendarGrid {...calendar} />;
        }
        if (tab === "all") {
            return (
                <AllTable actions={actions} model={model} search={search} setSearch={setSearch} sort={sortOf(search)} />
            );
        }
        if (tab === "paused") {
            return <PausedBoard actions={actions} model={model} selected={schedule?.id ?? null} />;
        }
        return (
            <UpcomingTimeline
                actions={actions}
                model={model}
                onConfirmAll={confirmAll}
                onOpenCandidate={openCandidate}
                search={search}
                setSearch={setSearch}
            />
        );
    };

    const header = (
        <span className="flex flex-col">
            <span>{copy.title}</span>
            <span className="text-muted-foreground text-app-label font-normal">
                {copy.subtitle.schedules({ count: model.schedules.length })}
                {paused > 0 ? <>, {copy.subtitle.paused({ count: paused })}</> : null}
            </span>
        </span>
    );

    return (
        <main className="flex min-h-dvh min-w-0 items-start gap-4 px-4 pb-6 sm:px-6">
            <div className="@container flex min-h-dvh min-w-0 flex-1 flex-col gap-4">
                <PageBar title={header}>
                    {fresh ? null : (
                        <>
                            <Button aria-label={copy.exportCsv.value} onClick={exportCsv} variant="outline">
                                <Glyph icon={Download01Icon} size={16} />
                                <span className="max-sm:hidden">{copy.exportCsv}</span>
                            </Button>
                            <Button onClick={() => setSearch({ edit: NEW_SCHEDULE })}>
                                <Glyph icon={Add01Icon} size={16} />
                                {copy.add}
                            </Button>
                        </>
                    )}
                </PageBar>
                {tab === "calendar" ? null : <Kpis data={data} tab={tab} />}
                {/* One tree for both layouts, so the view toggle keeps focus when the calendar comes and goes. */}
                <div className={`flex min-w-0 gap-4 ${tab === "calendar" ? "max-lg:flex-col" : "flex-col"}`}>
                    <Frame className="flex min-w-0 flex-col" variant="plain">
                        <Frame.Panel className="rounded-app-xl">
                            {tabs}
                            <div
                                className="flex min-w-0 flex-col"
                                data-motion="dissolve"
                                key={tab === "detected" ? "upcoming" : tab}
                            >
                                {body()}
                            </div>
                        </Frame.Panel>
                    </Frame>
                    {tab === "calendar" ? (
                        <aside className="flex min-h-0 shrink-0 flex-col gap-4 overflow-y-auto lg:w-75">
                            <CalendarSide {...calendar} />
                        </aside>
                    ) : null}
                </div>
                {dialog ? (
                    <ScreenDialogs
                        dialog={dialog}
                        model={model}
                        onClose={close}
                        onLogged={follow}
                        onRemoved={(id) => (search.item === id ? setSearch({ item: null }) : undefined)}
                        writes={writes}
                    />
                ) : null}
            </div>
            <SchedulePanel
                actions={actions}
                docked={docked}
                model={model}
                onClose={closePanel}
                onStep={scheduleStep}
                position={at === -1 ? null : copy.drawer.position({ at: String(at + 1), total: String(list.length) })}
                schedule={schedule}
                step={stepDir}
            />
            <CandidatePanel
                actions={actions}
                candidate={picked}
                docked={docked}
                onClose={closePanel}
                onConfirm={confirmNow}
                onStep={candidateStep}
                position={
                    candidateAt === -1
                        ? null
                        : copy.detected.position({
                              at: String(candidateAt + 1),
                              total: String(candidates.length),
                          })
                }
                step={stepDir}
            />
            <ScheduleForm
                onClose={() => setSearch({ edit: null })}
                onSave={save}
                onStop={(target) => {
                    actions.stop(target);
                    setSearch({ edit: null });
                }}
                target={formOpen ? { key: search.edit ?? NEW_SCHEDULE, schedule: editing } : null}
            />
        </main>
    );
}

export function LiveRecurring({ search, setSearch }: Pick<ScreenProps, "search" | "setSearch">) {
    const data = useRecurringData();
    const writes = useRecurringWrites();
    return <RecurringScreen data={data} search={search} setSearch={setSearch} writes={writes} />;
}

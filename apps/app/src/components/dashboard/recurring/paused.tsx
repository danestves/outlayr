import { Button } from "panelui-web/button";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { isActive, perYearOf } from "@/lib/recurring";
import type { RecurringModel, Schedule } from "@/lib/recurring";

import { Empty } from "../home/empty";
import { HeldBadge } from "./all";
import type { ScheduleActions } from "./menu";
import { ScheduleTile, useAccountName, useChargeMoney, useDay, useRepeatText } from "./parts";
import { SectionHeader } from "./upcoming";

/** When a chain went quiet: the day it was paused, or its last charge once it ran out. */
export const heldSince = (model: RecurringModel, schedule: Schedule) =>
    schedule.pause?.since ?? model.history.get(schedule.id)?.at(0)?.day ?? schedule.chain.endDay ?? schedule.startDay;

const yearlyOf = (schedule: Schedule) => perYearOf(schedule.worth, schedule.chain.type, schedule.chain.every);

/** The board's order: what is held first, then what still charges by yearly cost. */
export const pausedOrder = (model: RecurringModel) => [
    ...model.schedules
        .filter((schedule) => schedule.state !== "active")
        .toSorted((a, b) => heldSince(model, b).localeCompare(heldSince(model, a))),
    ...model.schedules
        .filter((schedule) => isActive(schedule) && !schedule.seed.income && yearlyOf(schedule) > 0)
        .toSorted((a, b) => yearlyOf(b) - yearlyOf(a)),
];

function Row({
    actions,
    children,
    schedule,
    selected,
    subline,
}: {
    actions: ScheduleActions;
    children: ReactNode;
    schedule: Schedule;
    selected: boolean;
    subline: string;
}) {
    return (
        <div
            aria-current={selected ? "true" : undefined}
            className={`group flex min-h-11 items-center gap-3 border-b px-4 last:border-0 ${selected ? "bg-muted/50 shadow-[inset_3px_0_0_var(--color-app-tint)]" : "hover:bg-muted/30"}`}
        >
            <button
                className="focus-visible:ring-ring flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-0.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset"
                data-recurring-opener={schedule.id}
                onClick={() => actions.open(schedule, schedule.id)}
                type="button"
            >
                <ScheduleTile name={schedule.name} seed={schedule.seed} />
                <div className="flex min-w-0 flex-1 flex-col">
                    <span className="flex min-w-0 items-center gap-2">
                        <span className="text-app-body truncate font-medium">{schedule.name}</span>
                        {schedule.state === "active" ? null : <HeldBadge state={schedule.state} />}
                    </span>
                    <span className="text-muted-foreground text-app-label truncate">{subline}</span>
                </div>
            </button>
            {children}
        </div>
    );
}

function HeldRow({
    actions,
    model,
    schedule,
    selected,
}: {
    actions: ScheduleActions;
    model: RecurringModel;
    schedule: Schedule;
    selected: boolean;
}) {
    const copy = useIntlayer("dashboard-recurring");
    const { ledger } = useDashboard();
    const days = useDay();
    const cash = useChargeMoney();
    const since = days.day(heldSince(model, schedule), ledger.today);
    let resumes: string | null = null;
    if (schedule.state !== "stopped") {
        resumes = schedule.pause?.resumes
            ? days.day(schedule.pause.resumes, ledger.today)
            : copy.paused.whenIResume.value;
    }
    const subline =
        resumes === null
            ? copy.paused.rowStopped({ date: since }).value
            : `${copy.paused.rowPaused({ date: since }).value} · ${copy.paused.rowResumes({ date: resumes }).value}`;
    return (
        <Row actions={actions} schedule={schedule} selected={selected} subline={subline}>
            <span className="dash-figure text-muted-foreground text-app-body shrink-0 whitespace-nowrap">
                {cash.plain(schedule.worth)}
            </span>
            <Button
                className="shrink-0"
                onClick={(event) => {
                    event.stopPropagation();
                    if (schedule.state === "paused") {
                        actions.resume(schedule);
                    } else {
                        actions.restart(schedule);
                    }
                }}
                size="sm"
                variant="outline"
            >
                {schedule.state === "paused" ? copy.actions.resume : copy.actions.restart}
            </Button>
        </Row>
    );
}

function ChargingRow({
    actions,
    schedule,
    selected,
}: {
    actions: ScheduleActions;
    schedule: Schedule;
    selected: boolean;
}) {
    const copy = useIntlayer("dashboard-recurring");
    const repeat = useRepeatText();
    const accountName = useAccountName();
    const cash = useChargeMoney();
    const subline = [repeat.short(schedule.chain.type, schedule.chain.every), accountName(schedule.seed.accountId)]
        .filter(Boolean)
        .join(" · ");
    return (
        <Row actions={actions} schedule={schedule} selected={selected} subline={subline}>
            <span className="dash-figure text-app-body shrink-0 font-medium whitespace-nowrap">
                {copy.paused.perYear({ amount: cash.plain(yearlyOf(schedule)) })}
            </span>
            <Button
                className="shrink-0"
                onClick={(event) => {
                    event.stopPropagation();
                    actions.pause(schedule);
                }}
                size="sm"
                variant="outline"
            >
                {copy.actions.pause}
            </Button>
        </Row>
    );
}

export function PausedBoard({
    actions,
    model,
    selected,
}: {
    actions: ScheduleActions;
    model: RecurringModel;
    selected: string | null;
}) {
    const copy = useIntlayer("dashboard-recurring");
    const order = pausedOrder(model);
    const held = order.filter((schedule) => schedule.state !== "active");
    const charging = order.filter((schedule) => schedule.state === "active");
    if (held.length === 0 && charging.length === 0) {
        return (
            <Empty
                body={copy.paused.emptyLine}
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
                title={copy.paused.emptyTitle}
            />
        );
    }
    return (
        <div className="flex min-w-0 flex-col" data-recurring-list tabIndex={-1}>
            {held.length > 0 ? (
                <section>
                    <SectionHeader count={held.length} title={copy.groups.paused} />
                    {held.map((schedule) => (
                        <HeldRow
                            actions={actions}
                            key={schedule.id}
                            model={model}
                            schedule={schedule}
                            selected={selected === schedule.id}
                        />
                    ))}
                </section>
            ) : null}
            {charging.length > 0 ? (
                <section>
                    <SectionHeader count={charging.length} title={copy.paused.stillCharging} />
                    {charging.map((schedule) => (
                        <ChargingRow
                            actions={actions}
                            key={schedule.id}
                            schedule={schedule}
                            selected={selected === schedule.id}
                        />
                    ))}
                </section>
            ) : null}
        </div>
    );
}

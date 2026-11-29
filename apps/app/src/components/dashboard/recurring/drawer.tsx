import CalendarRemove01Icon from "@hugeicons/core-free-icons/CalendarRemove01Icon";
import Delete02Icon from "@hugeicons/core-free-icons/Delete02Icon";
import PauseIcon from "@hugeicons/core-free-icons/PauseIcon";
import PencilEdit01Icon from "@hugeicons/core-free-icons/PencilEdit01Icon";
import PlayIcon from "@hugeicons/core-free-icons/PlayIcon";
import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
import { Button } from "panelui-web/button";
import { Sheet } from "panelui-web/sheet";
import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { AccountTile } from "@/components/ledger/tiles";
import { SheetContent } from "@/components/ui/sheet-content";
import { useDisplayFormat } from "@/lib/ledger-settings";
import { lastPriceChange, nextCharges, perYearOf } from "@/lib/recurring";
import type { HistoryEntry, RecurringModel, Schedule } from "@/lib/recurring";

import { Glyph } from "../accounts/glyph";
import { useCatalog } from "../home/catalog";
import { useWide } from "../insights/use-wide";
import { HeldBadge, nextDayOf } from "./all";
import { PanelAside, PanelBar, useDockOpening, useDockedKeys } from "./dock";
import type { ScheduleActions } from "./menu";
import { ScheduleMenu } from "./menu";
import { CategoryBadge, ScheduleTile, useAccountName, useChargeMoney, useDay, useRepeatText } from "./parts";
import { heldSince } from "./paused";

const HISTORY_BARS = 12;
const NEXT_SHOWN = 4;

function Row({ children, label }: { children: ReactNode; label: ReactNode }) {
    return (
        <div className="text-app-label flex min-h-9.5 items-center gap-3 border-b">
            <span className="text-muted-foreground">{label}</span>
            <span className="ml-auto flex min-w-0 items-center gap-2 text-right">{children}</span>
        </div>
    );
}

function Section({ children, right, title }: { children: ReactNode; right?: ReactNode; title: ReactNode }) {
    return (
        <section className="mt-4">
            <div className="mb-1.5 flex items-baseline gap-2">
                <h3 className="text-muted-foreground text-app-caption">{title}</h3>
                {right ? (
                    <span className="dash-figure text-muted-foreground text-app-caption ms-auto">{right}</span>
                ) : null}
            </div>
            {children}
        </section>
    );
}

function PastCharges({ entries }: { entries: readonly HistoryEntry[] }) {
    const copy = useIntlayer("dashboard-recurring");
    const { ledger } = useDashboard();
    const days = useDay();
    const cash = useChargeMoney();
    if (entries.length === 0) {
        return <p className="text-muted-foreground text-app-label py-3">{copy.drawer.noHistory}</p>;
    }
    const max = Math.max(...entries.map((entry) => entry.worth), 0);
    const [first] = entries;
    const middle = entries.length > 2 ? entries[Math.floor((entries.length - 1) / 2)] : undefined;
    const latest = entries.at(-1);
    return (
        <div aria-hidden>
            <div className="mt-2 flex items-baseline justify-between gap-2">
                <span className="dash-figure text-muted-foreground text-app-caption">
                    {first ? cash.plain(first.worth) : null}
                </span>
                <span className="dash-figure text-app-caption font-medium">
                    {latest ? cash.plain(latest.worth) : null}
                </span>
            </div>
            <div className="mt-1 flex h-18 items-end gap-1">
                {entries.map((entry, index) => (
                    <i
                        className={`app-bar-scale-in flex-1 rounded-xs ${index === entries.length - 1 ? "bg-app-tint" : "bg-border"}`}
                        key={entry.id}
                        style={{
                            animationDelay: `${index * 18}ms`,
                            height: `${max > 0 ? Math.max(0.08, entry.worth / max) * 100 : 8}%`,
                        }}
                    />
                ))}
            </div>
            <div className="text-muted-foreground text-app-caption mt-1 flex justify-between gap-2">
                <span>{first ? days.monthShort(first.day.slice(0, 7), ledger.today) : null}</span>
                <span>{middle ? days.monthShort(middle.day.slice(0, 7), ledger.today) : null}</span>
                <span>{latest ? days.monthShort(latest.day.slice(0, 7), ledger.today) : null}</span>
            </div>
        </div>
    );
}

function Body({
    actions,
    frame,
    model,
    schedule,
    step,
}: {
    actions: ScheduleActions;
    frame: "docked" | "sheet";
    model: RecurringModel;
    schedule: Schedule;
    step?: "next" | "prev";
}) {
    const copy = useIntlayer("dashboard-recurring");
    const { ledger } = useDashboard();
    const catalog = useCatalog(ledger);
    const days = useDay();
    const repeat = useRepeatText();
    const cash = useChargeMoney();
    const { money } = useDisplayFormat();
    const accountName = useAccountName();
    const { chain, seed, state } = schedule;
    const dayText = (day: string) => days.day(day, ledger.today);
    const next = nextDayOf(schedule, ledger.today);
    const history = (model.history.get(schedule.id) ?? []).toSorted((a, b) => a.at - b.at);
    const bars = history.slice(-HISTORY_BARS);
    const newestFirst = (model.history.get(schedule.id) ?? []).toSorted((a, b) => b.at - a.at);
    const account = catalog.account(seed.accountId);
    const repeats = repeat.short(chain.type, chain.every);
    const change = lastPriceChange(history);
    const charges = state === "active" ? nextCharges(schedule, ledger, NEXT_SHOWN) : [];
    const charged = charges.length * schedule.worth;
    const subtitle = () => {
        if (state === "paused") {
            return copy.drawer.paused({ repeats });
        }
        if (state === "stopped") {
            return copy.drawer.ended({ date: dayText(heldSince(model, schedule)), repeats });
        }
        return next === null ? repeats : copy.drawer.next({ date: dayText(next), repeats });
    };
    // Only a due charge can be logged; the next one would land beside the pending carrier.
    const logCharge = schedule.due.at(-1) ?? null;
    const content = (
        <>
            <div className="flex items-center gap-4 pt-1">
                <ScheduleTile name={schedule.name} seed={seed} size="xl" />
                <div className="min-w-0">
                    <p className="flex items-center gap-2.5">
                        <span className="text-app-title truncate font-semibold">{schedule.name}</span>
                        {state === "active" ? null : <HeldBadge state={state} />}
                    </p>
                    <p className="text-muted-foreground text-app-label truncate">{subtitle()}</p>
                </div>
            </div>
            <p
                className={`dash-figure text-app-figure mt-3 font-semibold ${state === "active" ? "" : "text-muted-foreground"}`}
            >
                {cash.signed(schedule.worth, seed.income)}
            </p>
            {change ? (
                <p className="mt-1 flex flex-wrap items-center gap-2">
                    <span
                        className={`text-app-caption rounded-md px-2 py-0.5 font-medium ${change.change > 0 ? "bg-destructive/12 text-destructive" : "bg-app-income/12 text-app-income"}`}
                    >
                        {money(change.change, change.currency, "always")}
                    </span>
                    <span className="text-muted-foreground text-app-caption">
                        {copy.drawer.wasPrice({
                            amount: money(change.before.amount, change.currency),
                            date: dayText(change.latest.day),
                        })}
                        {", "}
                        {change.change > 0
                            ? copy.drawer.perYearMore({
                                  amount: money(
                                      perYearOf(Math.abs(change.change), chain.type, chain.every),
                                      change.currency
                                  ),
                              })
                            : copy.drawer.perYearLess({
                                  amount: money(
                                      perYearOf(Math.abs(change.change), chain.type, chain.every),
                                      change.currency
                                  ),
                              })}
                    </span>
                </p>
            ) : null}
            <Section
                right={
                    history.length > 0
                        ? copy.drawer.ofTotal({
                              shown: String(bars.length),
                              total: String(history.length),
                          })
                        : undefined
                }
                title={copy.drawer.pastCharges}
            >
                <PastCharges entries={bars} />
            </Section>
            {state === "active" ? (
                <Section
                    right={<span className="dash-figure text-foreground font-medium">{cash.plain(charged)}</span>}
                    title={copy.fields.nextCharges}
                >
                    {charges.map((charge) => (
                        <div className="text-app-label flex h-8 items-center border-b last:border-0" key={charge.day}>
                            <span className="dash-figure">{dayText(charge.day)}</span>
                            <span className="text-muted-foreground ml-3">{days.weekdayShort(charge.day)}</span>
                            <span className="dash-figure ml-auto">{cash.plain(schedule.worth)}</span>
                        </div>
                    ))}
                </Section>
            ) : null}
            <div className="mt-4">
                {seed.accountId === null ? null : (
                    <Row label={copy.fields.account}>
                        {account ? <AccountTile account={account} size="sm" /> : null}
                        <span className="truncate">{accountName(seed.accountId)}</span>
                    </Row>
                )}
                <Row label={copy.fields.category}>
                    <CategoryBadge id={seed.categoryId} />
                </Row>
                <Row label={copy.fields.perYear}>
                    <span className="dash-figure">
                        {cash.plain(perYearOf(schedule.worth, chain.type, chain.every))}
                    </span>
                </Row>
                {state === "paused" ? (
                    <>
                        <Row label={copy.fields.pausedSince}>
                            <span className="dash-figure">{dayText(heldSince(model, schedule))}</span>
                        </Row>
                        <Row label={copy.fields.resumes}>
                            <span className="dash-figure">
                                {schedule.pause?.resumes ? dayText(schedule.pause.resumes) : copy.paused.whenIResume}
                            </span>
                        </Row>
                    </>
                ) : (
                    <Row label={copy.fields.ending}>
                        {chain.endDay === null ? (
                            copy.form.never
                        ) : (
                            <span className="dash-figure">{dayText(chain.endDay)}</span>
                        )}
                    </Row>
                )}
            </div>
            {newestFirst.length === 0 ? null : (
                <Section
                    right={
                        <>
                            {newestFirst.length === 1
                                ? copy.chargesOne
                                : copy.charges({ count: String(newestFirst.length) })}
                            {", "}
                            <span className="text-foreground font-medium">
                                {cash.plain(newestFirst.reduce((sum, entry) => sum + entry.worth, 0))}
                            </span>
                        </>
                    }
                    title={copy.drawer.chargeHistory}
                >
                    {newestFirst.map((entry) => (
                        <div
                            className="text-app-label flex h-8 items-center gap-3 border-b last:border-0"
                            key={entry.id}
                        >
                            <span className="dash-figure">{dayText(entry.day)}</span>
                            <span className="text-muted-foreground">{copy.drawer.logged}</span>
                            <span className="dash-figure ms-auto">{cash.signed(entry.worth, seed.income)}</span>
                        </div>
                    ))}
                </Section>
            )}
        </>
    );
    const foot = (
        <>
            <div className="flex flex-wrap gap-2">
                {logCharge ? (
                    <Button onClick={() => actions.log(schedule, logCharge)} size="sm" variant="outline">
                        <Glyph icon={Tick02Icon} size={15} />
                        {copy.actions.logIt}
                    </Button>
                ) : null}
                {state === "stopped" ? null : (
                    <Button onClick={() => actions.edit(schedule)} size="sm" variant="outline">
                        <Glyph icon={PencilEdit01Icon} size={15} />
                        {copy.actions.edit}
                    </Button>
                )}
                {state === "active" ? (
                    <Button onClick={() => actions.pause(schedule)} size="sm" variant="outline">
                        <Glyph icon={PauseIcon} size={15} />
                        {copy.actions.pause}
                    </Button>
                ) : (
                    <Button
                        onClick={() => (state === "paused" ? actions.resume(schedule) : actions.restart(schedule))}
                        size="sm"
                        variant="outline"
                    >
                        <Glyph icon={PlayIcon} size={15} />
                        {state === "paused" ? copy.actions.resume : copy.actions.restart}
                    </Button>
                )}
            </div>
            <div className="flex flex-wrap items-center gap-1">
                {state === "active" ? (
                    <Button onClick={() => actions.stop(schedule)} size="sm" variant="ghost">
                        <Glyph icon={CalendarRemove01Icon} size={15} />
                        {copy.actions.stop}
                    </Button>
                ) : null}
                <Button
                    className="text-destructive hover:text-destructive"
                    onClick={() => actions.remove(schedule)}
                    size="sm"
                    variant="ghost"
                >
                    <Glyph icon={Delete02Icon} size={15} />
                    {copy.actions.delete}
                </Button>
            </div>
        </>
    );
    if (frame === "docked") {
        return (
            <>
                <div
                    className={`min-h-0 flex-1 overflow-y-auto px-5 pt-4 pb-2 ${step ? "app-step-in" : ""}`}
                    data-step={step}
                >
                    {content}
                </div>
                <div className="flex shrink-0 flex-col gap-2 border-t px-5 py-3">{foot}</div>
            </>
        );
    }
    return (
        <>
            <Sheet.Body className={`px-5 pt-4 pb-6 ${step ? "app-step-in" : ""}`} data-step={step}>
                {content}
            </Sheet.Body>
            <Sheet.Footer className="px-5 pt-3 pb-5">{foot}</Sheet.Footer>
        </>
    );
}

export function SchedulePanel({
    actions,
    docked,
    model,
    onClose,
    onStep,
    position,
    schedule,
    step,
}: {
    actions: ScheduleActions;
    docked: boolean;
    model: RecurringModel;
    onClose: () => void;
    onStep: ((by: 1 | -1) => void) | null;
    position: ReactNode;
    schedule: Schedule | null;
    step?: "next" | "prev";
}) {
    const wide = useWide();
    const animate = useDockOpening(schedule?.id ?? null);
    const surface = useRef<HTMLElement>(null);
    useDockedKeys({ active: docked && schedule !== null, onClose, onStep, surface });
    // The sheet slides out after the schedule clears, and it should carry the schedule with it.
    const [shown, setShown] = useState(schedule);
    if (schedule && schedule !== shown) {
        setShown(schedule);
    }
    const more = shown ? <ScheduleMenu actions={actions} schedule={shown} withEntries /> : null;
    const title = shown?.name ?? "";
    if (docked) {
        if (schedule === null) {
            return null;
        }
        return (
            <PanelAside animate={animate} slotRef={surface}>
                <PanelBar docked more={more} onClose={onClose} onStep={onStep} position={position} title={title} />
                <Body actions={actions} frame="docked" model={model} schedule={schedule} step={step} />
            </PanelAside>
        );
    }
    return (
        <Sheet
            onOpenChange={(open) => (open ? undefined : onClose())}
            open={schedule !== null}
            side={wide ? "right" : "bottom"}
        >
            <SheetContent
                className={wide ? "sm:w-[min(24rem,calc(100vw-2*var(--sheet-gap)))]" : undefined}
                showClose={false}
                showGrabber={false}
                size={wide ? "auto" : "full"}
            >
                {shown ? (
                    <>
                        <PanelBar
                            docked={false}
                            more={more}
                            onClose={onClose}
                            onStep={onStep}
                            position={position}
                            title={title}
                        />
                        <Body actions={actions} frame="sheet" model={model} schedule={shown} step={step} />
                    </>
                ) : null}
            </SheetContent>
        </Sheet>
    );
}

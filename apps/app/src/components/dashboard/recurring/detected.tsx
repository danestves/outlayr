import Cancel01Icon from "@hugeicons/core-free-icons/Cancel01Icon";
import ChevronDownIcon from "@hugeicons/core-free-icons/ChevronDownIcon";
import ChevronUpIcon from "@hugeicons/core-free-icons/ChevronUpIcon";
import PencilEdit01Icon from "@hugeicons/core-free-icons/PencilEdit01Icon";
import SearchList01Icon from "@hugeicons/core-free-icons/SearchList01Icon";
import SparklesIcon from "@hugeicons/core-free-icons/SparklesIcon";
import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
import { useNavigate } from "@tanstack/react-router";
import { Button } from "panelui-web/button";
import { Sheet } from "panelui-web/sheet";
import { useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { AccountTile } from "@/components/ledger/tiles";
import { SheetContent } from "@/components/ui/sheet-content";
import type { Ledger } from "@/lib/dashboard-series-ledger";
import { candidateCharges, perYearOf } from "@/lib/recurring";
import type { Candidate, HistoryEntry } from "@/lib/recurring";

import { Glyph } from "../accounts/glyph";
import { catalogOf } from "../home/catalog";
import { useWide } from "../insights/use-wide";
import { PanelAside, PanelBar, useDockedKeys, useDockOpening } from "./dock";
import type { ScheduleActions } from "./menu";
import { CandidateTile, CategoryBadge, useAccountName, useChargeMoney, useDay, useRepeatText } from "./parts";

const APPROX_CENT = 0.005;

function amountLine(candidate: Candidate, cash: ReturnType<typeof useChargeMoney>) {
    const [first] = candidate.entries;
    const differs =
        first !== undefined && candidate.entries.some((entry) => Math.abs(entry.worth - first.worth) > APPROX_CENT);
    return `${differs ? "~" : ""}${cash.plain(candidate.worth)}`;
}

export function DetectedStrip({
    actions,
    candidates,
    expanded,
    onCollapse,
    onConfirmAll,
    onExpand,
    onSelect,
    selected,
}: {
    actions: ScheduleActions;
    candidates: readonly Candidate[];
    expanded: boolean;
    onCollapse: () => void;
    onConfirmAll: () => void;
    onExpand: () => void;
    onSelect: (key: string) => void;
    selected: string | null;
}) {
    const copy = useIntlayer("dashboard-recurring");
    const repeat = useRepeatText();
    const cash = useChargeMoney();
    if (candidates.length === 0) {
        return null;
    }
    const names = candidates.map((candidate) => candidate.name).join(", ");
    return (
        <section className="bg-muted/25 border-b">
            <div className="flex min-h-12 items-center gap-2 px-4">
                <Glyph className="text-app-tint" icon={SparklesIcon} size={16} />
                <span className="text-app-label shrink-0 font-medium">
                    {copy.timeline.detected({ count: String(candidates.length) })}
                </span>
                <span className="text-muted-foreground text-app-label min-w-0 truncate">
                    {expanded ? copy.timeline.fromHistory : names}
                </span>
                <span className="ms-auto flex shrink-0 items-center gap-2">
                    <Button onClick={expanded ? onCollapse : onExpand} size="sm" variant="ghost">
                        {expanded ? copy.timeline.hide : copy.timeline.review}
                        <Glyph icon={expanded ? ChevronUpIcon : ChevronDownIcon} size={15} />
                    </Button>
                    {candidates.length > 1 ? (
                        <Button onClick={onConfirmAll} size="sm" variant="outline">
                            <Glyph icon={Tick02Icon} size={15} />
                            {copy.detected.confirmAll}
                        </Button>
                    ) : null}
                </span>
            </div>
            <div
                className={`grid transition-[grid-template-rows] duration-200 ${expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
            >
                <div className="overflow-hidden" inert={expanded ? undefined : true}>
                    {candidates.map((candidate) => {
                        const lit = candidate.key === selected;
                        return (
                            <div
                                aria-current={lit ? "true" : undefined}
                                className={`group flex min-h-11 items-center gap-3 border-t px-4 ${lit ? "bg-app-tint/8 shadow-[inset_3px_0_0_var(--color-app-tint)]" : "hover:bg-muted/40"}`}
                                key={candidate.key}
                            >
                                <button
                                    className="focus-visible:ring-ring flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-0.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset"
                                    data-recurring-opener={candidate.key}
                                    onClick={() => onSelect(candidate.key)}
                                    tabIndex={expanded ? 0 : -1}
                                    type="button"
                                >
                                    <CandidateTile candidate={candidate} />
                                    <div className="flex min-w-0 flex-1 flex-col">
                                        <span className="text-app-body truncate font-medium">{candidate.name}</span>
                                        <span className="text-muted-foreground text-app-label truncate">
                                            {copy.columns.looksLike} {repeat.word(candidate.type, candidate.every)} ·{" "}
                                            {copy.detected.seen({ count: candidate.entries.length })} ·{" "}
                                            {copy.detected.avgGap({ count: String(candidate.gap) })}
                                        </span>
                                    </div>
                                    <span className="dash-figure text-app-body shrink-0 font-medium whitespace-nowrap">
                                        {amountLine(candidate, cash)}
                                    </span>
                                </button>
                                <span className="flex shrink-0 items-center gap-1">
                                    <Button onClick={() => actions.confirm(candidate)} size="sm" variant="outline">
                                        {copy.detected.confirm}
                                    </Button>
                                    <Button
                                        className="max-sm:hidden"
                                        onClick={() => actions.dismiss(candidate)}
                                        size="sm"
                                        variant="ghost"
                                    >
                                        {copy.detected.notRecurring}
                                    </Button>
                                </span>
                            </div>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}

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

function Dots({ candidate }: { candidate: Candidate }) {
    const { ledger } = useDashboard();
    const days = useDay();
    const entries = candidate.entries.toSorted((a, b) => a.at - b.at);
    const marks = [
        ...entries.map((entry) => ({ day: entry.day, id: entry.id, next: false })),
        { day: candidate.next.day, id: "next", next: true },
    ];
    return (
        <div className="mt-2 flex items-start justify-between gap-2 overflow-x-auto pb-1">
            {marks.map((mark) => (
                <span className="flex min-w-0 shrink-0 flex-col items-center gap-1" key={mark.id}>
                    <i
                        className={`size-2 rounded-full ${mark.next ? "border-app-tint border-2 bg-transparent" : "bg-muted-foreground/40"}`}
                    />
                    <span className="dash-figure text-muted-foreground text-app-caption whitespace-nowrap">
                        {days.day(mark.day, ledger.today)}
                    </span>
                </span>
            ))}
        </div>
    );
}

function NextChargeRows({ candidate, offsetAt }: { candidate: Candidate; offsetAt: Ledger["offsetAt"] }) {
    const { ledger } = useDashboard();
    const days = useDay();
    const cash = useChargeMoney();
    const charges = candidateCharges(candidate, offsetAt, 3);
    return (
        <>
            {charges.map((charge) => (
                <div className="text-app-label flex h-8 items-center border-b last:border-0" key={charge.day}>
                    <span className="dash-figure">{days.day(charge.day, ledger.today)}</span>
                    <span className="text-muted-foreground ml-3">{days.weekdayShort(charge.day)}</span>
                    <span className="dash-figure ml-auto">{cash.plain(candidate.worth)}</span>
                </div>
            ))}
        </>
    );
}

function Body({
    actions,
    candidate,
    frame,
    onConfirm,
    onClose,
    step,
}: {
    actions: ScheduleActions;
    candidate: Candidate;
    frame: "docked" | "sheet";
    onConfirm: (candidate: Candidate) => void;
    onClose: () => void;
    step?: "next" | "prev";
}) {
    const copy = useIntlayer("dashboard-recurring");
    const { ledger } = useDashboard();
    const navigate = useNavigate();
    const days = useDay();
    const repeat = useRepeatText();
    const accountName = useAccountName();
    const cash = useChargeMoney();
    const catalog = useMemo(() => catalogOf(ledger), [ledger]);
    const entries = candidate.entries.toSorted((a, b) => b.at - a.at);
    const oldest = entries.at(-1);
    const account = catalog.account(candidate.accountId);
    const noteOf = (entry: HistoryEntry) =>
        ledger.books.transactions.find((row) => row.localId === entry.id)?.note.trim() ?? "";
    const seeEntries = () =>
        navigate({
            search: { from: oldest?.day, q: candidate.name, to: ledger.today },
            to: "/transactions",
        });
    const content = (
        <>
            <div className="flex items-center gap-4 pt-1">
                <CandidateTile candidate={candidate} size="xl" />
                <div className="min-w-0">
                    <p className="text-app-title truncate font-semibold">{candidate.name}</p>
                    <p className="text-muted-foreground text-app-label truncate">
                        {copy.columns.looksLike} {repeat.word(candidate.type, candidate.every)} ·{" "}
                        {copy.detected.notConfirmed}
                    </p>
                </div>
            </div>
            <p className="dash-figure text-app-figure mt-3 mb-2 font-semibold">{amountLine(candidate, cash)}</p>
            <p className="flex flex-wrap items-center gap-2">
                <span className="text-app-caption bg-app-tint/12 text-app-tint rounded-md px-2 py-0.5 font-medium">
                    {copy.detected.seenTimes({ count: candidate.entries.length })}
                </span>
                <span className="text-muted-foreground text-app-caption">
                    {copy.detected.lastCharge({
                        count: String(candidate.gap),
                        date: entries[0] ? days.day(entries[0].day, ledger.today) : "",
                    })}
                </span>
            </p>
            <Section
                right={copy.detected.matchedCount({
                    shown: String(entries.length),
                    total: String(entries.length),
                })}
                title={copy.detected.matchedEntries}
            >
                <Dots candidate={candidate} />
                {entries.map((entry) => (
                    <div className="text-app-label flex h-8 items-center gap-3 border-b last:border-0" key={entry.id}>
                        <span className="dash-figure shrink-0">{days.day(entry.day, ledger.today)}</span>
                        <span className="text-muted-foreground min-w-0 truncate">{noteOf(entry)}</span>
                        <span className="dash-figure ml-auto shrink-0">
                            {cash.signed(entry.worth, candidate.income)}
                        </span>
                    </div>
                ))}
            </Section>
            <Section title={copy.detected.ifConfirmed}>
                <Row label={copy.fields.nextCharge}>
                    <span className="dash-figure">{days.day(candidate.next.day, ledger.today)}</span>
                    <span className="text-muted-foreground">{days.weekdayShort(candidate.next.day)}</span>
                </Row>
                {candidate.accountId === null ? null : (
                    <Row label={copy.fields.account}>
                        {account ? <AccountTile account={account} size="sm" /> : null}
                        <span className="truncate">{accountName(candidate.accountId)}</span>
                    </Row>
                )}
                <Row label={copy.fields.category}>
                    <CategoryBadge id={candidate.categoryId} />
                </Row>
                <Row label={copy.fields.perYear}>
                    <span className="dash-figure">
                        {cash.plain(perYearOf(candidate.worth, candidate.type, candidate.every))}
                    </span>
                </Row>
            </Section>
            <Section title={copy.fields.nextCharges}>
                <NextChargeRows candidate={candidate} offsetAt={ledger.offsetAt} />
            </Section>
        </>
    );
    const foot = (
        <>
            <div className="flex flex-wrap gap-2">
                <Button onClick={() => onConfirm(candidate)} size="sm">
                    <Glyph icon={Tick02Icon} size={15} />
                    {copy.detected.confirm}
                </Button>
                <Button onClick={() => actions.confirm(candidate)} size="sm" variant="outline">
                    <Glyph icon={PencilEdit01Icon} size={15} />
                    {copy.detected.editFirst}
                </Button>
                <Button className="ml-auto" onClick={seeEntries} size="sm" variant="ghost">
                    <Glyph icon={SearchList01Icon} size={15} />
                    {copy.detected.seeEntries}
                </Button>
            </div>
            <div>
                <Button
                    onClick={() => {
                        actions.dismiss(candidate);
                        onClose();
                    }}
                    size="sm"
                    variant="ghost"
                >
                    <Glyph icon={Cancel01Icon} size={15} />
                    {copy.detected.notRecurring}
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
            <Sheet.Body className={`px-5 pt-4 ${step ? "app-step-in" : ""}`} data-step={step}>
                {content}
            </Sheet.Body>
            <Sheet.Footer className="px-5 pt-3 pb-5">{foot}</Sheet.Footer>
        </>
    );
}

export function CandidatePanel({
    actions,
    candidate,
    docked,
    onConfirm,
    onClose,
    onStep,
    position,
    step,
}: {
    actions: ScheduleActions;
    candidate: Candidate | null;
    docked: boolean;
    onConfirm: (candidate: Candidate) => void;
    onClose: () => void;
    onStep: ((by: 1 | -1) => void) | null;
    position: ReactNode;
    step?: "next" | "prev";
}) {
    const wide = useWide();
    const animate = useDockOpening(candidate?.key ?? null);
    const surface = useRef<HTMLElement>(null);
    useDockedKeys({ active: docked && candidate !== null, onClose, onStep, surface });
    // The sheet slides out after the pick clears, and it should carry the candidate with it.
    const [shown, setShown] = useState(candidate);
    if (candidate && candidate !== shown) {
        setShown(candidate);
    }
    const title = shown?.name ?? "";
    if (docked) {
        if (candidate === null) {
            return null;
        }
        return (
            <PanelAside animate={animate} slotRef={surface}>
                <PanelBar docked onClose={onClose} onStep={onStep} position={position} title={title} />
                <Body
                    actions={actions}
                    candidate={candidate}
                    frame="docked"
                    onClose={onClose}
                    onConfirm={onConfirm}
                    step={step}
                />
            </PanelAside>
        );
    }
    return (
        <Sheet
            onOpenChange={(open) => (open ? undefined : onClose())}
            open={candidate !== null}
            side={wide ? "right" : "bottom"}
        >
            <SheetContent
                className={wide ? "sm:w-[min(26rem,calc(100vw-2*var(--sheet-gap)))]" : undefined}
                showClose={false}
                showGrabber={false}
                size={wide ? "auto" : "full"}
            >
                {shown ? (
                    <>
                        <PanelBar docked={false} onClose={onClose} onStep={onStep} position={position} title={title} />
                        <Body
                            actions={actions}
                            candidate={shown}
                            frame="sheet"
                            onClose={onClose}
                            onConfirm={onConfirm}
                            step={step}
                        />
                    </>
                ) : null}
            </SheetContent>
        </Sheet>
    );
}

import CreditCardIcon from "@hugeicons/core-free-icons/CreditCardIcon";
import MoreHorizontalCircle01Icon from "@hugeicons/core-free-icons/MoreHorizontalCircle01Icon";
import Notification03Icon from "@hugeicons/core-free-icons/Notification03Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import type { IconSvgElement } from "@hugeicons/react";
import type { CSSProperties, ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { useCategoryName, useDateFormat, usePeriodTitle } from "@/components/dashboard/home/format";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { CATEGORY_ICONS } from "@/components/ledger/category-icons";
import { LogoMark } from "@/components/logo-mark";
import { categoryBudgets, kpis, periodInstant, standingAt } from "@/lib/dashboard-series";
import type { CategoryBudget } from "@/lib/dashboard-series";
import { round } from "@/lib/dashboard-series-ledger";
import type { Ledger, LedgerRow } from "@/lib/dashboard-series-ledger";
import { periodKeyOf, periodOf } from "@/lib/dashboard-series-period";
import type { Period } from "@/lib/dashboard-series-period";
import { clockOf } from "@/lib/ledger";
import { useDisplayFormat } from "@/lib/ledger-settings";
import type { OnboardingScreen } from "@/lib/onboarding";

export type ReminderAnswer = "unset" | number | null;

export interface LedgerDraft {
    amount: number;
    categoryId: string | null;
}

const ROWS_SHOWN = 4;
const PERCENT = 100;
const TILE = "rounded-app-sm flex size-7 shrink-0 items-center justify-center";
const ROW = "border-app-rule flex items-center gap-3 border-t py-2.5";

// SAFETY: `--i` is read by the stagger keyframes and is a valid inline custom property.
const styleOf = (index: number): CSSProperties => ({ "--i": index }) as CSSProperties;

/** The budget the spend bar reads: the overall limit when there is one, else the first category limit. */
function budgetMeter(ledger: Ledger, period: Period): CategoryBudget | null {
    const main = ledger.books.mainBudget.find((row) => row.deletedAt === null);
    if (main) {
        return standingAt(ledger, main, null, periodInstant(ledger, period));
    }
    const [first] = categoryBudgets(ledger, period).values();
    return first ?? null;
}

function usePanelData(draft: LedgerDraft | null) {
    const { filters, ledger } = useDashboard();
    const period = periodOf(periodKeyOf(ledger.today, ledger.firstDayOfMonth), ledger.firstDayOfMonth);
    const spent = kpis(ledger, period, { accounts: [] }).spent.value;
    const inPeriod = (row: LedgerRow) => row.day >= period.from && row.day <= period.to;
    const rows = ledger.rows.filter(inPeriod).toSorted((left, right) => right.at - left.at);
    const drafting = draft !== null && (draft.amount > 0 || draft.categoryId !== null);
    return {
        currentKey: filters.currentKey,
        drafting,
        entries: rows.length + (drafting ? 1 : 0),
        ledger,
        meter: budgetMeter(ledger, period),
        period,
        rows,
        spent: round(ledger, spent + (drafting ? (draft?.amount ?? 0) : 0)),
    };
}

function useCategoryFacts() {
    const { ledger } = useDashboard();
    const categoryName = useCategoryName();
    return (categoryId: string | null) => {
        const row =
            categoryId === null
                ? undefined
                : ledger.books.categories.find((category) => category.localId === categoryId);
        return {
            color: row?.color ?? null,
            emoji: row?.emoji ?? null,
            icon: row?.icon ?? null,
            name: row === undefined ? "" : categoryName({ id: row.localId, name: row.name ?? "" }),
        };
    };
}

function CategoryTile({ color, emoji, icon }: { color: string | null; emoji: string | null; icon: string | null }) {
    const glyph = icon === null ? undefined : (CATEGORY_ICONS.get(icon) ?? MoreHorizontalCircle01Icon);
    return (
        <span
            aria-hidden
            className={TILE}
            style={{
                backgroundColor:
                    color === null
                        ? "var(--color-app-fill)"
                        : `color-mix(in oklab, ${color} 18%, var(--color-app-group))`,
            }}
        >
            {emoji ? (
                <span className="text-app-caption leading-none">{emoji}</span>
            ) : (
                <HugeiconsIcon
                    icon={glyph ?? MoreHorizontalCircle01Icon}
                    size={15}
                    style={{ color: color ?? undefined }}
                />
            )}
        </span>
    );
}

function GlyphRow({ icon, index, label }: { icon: IconSvgElement; index: number; label: string }) {
    const style = styleOf(index);
    return (
        <div className={`${ROW} app-row-in`} style={style}>
            <span aria-hidden className={`${TILE} bg-app-fill text-app-muted`}>
                <HugeiconsIcon icon={icon} size={15} />
            </span>
            <span className="text-app-label min-w-0 flex-1 truncate font-medium">{label}</span>
        </div>
    );
}

function PanelRow({
    amount,
    date,
    income = false,
    index = 0,
    name,
    tile,
}: {
    amount: string;
    date: string;
    income?: boolean;
    index?: number;
    name: string;
    tile: ReactNode;
}) {
    const style = styleOf(index);
    return (
        <div className={`${ROW} app-row-in`} style={style}>
            {tile}
            <span className="min-w-0 flex-1">
                <span className="text-app-label block truncate font-medium">{name}</span>
                <span className="text-app-caption text-muted-foreground dash-figure block">{date}</span>
            </span>
            <span className={`dash-figure text-app-label whitespace-nowrap ${income ? "text-app-income" : ""}`}>
                {amount}
            </span>
        </div>
    );
}

function OutlineRow({ index }: { index: number }) {
    const style = styleOf(index);
    return (
        <div aria-hidden className={`${ROW} app-empty-row`} style={style}>
            <span className="border-app-ghost rounded-app-sm size-7 shrink-0 border" />
            <span className="border-app-ghost block h-2 w-2/5 rounded-full border" />
            <span className="border-app-ghost ms-auto block h-2 w-12 rounded-full border" />
        </div>
    );
}

function EmptyRows() {
    const { firstEntry } = useIntlayer("dashboard-onboarding");
    return (
        <>
            <div className={`${ROW} app-row-in`} style={styleOf(0)}>
                <span className="border-app-ghost rounded-app-sm size-7 shrink-0 border border-dashed" />
                <p className="text-app-label text-muted-foreground">{firstEntry.empty}</p>
            </div>
            {Array.from({ length: 3 }, (_row, index) => (
                <OutlineRow index={index + 1} key={index} />
            ))}
        </>
    );
}

function SpendBar({ meter }: { meter: CategoryBudget }) {
    const percent = Math.min(PERCENT, Math.round((meter.spent / Math.max(meter.effectiveLimit, 1)) * PERCENT));
    return (
        <div className="bg-app-fill mt-4 h-1.5 overflow-hidden rounded-full">
            <span className="app-segment-in bg-app-tint block h-full rounded-full" style={{ width: `${percent}%` }} />
        </div>
    );
}

function ReminderCard({ time }: { time: string }) {
    const { rhythm } = useIntlayer("dashboard-onboarding");
    return (
        <div className="app-rise-in border-app-rule rounded-app-md mt-3 flex items-start gap-2.5 border px-3 py-2.5">
            <LogoMark className="text-app-tint mt-0.5 size-5 shrink-0" />
            <span className="text-app-label min-w-0 flex-1">
                <span className="flex justify-between gap-3 font-medium">
                    Outlayr
                    <span className="dash-figure text-muted-foreground font-normal">{time}</span>
                </span>
                <span className="text-muted-foreground block">{rhythm.today}</span>
            </span>
        </div>
    );
}

function Flash({ children, text }: { children: ReactNode; text: string }) {
    return (
        <span className="app-tint-flash rounded-app-sm -mx-1 inline-block px-1" key={text}>
            {children}
        </span>
    );
}

export function LedgerPanel({
    currency,
    draft,
    draftCurrency = currency,
    reminder,
    step,
}: {
    currency: string;
    draft: LedgerDraft | null;
    draftCurrency?: string;
    reminder: ReminderAnswer;
    step: OnboardingScreen;
}) {
    const { currency: currencyCopy, done: doneCopy, firstEntry, panel } = useIntlayer("dashboard-onboarding");
    const { money, clockTime } = useDisplayFormat();
    const date = useDateFormat();
    const factOf = useCategoryFacts();
    const { currentKey, drafting, entries, ledger, meter, period, rows, spent } = usePanelData(draft);
    const periodTitle = usePeriodTitle(ledger.firstDayOfMonth, currentKey);
    const month = periodTitle(period);
    const shownCurrency = rows.length === 0 ? currency : ledger.currency;
    let reminderText: string = panel.notSet.value;
    if (reminder === null) {
        reminderText = doneCopy.noReminder.value;
    }
    if (reminder !== "unset" && reminder !== null) {
        reminderText = clockTime(clockOf(reminder));
    }
    const figures = money(spent, shownCurrency);
    const count = draft === null ? rows.length : rows.length + 1;

    let body: ReactNode;
    if (step === "auto-log") {
        body = (
            <>
                <GlyphRow icon={CreditCardIcon} index={0} label={panel.cardTap.value} />
                <GlyphRow icon={Notification03Icon} index={1} label={panel.bankNotification.value} />
            </>
        );
    } else if (step === "first-entry" && drafting && draft !== null) {
        const facts = factOf(draft.categoryId);
        body = (
            <PanelRow
                amount={money(draft.amount === 0 ? 0 : -draft.amount, draftCurrency)}
                date={date.day(ledger.today)}
                name={facts.name === "" ? firstEntry.category.value : facts.name}
                tile={<CategoryTile color={facts.color} emoji={facts.emoji} icon={facts.icon} />}
            />
        );
    } else if (rows.length > 0) {
        body = rows.slice(0, ROWS_SHOWN).map((row, index) => {
            const facts = factOf(row.categoryId);
            return (
                <PanelRow
                    amount={money(row.income ? row.amount : -row.amount, ledger.currency, "always")}
                    date={date.day(row.day)}
                    income={row.income}
                    index={index}
                    key={row.id}
                    name={facts.name === "" ? firstEntry.category.value : facts.name}
                    tile={<CategoryTile color={facts.color} emoji={facts.emoji} icon={facts.icon} />}
                />
            );
        });
    } else {
        body = <EmptyRows />;
    }

    return (
        <div className="w-full">
            <div className="app-row-in mb-8 flex items-baseline justify-between gap-4" style={styleOf(0)}>
                <span className="text-app-title font-semibold">{month}</span>
                <span className="text-app-label text-muted-foreground">
                    {currencyCopy.inCode({ code: shownCurrency })}
                </span>
            </div>
            <div className="app-row-in" style={styleOf(1)}>
                <p className="dash-figure text-[56px] leading-[60px] font-semibold tracking-tight wrap-anywhere tabular-nums">
                    <Flash text={figures}>{figures}</Flash>
                </p>
                <p className="text-app-title text-muted-foreground">{panel.spentThisMonth}</p>
            </div>
            {meter === null ? null : <SpendBar meter={meter} />}
            <dl className="app-row-in border-app-rule mt-8 grid grid-cols-2 border-y" style={styleOf(2)}>
                <div className="py-3 pr-4">
                    <dt className="text-app-caption text-muted-foreground">{panel.entries}</dt>
                    <dd className="dash-figure text-app-label mt-0.5 font-medium">
                        <Flash text={String(entries)}>{entries}</Flash>
                    </dd>
                </div>
                <div className="border-app-rule border-l py-3 pl-4">
                    <dt className="text-app-caption text-muted-foreground">{panel.reminder}</dt>
                    <dd className="dash-figure text-app-label mt-0.5 font-medium">
                        <Flash text={reminderText}>{reminderText}</Flash>
                    </dd>
                </div>
            </dl>
            {step === "rhythm" && reminder !== "unset" && reminder !== null ? (
                <ReminderCard time={clockTime(clockOf(reminder))} />
            ) : null}
            <div className="app-row-in mt-8 flex items-baseline justify-between gap-3" style={styleOf(3)}>
                <h2 className="text-app-title font-semibold">{firstEntry.transactions}</h2>
                {step === "done" ? (
                    <span className="dash-figure text-app-label text-muted-foreground">
                        {count === 1
                            ? panel.lines({ count: String(count) })
                            : panel.linesMany({ count: String(count) })}
                    </span>
                ) : null}
            </div>
            <div className="mt-2">{body}</div>
            {step === "done" && reminder !== "unset" && reminder !== null ? (
                <div className={`${ROW} text-app-label text-muted-foreground`}>
                    <LogoMark className="size-4 shrink-0" />
                    <span className="min-w-0">{panel.tonight({ time: clockTime(clockOf(reminder)) })}</span>
                </div>
            ) : null}
        </div>
    );
}

/** The panel's phone shape: the month, the figure and the one row a draft or a saved entry lands. */
export function LedgerBand({
    currency,
    draft,
    draftCurrency = currency,
    step,
}: {
    currency: string;
    draft: LedgerDraft | null;
    draftCurrency?: string;
    step: OnboardingScreen;
}) {
    const { currency: currencyCopy, firstEntry } = useIntlayer("dashboard-onboarding");
    const { money } = useDisplayFormat();
    const date = useDateFormat();
    const factOf = useCategoryFacts();
    const { currentKey, drafting, ledger, period, rows, spent } = usePanelData(draft);
    const periodTitle = usePeriodTitle(ledger.firstDayOfMonth, currentKey);
    const month = periodTitle(period);
    const facts = draft === null ? null : factOf(draft.categoryId);
    const latest = step === "done" ? rows[0] : undefined;
    const latestFacts = latest === undefined ? null : factOf(latest.categoryId);
    const showDraft = step === "first-entry" && drafting && draft !== null;
    const shownCurrency = rows.length === 0 ? currency : ledger.currency;
    return (
        <div className="border-app-rule bg-app-group border-y px-5 pt-3.5 pb-3.5">
            <div className="flex items-baseline justify-between gap-3">
                <span className="text-app-title font-semibold">{month}</span>
                <span className="text-app-label text-muted-foreground">
                    {currencyCopy.inCode({ code: shownCurrency })}
                </span>
            </div>
            <p className="dash-figure text-[36px] leading-10 font-semibold tracking-tight tabular-nums">
                {money(spent, shownCurrency)}
            </p>
            {showDraft && draft !== null && facts !== null ? (
                <PanelRow
                    amount={money(draft.amount === 0 ? 0 : -draft.amount, draftCurrency)}
                    date={date.day(ledger.today)}
                    name={facts.name === "" ? firstEntry.category.value : facts.name}
                    tile={<CategoryTile color={facts.color} emoji={facts.emoji} icon={facts.icon} />}
                />
            ) : null}
            {latest !== undefined && latestFacts !== null ? (
                <PanelRow
                    amount={money(latest.income ? latest.amount : -latest.amount, ledger.currency, "always")}
                    date={date.day(latest.day)}
                    income={latest.income}
                    name={latestFacts.name === "" ? firstEntry.category.value : latestFacts.name}
                    tile={<CategoryTile color={latestFacts.color} emoji={latestFacts.emoji} icon={latestFacts.icon} />}
                />
            ) : null}
        </div>
    );
}

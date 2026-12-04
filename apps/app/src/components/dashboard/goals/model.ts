import { frozenUsd } from "@outlayr/money/canonical-usd";
import { decimalsFor, isUsdValued } from "@outlayr/money/currency";
import { utcDateString } from "@outlayr/money/dates";
import { isoDay } from "@outlayr/money/ledger-zone";
import { roundMoney } from "@outlayr/money/round";
import { goalProgress } from "@outlayr/money/savings-goal";
import type { GoalProgress } from "@outlayr/money/savings-goal";
import { convertUsdSum } from "@outlayr/money/valuation";
import * as Effect from "effect/Effect";

import type { LedgerBooks } from "@/lib/ledger-books";

import { nextRow, ratesLookup } from "../../../lib/account-writes";
import { cashFlow } from "../../../lib/dashboard-series-insights";
import { endOfDay, startOfDay } from "../../../lib/dashboard-series-ledger";
import type { Ledger } from "../../../lib/dashboard-series-ledger";
import { netWorthPoints } from "../../../lib/dashboard-series-net-worth";
import { periodKeyOf, periodOf, shiftPeriodKey } from "../../../lib/dashboard-series-period";
import { addDays, daysBetween } from "../../../lib/ledger";
import type { CommitRow } from "../../../lib/ledger-committer";
import { accountEntries, inMain } from "../accounts/model";
import type { AccountRow } from "../accounts/model";

export type Goal = LedgerBooks["savingsGoals"][number];

const DAYS_PER_MONTH = 30.44;
const MONTHS_PER_YEAR = 12;
const PROJECTION_HORIZON_YEARS = 100;
const CHART_SAMPLES = 120;
export const MONTH_BARS = 12;
const RISK_UNDATED = 4;
const SCENARIO_DIVISOR = 3;
const SCENARIO_STEPS = 3;
const SCENARIO_TRIES = 6;
const STEP_FACTORS = [1, 2, 5, 10] as const;

const dayOf = (ledger: Pick<Ledger, "offsetAt">, at: number) => isoDay(at, ledger.offsetAt(at));

const localMidnight = (day: string) =>
    new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)));

export const monthOf = (day: string) => day.slice(0, 7);

export const addMonths = (month: string, count: number) => shiftPeriodKey(month, count);

const monthsApart = (from: string, to: string) =>
    (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7));

const lastDayOf = (month: string) =>
    new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();

// A goal dated on the 31st lands on the last day of a shorter month instead of spilling into the next one.
function dayMonthsLater(day: string, count: number) {
    const month = addMonths(monthOf(day), count);
    const date = Math.min(Number(day.slice(8, 10)), lastDayOf(month));
    return `${month}-${String(date).padStart(2, "0")}`;
}

// Whole minor units keep a payment that divides exactly from rounding up to one more month.
const minorUnits = (amount: number, decimals: number) => Math.round(amount * 10 ** decimals);

// `monthsLeft` floors 30.44-day months, which can promise a month the calendar does not fit before the date.
function wholeMonthsBefore(today: string, targetDay: string) {
    const months = monthsApart(today, targetDay);
    return dayMonthsLater(today, months) > targetDay ? months - 1 : months;
}

const later = (a: string, b: string) => (a > b ? a : b);

interface Valued {
    exact: boolean;
    value: number;
}

function frozenIn(ledger: Ledger, goal: Goal, face: number, usd: number | null): Valued {
    if (goal.currency === ledger.currency) {
        return { exact: true, value: face };
    }
    if (usd === null) {
        return { exact: false, value: face };
    }
    const converted = convertUsdSum(usd, utcDateString(goal.dateCreated), ledger.currency, ledger.rates);
    return converted === null ? { exact: false, value: face } : { exact: true, value: converted };
}

export interface GoalView {
    account: AccountRow;
    comparable: boolean;
    goal: Goal;
    id: string;
    name: string;
    progress: GoalProgress;
    saved: number;
    savedCurrency: string;
    start: number;
    startDay: string;
    target: number;
    targetCurrency: string;
    targetDay: string | null;
}

export function goalViews(ledger: Ledger, rows: readonly AccountRow[]): GoalView[] {
    const held = new Map(rows.map((row) => [row.id, row]));
    const now = localMidnight(ledger.today);
    const decimals = decimalsFor(ledger.currency);
    return ledger.books.savingsGoals
        .filter((goal) => goal.deletedAt === null && goal.targetAmount !== 0)
        .toSorted((a, b) => a.sortOrder - b.sortOrder)
        .flatMap((goal): GoalView[] => {
            const account = held.get(goal.accountId);
            if (!account) {
                return [];
            }
            const target = frozenIn(ledger, goal, goal.targetAmount, goal.targetAmountUsd);
            const start = frozenIn(ledger, goal, goal.startAmount ?? 0, goal.startAmountUsd ?? null);
            const comparable = account.exact && target.exact && start.exact;
            const startDay = dayOf(ledger, goal.dateCreated);
            const targetDay = goal.targetDate === null ? null : dayOf(ledger, goal.targetDate);
            const saved = Math.max(0, account.exact ? account.value : account.balance);
            const savedCurrency = account.exact ? ledger.currency : account.currency;
            const targetCurrency = target.exact ? ledger.currency : goal.currency;
            const span =
                comparable && targetDay !== null
                    ? {
                          now,
                          startAmount: start.value,
                          startDate: localMidnight(startDay),
                          targetDate: localMidnight(targetDay),
                      }
                    : undefined;
            return [
                {
                    account,
                    comparable,
                    goal,
                    id: goal.localId,
                    name: goal.name,
                    progress: goalProgress(savedCurrency === targetCurrency ? saved : 0, target.value, span, decimals),
                    saved,
                    savedCurrency,
                    start: Math.max(0, start.value),
                    startDay,
                    target: target.value,
                    targetCurrency,
                    targetDay,
                },
            ];
        });
}

export type Standing = { amount: number; kind: "ahead" | "behind" | "onPace" } | { kind: "noRate" };

function readStanding(view: GoalView, progress: GoalProgress): Standing | null {
    if (progress.reached) {
        return null;
    }
    if (!view.comparable) {
        return { kind: "noRate" };
    }
    const { standing } = progress;
    if (standing === null) {
        return view.targetDay === null ? null : { amount: progress.remaining, kind: "behind" };
    }
    if (standing.onPace) {
        return { amount: Math.abs(standing.against), kind: "onPace" };
    }
    return { amount: Math.abs(standing.against), kind: standing.against > 0 ? "ahead" : "behind" };
}

export function standingOf(view: GoalView): Standing | null {
    return readStanding(view, view.progress);
}

/** Where the goal would stand once more money landed, at the same pace line. */
export function standingAt(ledger: Ledger, view: GoalView, saved: number): Standing | null {
    if (!view.comparable || view.targetDay === null) {
        return readStanding(view, view.progress);
    }
    const progress = goalProgress(
        saved,
        view.target,
        {
            now: localMidnight(ledger.today),
            startAmount: view.start,
            startDate: localMidnight(view.startDay),
            targetDate: localMidnight(view.targetDay),
        },
        decimalsFor(ledger.currency)
    );
    return readStanding(view, progress);
}

export interface UpcomingGoal {
    day: string;
    view: GoalView;
}

export interface AccountNeed {
    account: AccountRow;
    monthly: number;
    toGo: number;
}

export interface GoalsSummary {
    active: GoalView[];
    monthly: number;
    needs: AccountNeed[];
    next: GoalView | null;
    /** Some active goal has no rate, so the totals leave it out. */
    partial: boolean;
    reached: GoalView[];
    toGo: number;
    upcoming: UpcomingGoal[];
}

/** The whole minor-unit payment that clears `remaining` by `day`, and the whole months it has. */
export function monthlyNeed(ledger: Ledger, remaining: number, day: string) {
    const decimals = decimalsFor(ledger.currency);
    const minor = minorUnits(remaining, decimals);
    const months = wholeMonthsBefore(ledger.today, day);
    return {
        monthly: months < 1 ? minor / 10 ** decimals : Math.ceil(minor / months) / 10 ** decimals,
        months,
    };
}

/**
 * The amount a month that clears the goal before its date, in whole calendar months.
 * With less than a whole month left it is the whole remaining amount.
 * Null with no date, no rate, once reached or past the date.
 */
export function neededPerMonth(ledger: Ledger, view: GoalView): number | null {
    if (view.targetDay === null || view.targetDay < ledger.today || view.progress.reached || !view.comparable) {
        return null;
    }
    return monthlyNeed(ledger, view.progress.remaining, view.targetDay).monthly;
}

/** The target typed in the goal's currency, valued as the saved goal will be:
 * frozen at its own rate, then read once in the ledger's. */
export function editedTarget(ledger: Ledger, view: GoalView, typed: number): number {
    if (typed === view.goal.targetAmount) {
        return view.target;
    }
    return frozenIn(ledger, view.goal, typed, refrozen(ledger.books, view.goal, typed)).value;
}

/** The goal's saved figure once a deposit lands: the grown balance is converted once, as the ledger reads it. */
export function afterDeposit(ledger: Ledger, view: GoalView, arriving: number) {
    const grown = view.account.balance + arriving;
    const read =
        view.savedCurrency === view.account.currency ? grown : inMain(ledger, grown, view.account.currency).value;
    const after = Math.max(0, read);
    return { added: Math.max(0, after - view.saved), after };
}

/** What each account owes, counted once however many goals share it: the largest remaining and the largest payment. */
export function accountNeeds(ledger: Ledger, views: readonly GoalView[]): AccountNeed[] {
    const byAccount = new Map<string, AccountNeed>();
    for (const view of views) {
        if (!view.comparable || view.progress.reached) {
            continue;
        }
        const monthly = neededPerMonth(ledger, view) ?? 0;
        const held = byAccount.get(view.account.id);
        if (held === undefined) {
            byAccount.set(view.account.id, { account: view.account, monthly, toGo: view.progress.remaining });
        } else {
            held.monthly = Math.max(held.monthly, monthly);
            held.toGo = Math.max(held.toGo, view.progress.remaining);
        }
    }
    return [...byAccount.values()];
}

const RISK: Record<Standing["kind"], number> = { behind: 0, onPace: 1, ahead: 2, noRate: 3 };

const riskRank = (view: GoalView) => {
    const standing = standingOf(view);
    return standing === null ? RISK_UNDATED : RISK[standing.kind];
};

const byTarget = (a: GoalView, b: GoalView) => (a.targetDay ?? "9999").localeCompare(b.targetDay ?? "9999");

/** What needs attention first: behind, on pace, ahead, no rate, then undated; ties by target date. */
export function riskOrder(views: readonly GoalView[]): GoalView[] {
    return views.toSorted((a, b) => riskRank(a) - riskRank(b) || byTarget(a, b));
}

export function goalsSummary(ledger: Ledger, views: readonly GoalView[]): GoalsSummary {
    const active = views.filter((view) => !view.progress.reached);
    const decimals = decimalsFor(ledger.currency);
    const needs = accountNeeds(ledger, active);
    const upcoming = active
        .flatMap((view): UpcomingGoal[] =>
            view.targetDay === null || view.targetDay < ledger.today ? [] : [{ day: view.targetDay, view }]
        )
        .toSorted((a, b) => a.day.localeCompare(b.day));
    return {
        active,
        monthly: roundMoney(
            needs.reduce((sum, need) => sum + need.monthly, 0),
            decimals
        ),
        needs,
        next: upcoming[0]?.view ?? null,
        partial: active.some((view) => !view.comparable),
        reached: views.filter((view) => view.progress.reached),
        toGo: roundMoney(
            needs.reduce((sum, need) => sum + need.toGo, 0),
            decimals
        ),
        upcoming,
    };
}

export interface ActiveTotals {
    saved: number | null;
    target: number | null;
}

/** The footer's savings and targets, counted per account so they leave the same gap as the summary's `toGo`. */
export function activeTotals(ledger: Ledger, views: readonly GoalView[]): ActiveTotals {
    const counted = views.filter((view) => view.comparable);
    const saved = new Map<string, number>();
    const target = new Map<string, number>();
    for (const view of counted) {
        saved.set(view.account.id, view.saved);
        target.set(view.account.id, Math.max(target.get(view.account.id) ?? 0, view.target));
    }
    return {
        saved: counted.every((view) => view.savedCurrency === ledger.currency)
            ? [...saved.values()].reduce((sum, value) => sum + value, 0)
            : null,
        target: counted.every((view) => view.targetCurrency === ledger.currency)
            ? [...target.values()].reduce((sum, value) => sum + value, 0)
            : null,
    };
}

export function lastMonth(ledger: Ledger) {
    const key = shiftPeriodKey(periodKeyOf(ledger.today, ledger.firstDayOfMonth), -1);
    const period = periodOf(key, ledger.firstDayOfMonth);
    const { income, kept } = cashFlow(ledger, period, { accounts: [] });
    return { income, kept, month: key };
}

export const NUDGE_PERCENT = 20;
const NUDGE_SHARE = NUDGE_PERCENT / 100;

/** What last month's kept money could put toward goals at the nudge's share, and over a year. */
export function nudgePlan(kept: number, decimals: number) {
    const monthly = roundMoney(Math.max(0, kept) * NUDGE_SHARE, decimals);
    return { monthly, year: roundMoney(monthly * MONTHS_PER_YEAR, decimals) };
}

export interface MonthAdded {
    added: number;
    current: boolean;
    month: string;
    /** The month's signed total before the bar clamps withdrawals away. */
    net: number;
    /** The goal began partway through this month, so its total here covers only a few days. */
    opening: boolean;
}

export function monthlyAdded(ledger: Ledger, view: GoalView): MonthAdded[] {
    const thisMonth = monthOf(ledger.today);
    const first = later(monthOf(view.startDay), addMonths(thisMonth, 1 - MONTH_BARS));
    const opening = first === monthOf(view.startDay) && view.startDay.slice(8, 10) !== "01";
    const sums = new Map<string, number>();
    for (const entry of accountEntries(ledger, view.account.id, later(`${first}-01`, view.startDay), ledger.today)) {
        const month = monthOf(entry.day);
        sums.set(month, (sums.get(month) ?? 0) + entry.value);
    }
    const decimals = decimalsFor(view.account.currency);
    return Array.from({ length: monthsApart(first, thisMonth) + 1 }, (_, index) => {
        const month = addMonths(first, index);
        const net = roundMoney(sums.get(month) ?? 0, decimals);
        return {
            added: Math.max(0, net),
            current: month === thisMonth,
            month,
            net,
            opening: opening && month === first,
        };
    });
}

const fullMonths = (months: readonly MonthAdded[]) => months.filter((month) => !month.current && !month.opening);

export function averageAdded(months: readonly MonthAdded[]) {
    const done = fullMonths(months);
    return done.length === 0 ? 0 : done.reduce((sum, month) => sum + month.net, 0) / done.length;
}

// The current month is still filling up and the opening one may be a few days, so neither says where the goal lands.
const hasCompletedMonth = (months: readonly MonthAdded[]) => fullMonths(months).length > 0;

export interface Contribution {
    added: number;
    balance: number;
    day: string;
    from: string;
    id: string;
}

export function contributions(ledger: Ledger, view: GoalView): Contribution[] {
    const entries = accountEntries(ledger, view.account.id, view.startDay, ledger.today);
    const decimals = decimalsFor(view.account.currency);
    let running = view.account.balance;
    const found: Contribution[] = [];
    for (const entry of entries) {
        if (entry.value > 0) {
            const category = entry.categoryId === null ? undefined : ledger.categories.get(entry.categoryId)?.name;
            const account = entry.other === null ? undefined : ledger.accounts.get(entry.other)?.name;
            found.push({
                added: entry.value,
                balance: roundMoney(running, decimals),
                day: entry.day,
                from: account ?? category ?? entry.title,
                id: entry.id,
            });
        }
        running -= entry.value;
    }
    return found;
}

export interface ChartDatum {
    [key: string]: number | string | null;
    balance: number | null;
    day: string;
    pace: number | null;
    projected: number | null;
}

export interface GoalChart {
    data: ChartDatum[];
    projectedDay: string | null;
    reachedDay: string | null;
    todayIndex: number;
}

export function projectedDay(ledger: Ledger, view: GoalView, perMonth: number) {
    if (!(Number.isFinite(perMonth) && perMonth > 0)) {
        return null;
    }
    const monthly = inMain(ledger, perMonth, view.account.currency).value;
    return finishFor(ledger, view, monthly);
}

/** The day the goal lands at a monthly pace already in the ledger's currency, counted in whole calendar months. */
function finishFor(ledger: Ledger, view: GoalView, perMonth: number) {
    if (view.progress.reached || !view.comparable) {
        return null;
    }
    const decimals = decimalsFor(ledger.currency);
    const payment = minorUnits(perMonth, decimals);
    if (!(payment > 0)) {
        return null;
    }
    const months = Math.ceil(minorUnits(view.progress.remaining, decimals) / payment);
    if (!(months <= PROJECTION_HORIZON_YEARS * MONTHS_PER_YEAR)) {
        return null;
    }
    return dayMonthsLater(ledger.today, Math.max(1, months));
}

export function monthsLate(targetDay: string | null, finishDay: string | null) {
    if (targetDay === null || finishDay === null || finishDay <= targetDay) {
        return 0;
    }
    return Math.max(1, Math.round(daysBetween(targetDay, finishDay) / DAYS_PER_MONTH));
}

export interface Projection {
    day: string;
    lateMonths: number;
}

/** Where the goal lands at the average it has added, and how many months past its date that is. */
export function projectedFinish(ledger: Ledger, view: GoalView): Projection | null {
    const months = monthlyAdded(ledger, view);
    if (!hasCompletedMonth(months)) {
        return null;
    }
    const day = projectedDay(ledger, view, averageAdded(months));
    return day === null ? null : { day, lateMonths: monthsLate(view.targetDay, day) };
}

export interface PaceScenario {
    amount: number;
    finishDay: string | null;
    kind: "current" | "needed" | "step";
    monthsLate: number;
}

export interface PacePlan {
    average: number;
    extra: number;
    needed: number;
    scenarios: PaceScenario[];
}

function niceStep(value: number) {
    if (!(value > 0)) {
        return 1;
    }
    const power = 10 ** Math.floor(Math.log10(value));
    return (STEP_FACTORS.find((factor) => value <= factor * power) ?? 10) * power;
}

/** The monthly amounts that would clear a dated goal, from the current average to a few rounded steps. */
export function pacePlan(ledger: Ledger, view: GoalView): PacePlan | null {
    const needed = neededPerMonth(ledger, view);
    // A goal due inside this month has no whole calendar month for the plan's rows to promise.
    if (needed === null || view.targetDay === null || wholeMonthsBefore(ledger.today, view.targetDay) < 1) {
        return null;
    }
    const months = monthlyAdded(ledger, view);
    const raw = averageAdded(months);
    const average = inMain(ledger, raw, view.account.currency).value;
    const currentDay = hasCompletedMonth(months) ? projectedDay(ledger, view, raw) : null;
    const { targetDay } = view;
    const neededDay = finishFor(ledger, view, needed);
    const scenarios: PaceScenario[] = [
        {
            amount: average,
            finishDay: currentDay,
            kind: "current",
            monthsLate: monthsLate(targetDay, currentDay),
        },
        { amount: needed, finishDay: neededDay, kind: "needed", monthsLate: monthsLate(targetDay, neededDay) },
    ];
    const step = niceStep(needed / SCENARIO_DIVISOR);
    let amount = Math.ceil(needed / step) * step;
    const days = new Set<string | null>([currentDay, neededDay]);
    let found = 0;
    for (let tries = 0; tries < SCENARIO_TRIES && found < SCENARIO_STEPS; tries += 1) {
        if (amount <= needed) {
            amount += step;
        }
        const finishDay = finishFor(ledger, view, amount);
        // Rounding the step can land on a month a row above already finishes; it adds nothing to compare.
        if (!days.has(finishDay)) {
            scenarios.push({ amount, finishDay, kind: "step", monthsLate: monthsLate(targetDay, finishDay) });
            days.add(finishDay);
            found += 1;
        }
        amount += step;
    }
    return {
        average,
        // Without a full month there is no pace to fall behind, so no catch-up amount.
        extra: hasCompletedMonth(months) ? Math.max(0, roundMoney(needed - average, decimalsFor(ledger.currency))) : 0,
        needed,
        scenarios,
    };
}

export interface MonthTotal {
    added: number;
    current: boolean;
    month: string;
}

export interface MonthTotals {
    months: MonthTotal[];
    partial: boolean;
}

/** Each active account's net money by month, in the ledger's currency, leaving out deposits no rate can value. */
export function addedByMonth(ledger: Ledger, views: readonly GoalView[]): MonthTotals {
    const thisMonth = monthOf(ledger.today);
    const sums = new Map<string, number>();
    let partial = false;
    // Several goals can share one account, and its deposits are the account's: count them once, from its earliest goal.
    const byAccount = new Map<string, GoalView>();
    for (const view of views) {
        const held = byAccount.get(view.account.id);
        if (held === undefined || view.startDay < held.startDay) {
            byAccount.set(view.account.id, view);
        }
    }
    for (const view of byAccount.values()) {
        for (const month of monthlyAdded(ledger, view)) {
            const { exact, value } = inMain(ledger, month.net, view.account.currency);
            if (!exact) {
                partial ||= month.net !== 0;
                continue;
            }
            sums.set(month.month, (sums.get(month.month) ?? 0) + value);
        }
    }
    const decimals = decimalsFor(ledger.currency);
    return {
        months: Array.from({ length: MONTH_BARS }, (_, index) => {
            const month = addMonths(thisMonth, index + 1 - MONTH_BARS);
            return {
                added: Math.max(0, roundMoney(sums.get(month) ?? 0, decimals)),
                current: month === thisMonth,
                month,
            };
        }),
        partial,
    };
}

function snapped(days: string[], day: string) {
    if (days.includes(day)) {
        return days.indexOf(day);
    }
    let nearest = 0;
    for (const [index, each] of days.entries()) {
        if (Math.abs(daysBetween(each, day)) < Math.abs(daysBetween(days[nearest] ?? each, day))) {
            nearest = index;
        }
    }
    days[nearest] = day;
    return nearest;
}

export function goalChart(ledger: Ledger, view: GoalView, projection: string | null): GoalChart {
    const { today } = ledger;
    const startDay = view.startDay < today ? view.startDay : addDays(today, -1);
    const targetDay = view.targetDay ?? today;
    const span = Math.max(1, daysBetween(startDay, targetDay));
    const { reached } = view.progress;
    const limit = addDays(later(targetDay, today), span);
    const capped = projection !== null && projection > limit ? limit : projection;
    const end = reached ? today : [targetDay, today, capped ?? today].reduce(later);
    const total = Math.max(1, daysBetween(startDay, end));
    const step = Math.max(1, Math.ceil(total / CHART_SAMPLES));
    const days: string[] = [];
    for (let offset = 0; offset < total; offset += step) {
        days.push(addDays(startDay, offset));
    }
    days.push(end);
    const todayIndex = snapped(days, today);
    const past = days.slice(0, todayIndex + 1);
    const points = netWorthPoints(
        ledger,
        { accounts: [view.account.id] },
        past.map((day) => Math.min(ledger.now, endOfDay(ledger, day)))
    );
    const balances = points.map((point, index) => {
        if (index === 0 && view.startDay < today) {
            return view.start;
        }
        return index === todayIndex ? view.saved : Math.max(0, point.accounts[0]?.balance ?? 0);
    });
    const reachedAt = reached ? balances.findIndex((value) => value >= view.target) : -1;
    const toProjection = projection === null ? 0 : Math.max(1, daysBetween(today, projection));
    const data = days.map((day, index): ChartDatum => {
        const elapsed = daysBetween(startDay, day);
        const pace =
            reached || view.targetDay === null || day > targetDay
                ? null
                : view.start + (view.target - view.start) * Math.min(1, Math.max(0, elapsed / span));
        const projected =
            projection === null || index < todayIndex
                ? null
                : view.saved + ((view.target - view.saved) * daysBetween(today, day)) / toProjection;
        return {
            balance: index <= todayIndex ? (balances[index] ?? null) : null,
            day,
            pace,
            projected: projection === null || projected === null || day > projection ? null : projected,
        };
    });
    return {
        data,
        projectedDay: projection,
        reachedDay: reachedAt < 0 ? null : (days[reachedAt] ?? null),
        todayIndex,
    };
}

export interface GoalDraft {
    accountId: string | null;
    amount: number | null;
    currency: string;
    day: string | null;
    name: string;
}

export type DraftProblem = "account" | "amount" | "date";

export function draftProblems(ledger: Ledger, draft: GoalDraft, keptDay: string | null = null): DraftProblem[] {
    const problems: DraftProblem[] = [];
    if (draft.accountId === null) {
        problems.push("account");
    }
    if (!(draft.amount !== null && roundMoney(draft.amount, decimalsFor(draft.currency)) > 0)) {
        problems.push("amount");
    }
    if (draft.day !== null && draft.day !== keptDay && !(draft.day > ledger.today)) {
        problems.push("date");
    }
    return problems;
}

export function demand(ledger: Ledger, saved: number, start: number, startDay: string, target: number, day: string) {
    if (!(target > 0) || !(day > ledger.today)) {
        return null;
    }
    return goalProgress(
        saved,
        target,
        {
            now: localMidnight(ledger.today),
            startAmount: start,
            startDate: localMidnight(startDay),
            targetDate: localMidnight(day),
        },
        decimalsFor(ledger.currency)
    );
}

export const targetInstant = (ledger: Pick<Ledger, "offsetAt">, day: string) => startOfDay(ledger, day);

export interface NewGoal {
    accountId: string;
    currency: string;
    name: string;
    startAmount: number;
    targetAmount: number;
    targetDate: number | null;
}

const frozen = (books: Pick<LedgerBooks, "exchangeRates">, amount: number, currency: string, at: number) =>
    Effect.runSync(frozenUsd(ratesLookup(books), amount, currency, new Date(at)));

export function createdGoal(
    books: Pick<LedgerBooks, "exchangeRates" | "savingsGoals">,
    goal: NewGoal,
    id: string,
    at: number
): CommitRow | null {
    const start = frozen(books, goal.startAmount, goal.currency, at);
    const target = frozen(books, goal.targetAmount, goal.currency, at);
    if (start.amountUsd === null || target.amountUsd === null) {
        return null;
    }
    return {
        deletedAt: null,
        fields: {
            accountId: goal.accountId,
            currency: goal.currency,
            dateCreated: at,
            exchangeRate: target.exchangeRate ?? start.exchangeRate,
            name: goal.name,
            sortOrder: Math.max(-1, ...books.savingsGoals.map((row) => row.sortOrder)) + 1,
            startAmount: goal.startAmount,
            startAmountUsd: start.amountUsd,
            targetAmount: goal.targetAmount,
            targetAmountUsd: target.amountUsd,
            targetDate: goal.targetDate,
        },
        localId: id,
        restoredAt: null,
        table: "savingsGoals",
        updatedAt: at,
    };
}

function refrozen(books: Pick<LedgerBooks, "exchangeRates">, goal: Goal, amount: number) {
    if (isUsdValued(goal.currency)) {
        return amount;
    }
    if (goal.exchangeRate !== undefined && goal.exchangeRate !== null && goal.exchangeRate !== 0) {
        return amount / goal.exchangeRate;
    }
    if (goal.targetAmountUsd !== null && goal.targetAmount !== 0 && goal.targetAmountUsd !== 0) {
        return (amount * goal.targetAmountUsd) / goal.targetAmount;
    }
    return frozen(books, amount, goal.currency, goal.dateCreated).amountUsd;
}

export function editedGoal(
    books: Pick<LedgerBooks, "exchangeRates">,
    goal: Goal,
    change: { name: string; targetAmount: number; targetDate: number | null },
    at: number
): CommitRow | null {
    const targetAmountUsd =
        change.targetAmount === goal.targetAmount ? goal.targetAmountUsd : refrozen(books, goal, change.targetAmount);
    if (targetAmountUsd === null) {
        return null;
    }
    return nextRow("savingsGoals", goal, { ...change, targetAmountUsd }, at);
}

export const deletedGoal = (goal: Goal, at: number) => nextRow("savingsGoals", goal, { deletedAt: at }, at);

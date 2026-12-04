import { decimalsFor } from "@outlayr/money/currency";
import { isoDay } from "@outlayr/money/ledger-zone";
import { roundMoney } from "@outlayr/money/round";
import { goalProgress, isPayoffPlan } from "@outlayr/money/savings-goal";
import type { GoalProgress } from "@outlayr/money/savings-goal";

import type { Ledger } from "../../../lib/dashboard-series-ledger";
import { addDays } from "../../../lib/ledger";
import { accountEntries, inMain, plansOn } from "../accounts/model";
import type { AccountRow } from "../accounts/model";
import type { Goal } from "../goals/model";

export type Standing = "owesYou" | "settled" | "youOwe";
export type Side = Exclude<Standing, "settled">;
export type MovementKind = "borrowed" | "boughtOnCredit" | "gotPaidBack" | "lent" | "paidBack" | "soldOnCredit";

export const PAY_WINDOW_DAYS = 30;
const FIRST_DAY = "0000-01-01";
const LAST_DAY = "9999-12-31";
const WEEK_DAYS = 7;
const MONTHS_IN_YEAR = 12;

export interface Movement {
    /** The bank account on the other side; null when the money moved outside Outlayr. */
    accountId: string | null;
    /** Signed from your side, in the person's currency: positive when the money came from them. */
    amount: number;
    /** Who owes after it, stated positive. */
    balance: number;
    day: string;
    id: string;
    kind: MovementKind;
    note: string;
    /** Null for the opening balance, which lives on the account and cannot be deleted on its own. */
    rowId: string | null;
}

export interface Tally {
    count: number;
    total: number;
}

export interface PersonFacts {
    /** Borrowed while you owe, lent while they owe you. */
    added: Tally;
    movements: Movement[];
    repaid: Tally;
    /** The side the balance sits on, or sat on last for a settled person; null when it never moved. */
    side: Side | null;
    /** When the current balance started, or the day it reached zero once settled. */
    since: string | null;
}

export interface PlanLine {
    /** Stated positive; null when on pace or ahead. */
    behind: number | null;
    /** An ended plan draws no line and asks for nothing. */
    endedOn: string | null;
    fraction: number;
    goal: Goal;
    pace: GoalProgress["pace"];
    reached: boolean;
    startDay: string;
    targetDay: string;
}

export interface DebtRow {
    account: AccountRow;
    /** Who owes, stated positive in the account's currency. A card in your favour reads negative. */
    amount: number;
    card: boolean;
    facts: PersonFacts;
    lastDay: string;
    line: PlanLine | null;
    standing: Standing;
    /** `amount` in the main currency. */
    value: number;
}

export interface DueRow {
    account: DebtRow;
    behind: number;
    /** The plan's target day, or null when there is no live plan. */
    day: string | null;
    late: boolean;
    left: number;
    /** The next ask in the account's currency, catch-up included, as the schedule's first row states it. */
    next: number;
}

export interface PayWindow {
    get: { count: number; exact: boolean; late: number; next: { day: string; name: string } | null; total: number };
    pay: { count: number; exact: boolean; late: number; total: number };
}

export type DueBucket = "late" | "thisWeek" | "laterThisMonth" | "later" | "none";

export interface DebtsModel {
    behind: DebtRow | null;
    cards: DebtRow[];
    owesYou: DebtRow[];
    settled: DebtRow[];
    totals: { cards: number; owesYou: number; youOwe: number };
    youOwe: DebtRow[];
}

const settle = (value: number, currency: string) => roundMoney(value, decimalsFor(currency)) || 0;

// The plan dates are ledger days, so the pace must read them in UTC: local midnights shift the month count by a day
// across a clock change, and the same plan then asks a different monthly figure in another zone.
const utcMidnight = (day: string) =>
    new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10))));

const dayOf = (ledger: Pick<Ledger, "offsetAt">, at: number) => isoDay(at, ledger.offsetAt(at));

/** Rounded first, so a float residue (0.10 + 0.20 - 0.30) reads as settled. */
export function standingOf(balance: number, currency: string): Standing {
    const rounded = settle(balance, currency);
    if (rounded < 0) {
        return "youOwe";
    }
    return rounded > 0 ? "owesYou" : "settled";
}

/** A person's balance drops when money leaves them, so a movement reads by which side it stood on before. */
function verbOf(before: number, value: number): MovementKind {
    if (value > 0) {
        return before < 0 ? "paidBack" : "lent";
    }
    return before > 0 ? "gotPaidBack" : "borrowed";
}

type PersonAccount = Pick<AccountRow, "currency" | "id" | "initialBalance" | "openedDay">;

/** Newest first, each with the balance it left behind. */
export function movementsOf(ledger: Ledger, person: PersonAccount): Movement[] {
    const { currency } = person;
    const notes = new Map(
        [...ledger.books.transfers, ...ledger.books.outsideMoves].map((row) => [row.localId, row.note ?? ""])
    );
    const flows = accountEntries(ledger, person.id, FIRST_DAY, LAST_DAY).toReversed();
    const out: Movement[] = [];
    let running = 0;
    const push = (movement: Omit<Movement, "amount" | "balance" | "kind">, value: number, kind?: MovementKind) => {
        const before = settle(running, currency);
        running += value;
        out.push({
            ...movement,
            amount: settle(-value, currency),
            balance: Math.abs(settle(running, currency)),
            kind: kind ?? verbOf(before, value),
        });
    };
    if (person.initialBalance !== 0) {
        push({ accountId: null, day: person.openedDay, id: "opening", note: "", rowId: null }, person.initialBalance);
    }
    for (const flow of flows) {
        const onCredit = flow.kind === "entry" && !flow.outside;
        let credit: MovementKind | undefined;
        if (onCredit) {
            credit = flow.value > 0 ? "soldOnCredit" : "boughtOnCredit";
        }
        push(
            {
                accountId: flow.other,
                day: flow.day,
                id: flow.id,
                note: notes.get(flow.rowId) ?? flow.title,
                rowId: flow.rowId,
            },
            flow.value,
            credit
        );
    }
    return out.toReversed();
}

export function personFacts(movements: readonly Movement[], currency: string): PersonFacts {
    let side: Side | null = null;
    let since: string | null = null;
    let before = 0;
    const plus: Tally = { count: 0, total: 0 };
    const minus: Tally = { count: 0, total: 0 };
    for (const movement of movements.toReversed()) {
        const after = settle(before - movement.amount, currency);
        if (before === 0 && after !== 0) {
            since = movement.day;
        } else if (before !== 0 && after === 0) {
            since = movement.day;
        }
        if (after !== 0) {
            side = after < 0 ? "youOwe" : "owesYou";
        }
        const tally = movement.amount > 0 ? plus : minus;
        tally.count += 1;
        tally.total += Math.abs(movement.amount);
        before = after;
    }
    const round = (tally: Tally) => ({ count: tally.count, total: settle(tally.total, currency) });
    return {
        added: round(side === "owesYou" ? minus : plus),
        movements: [...movements],
        repaid: round(side === "owesYou" ? plus : minus),
        side,
        since,
    };
}

/**
 * The day a plan was paid off, read from history so it ends on the right day even if Debts was never opened. A day's
 * payments count before its new debt: paid off in the morning and borrowed again by night still ends it. The day it
 * was set counts only how it closed.
 */
export function payoffEndedOn(
    start: number,
    startDay: string,
    movements: readonly Pick<Movement, "amount" | "day">[],
    currency: string
): string | null {
    const byDay = new Map<string, { net: number; positive: number; negative: number }>();
    for (const { amount, day } of movements) {
        const value = -amount;
        const total = byDay.get(day) ?? { net: 0, negative: 0, positive: 0 };
        total.net += value;
        if (value > 0) {
            total.positive += value;
        } else {
            total.negative += value;
        }
        byDay.set(day, total);
    }
    const days = [...byDay].toSorted(([a], [b]) => a.localeCompare(b, "en"));
    const direction = Math.sign(start) || openingDirection(startDay, days, currency);
    if (direction === 0) {
        return null;
    }
    const reached = (balance: number) => direction * settle(balance, currency) <= 0;
    const leftZeroAt = (balance: number) => direction * settle(balance, currency) > 0;
    let running = 0;
    let leftZero = leftZeroAt(start);
    for (const [day, { net, negative, positive }] of days) {
        // `negative` and `positive` are the day's moves in each direction, so either can be the one that pays.
        const paid = direction > 0 ? negative : positive;
        const lowest = running + paid;
        // The first day after the start carries the balance the plan opened on, even from a loan before it.
        if (day > startDay && leftZeroAt(running)) {
            leftZero = true;
        }
        const wasLeft = leftZero;
        running += net;
        if (day >= startDay && leftZeroAt(running)) {
            leftZero = true;
        }
        // An inferred side starts on zero, so a plan that never leaves it has nothing to end yet.
        if (!leftZero) {
            continue;
        }
        // The zero before the first move into the direction is the start line, not a payoff.
        if (day > startDay ? (wasLeft && reached(lowest)) || reached(running) : day === startDay && reached(running)) {
            return day;
        }
    }
    return null;
}

/** The side the balance sat on once the plan's start day closed, or the first day after that moved it off zero. */
function openingDirection(startDay: string, days: readonly [string, { net: number }][], currency: string): number {
    let through = 0;
    for (const [day, { net }] of days) {
        if (day <= startDay) {
            through += net;
        }
    }
    const atStart = settle(through, currency);
    if (atStart !== 0) {
        return Math.sign(atStart);
    }
    let after = 0;
    for (const [day, { net }] of days) {
        if (day <= startDay) {
            continue;
        }
        after += net;
        const balance = settle(through + after, currency);
        if (balance !== 0) {
            return Math.sign(balance);
        }
    }
    return 0;
}

export const plansOf = (ledger: Ledger, accountId: string) =>
    ledger.books.savingsGoals.filter(
        (goal) => goal.deletedAt === null && goal.accountId === accountId && isPayoffPlan(goal)
    );

/** The live plan, else the latest one that ended. Read in the account's own currency, so a rate never moves it. */
export function planLine(ledger: Ledger, row: AccountRow, movements: readonly Movement[]): PlanLine | null {
    const decimals = decimalsFor(row.currency);
    const lines = plansOf(ledger, row.id)
        .toSorted((a, b) => b.dateCreated - a.dateCreated)
        .flatMap((goal): PlanLine[] => {
            if (goal.targetDate === null) {
                return [];
            }
            const startDay = dayOf(ledger, goal.dateCreated);
            const targetDay = dayOf(ledger, goal.targetDate);
            const start = goal.startAmount ?? 0;
            // A start of zero is unknown, not a settled balance: it cannot say how far behind the plan is.
            const knownStart = (goal.startAmount ?? 0) !== 0;
            const progress = goalProgress(
                row.balance,
                0,
                {
                    now: utcMidnight(ledger.today),
                    startAmount: start,
                    startDate: utcMidnight(startDay),
                    targetDate: utcMidnight(targetDay),
                    utcDays: true,
                },
                decimals
            );
            const { standing } = progress;
            return [
                {
                    behind:
                        knownStart && standing && !standing.onPace && standing.against < 0 ? -standing.against : null,
                    endedOn: payoffEndedOn(start, startDay, movements, row.currency),
                    fraction: progress.fraction,
                    goal,
                    pace: progress.pace,
                    reached: progress.reached,
                    startDay,
                    targetDay,
                },
            ];
        });
    return lines.find((line) => line.endedOn === null) ?? lines[0] ?? null;
}

/** A person with any balance, or a card or loan that is owed, can take a payoff plan. */
export function takesPayoffPlan(row: Pick<AccountRow, "balance" | "currency" | "kind">) {
    const rounded = settle(row.balance, row.currency);
    return row.kind === "person" ? rounded !== 0 : row.kind === "liability" && rounded < 0;
}

/** What a plan set today to `targetDay` would ask, read the way a saved plan reads its pace. */
export function planAsk(balance: number, today: string, targetDay: string, currency: string) {
    const now = utcMidnight(today);
    const { pace } = goalProgress(
        balance,
        0,
        { now, startAmount: balance, startDate: now, targetDate: utcMidnight(targetDay) },
        decimalsFor(currency)
    );
    return pace;
}

const monthIndex = (day: string) => Number(day.slice(0, 4)) * MONTHS_IN_YEAR + Number(day.slice(5, 7)) - 1;

const monthKeyAt = (index: number) => {
    const year = Math.floor(index / MONTHS_IN_YEAR);
    const month = (index % MONTHS_IN_YEAR) + 1;
    return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
};

const daysInMonth = (month: string) =>
    new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();

const dueDayIn = (month: string, targetDay: string) =>
    `${month}-${String(Math.min(Number(targetDay.slice(8, 10)), daysInMonth(month))).padStart(2, "0")}`;

export function dueBucket(day: string | null, today: string): DueBucket {
    if (day === null) {
        return "none";
    }
    if (day < today) {
        return "late";
    }
    if (day <= addDays(today, WEEK_DAYS)) {
        return "thisWeek";
    }
    return day.slice(0, 7) === today.slice(0, 7) ? "laterThisMonth" : "later";
}

/**
 * The plan's next ask: the whole balance inside the window, else the pace plus what is behind. A late catch-up
 * only reads the pace, so the month still ahead keeps its own row.
 */
function nextAsk(line: PlanLine, left: number, today: string, currency: string, paceOnly = false): number {
    const behind = line.behind ?? 0;
    const whole =
        !paceOnly && line.targetDay >= today && line.targetDay <= addDays(today, PAY_WINDOW_DAYS)
            ? left
            : (line.pace?.perMonth ?? left);
    const next = settle(Math.min(left, whole + behind), currency);
    // A pace that rounds below the currency's smallest unit asks the rest in one payment.
    return next > 0 ? next : left;
}

/** The open debts with the next ask, the plan ladder and the day it lands on. */
export function dueRows(_ledger: Ledger, rows: readonly DebtRow[], today: string): DueRow[] {
    return rows
        .filter((row) => row.standing !== "settled")
        .map((row) => {
            const { currency } = row.account;
            const line = row.line?.endedOn === null ? row.line : null;
            const left = Math.abs(settle(row.amount, currency));
            const due: DueRow = {
                account: row,
                behind: line?.behind ?? 0,
                day: line?.targetDay ?? null,
                late: line !== null && line.targetDay < today,
                left,
                next: 0,
            };
            if (line !== null) {
                due.next = debtSchedule(due, today)?.rows[0]?.amount ?? nextAsk(line, left, today, currency);
            }
            return due;
        })
        .toSorted(
            (a, b) =>
                (a.day ?? "9999-99-99").localeCompare(b.day ?? "9999-99-99", "en") ||
                a.account.account.name.localeCompare(b.account.account.name, "en") ||
                a.account.account.id.localeCompare(b.account.account.id, "en")
        );
}

// Every amount reaches the main currency at its own precision, so the sum only needs a float guard.
const sumMain = (values: readonly number[], currency: string) =>
    roundMoney(
        values.reduce((total, value) => total + value, 0),
        decimalsFor(currency)
    );

interface WindowAsk {
    day: string | null;
    exact: boolean;
    /** Late catch-up asks carry a null day, so they count as late money wherever their plan's target sits. */
    late: boolean;
    name: string;
    owesYou: boolean;
    value: number;
}

/** The schedule rows that land in the window, as the dock draws them. */
function windowAsks(ledger: Ledger, rows: readonly DueRow[], today: string, through: string): WindowAsk[] {
    const asks: WindowAsk[] = [];
    for (const row of rows) {
        const { currency } = row.account.account;
        const schedule = debtSchedule(row, today);
        if (schedule === null) {
            // A card without a payoff plan still bills its installments; one with a plan already counts them.
            if (row.account.card) {
                for (const plan of plansOn(ledger, row.account.account.id)) {
                    for (const payment of plan.rows) {
                        if (payment.remaining <= 0 || payment.day > through) {
                            continue;
                        }
                        const main = inMain(ledger, payment.remaining, plan.currency);
                        asks.push({
                            day: payment.day,
                            exact: main.exact,
                            late: payment.day < today,
                            name: row.account.account.name,
                            owesYou: false,
                            value: main.value,
                        });
                    }
                }
            }
            continue;
        }
        for (const payment of schedule.rows) {
            const late = payment.day === null;
            if (!late && payment.day !== null && payment.day > through) {
                continue;
            }
            const main = inMain(ledger, payment.amount, currency);
            asks.push({
                day: payment.day,
                exact: main.exact,
                late,
                name: row.account.account.name,
                owesYou: row.account.standing === "owesYou",
                value: main.value,
            });
        }
    }
    return asks;
}

/** What leaves and arrives over the window, read from each debt's schedule rows. */
export function payWindow(
    ledger: Ledger,
    rows: readonly DueRow[],
    today: string,
    days: number = PAY_WINDOW_DAYS
): PayWindow {
    const asks = windowAsks(ledger, rows, today, addDays(today, days));
    const pay = asks.filter((ask) => !ask.owesYou);
    const get = asks.filter((ask) => ask.owesYou);
    const [next] = get
        .filter((ask) => ask.day !== null)
        .toSorted((a, b) => (a.day ?? "").localeCompare(b.day ?? "", "en") || a.name.localeCompare(b.name, "en"));
    return {
        get: {
            count: get.length,
            exact: get.every((ask) => ask.exact),
            late: sumMain(
                get.filter((ask) => ask.late).map((ask) => ask.value),
                ledger.currency
            ),
            next: next === undefined || next.day === null ? null : { day: next.day, name: next.name },
            total: sumMain(
                get.map((ask) => ask.value),
                ledger.currency
            ),
        },
        pay: {
            count: pay.length,
            exact: pay.every((ask) => ask.exact),
            late: sumMain(
                pay.filter((ask) => ask.late).map((ask) => ask.value),
                ledger.currency
            ),
            total: sumMain(
                pay.map((ask) => ask.value),
                ledger.currency
            ),
        },
    };
}

/** The next scheduled payment across every open debt, named for the page bar. */
export function nextPayment(rows: readonly DueRow[], today: string): { day: string; name: string } | null {
    let ahead: { day: string; name: string } | null = null;
    let past: { day: string; name: string } | null = null;
    for (const row of rows) {
        const schedule = debtSchedule(row, today);
        if (schedule === null) {
            continue;
        }
        const { name } = row.account.account;
        for (const payment of schedule.rows) {
            if (payment.day === null) {
                continue;
            }
            const shown = { day: payment.day, name };
            if (payment.day >= today) {
                if (
                    ahead === null ||
                    payment.day < ahead.day ||
                    (payment.day === ahead.day && name.localeCompare(ahead.name, "en") < 0)
                ) {
                    ahead = shown;
                }
            } else if (
                past === null ||
                payment.day < past.day ||
                (payment.day === past.day && name.localeCompare(past.name, "en") < 0)
            ) {
                past = shown;
            }
        }
    }
    return ahead ?? past;
}

/** What a Pay action offers: the plan's next ask, or the whole balance when nothing is scheduled. */
export const askOf = (row: DueRow) => (row.next > 0 ? row.next : row.left);

export interface DueGroup {
    bucket: DueBucket;
    /** The bucket, or the month for a later day: a stable identity that does not move with the row order. */
    key: string;
    rows: DueRow[];
}

const BUCKET_ORDER: readonly DueBucket[] = ["late", "thisWeek", "laterThisMonth", "later", "none"];

/** Every row in the bucket its day falls in, once. A month never re-reads a row another bucket already holds. */
export function dueGroups(rows: readonly DueRow[], today: string): DueGroup[] {
    const groups = new Map<string, DueGroup>();
    for (const row of rows) {
        const bucket = dueBucket(row.day, today);
        const month = bucket === "later" || bucket === "laterThisMonth" ? (row.day?.slice(0, 7) ?? null) : null;
        const key = month ?? (bucket === "thisWeek" ? "week" : bucket);
        let group = groups.get(key);
        if (group === undefined) {
            group = { bucket, key, rows: [] };
            groups.set(key, group);
        }
        group.rows.push(row);
    }
    return [...groups.values()].toSorted(
        (a, b) => BUCKET_ORDER.indexOf(a.bucket) - BUCKET_ORDER.indexOf(b.bucket) || a.key.localeCompare(b.key, "en")
    );
}

export type DebtSort = "due" | "who";

export interface DebtSection {
    /** Null for the settled and who-owes sections, which carry no due bucket. */
    bucket: DueBucket | null;
    key: string;
    rows: DueRow[];
}

/** The rows the table draws, grouped and ordered exactly as the dock steps through them. */
export function rowSections(rows: readonly DueRow[], sort: DebtSort, settled: boolean, today: string): DebtSection[] {
    if (settled) {
        return [{ bucket: null, key: "settled", rows: [...rows] }];
    }
    if (sort === "who") {
        return [
            {
                bucket: null,
                key: "owesYou",
                rows: rows.filter((item) => item.account.standing === "owesYou" && !item.account.card),
            },
            {
                bucket: null,
                key: "youOwe",
                rows: rows.filter((item) => item.account.standing === "youOwe" && !item.account.card),
            },
            { bucket: null, key: "cards", rows: rows.filter((item) => item.account.card) },
        ];
    }
    return dueGroups(rows, today).map((group) => ({ bucket: group.bucket, key: group.key, rows: group.rows }));
}

const MAX_SCHEDULE_ROWS = 1200;

/** The first due day at or after today, on the target's day of the month. */
function firstDueDay(targetDay: string, today: string): string {
    const thisMonth = dueDayIn(today.slice(0, 7), targetDay);
    return thisMonth >= today ? thisMonth : dueDayIn(monthKeyAt(monthIndex(today) + 1), targetDay);
}

export interface ScheduleRow {
    amount: number;
    /** What is still owed after this payment. */
    balance: number;
    /** Null when the payment is late, so the row shows its label alone. */
    day: string | null;
    /** True only on the first row of a plan that is behind. */
    catchUp: boolean;
}

export interface DebtSchedule {
    /** The plan's monthly ask, without the catch-up extra. */
    monthly: number;
    /** The start it is paying off and how much of it is paid, or null when the start is unknown. */
    progress: { paid: number; start: number } | null;
    rows: ScheduleRow[];
}

function progressOf(line: PlanLine, left: number, currency: string): DebtSchedule["progress"] {
    const { startAmount } = line.goal;
    if (startAmount === undefined || startAmount === null) {
        return null;
    }
    const start = Math.abs(settle(startAmount, currency));
    if (!(start > 0)) {
        return null;
    }
    return { paid: Math.max(0, settle(start - settle(left, currency), currency)), start };
}

/** One step's payment: the whole remainder in the target month, else the ask, with a rounding residue folded. */
function stepPayment(step: number, left: number, ask: number, finalMonth: boolean, late: boolean, currency: string) {
    if (step === 0 && late) {
        return settle(Math.min(left, ask), currency);
    }
    let amount = settle(finalMonth ? left : Math.min(left, ask), currency);
    // A monthly ask that rounds to nothing would otherwise repeat forever; the rest falls due in one payment.
    if (amount <= 0) {
        amount = left;
    }
    const residue = roundMoney(left - amount, decimalsFor(currency)) || 0;
    if (residue > 0 && residue < ask && residue <= (step + 1) * 10 ** -decimalsFor(currency)) {
        amount = left;
    }
    return amount;
}

/**
 * The dock's payments, built once so its rows, its "left" count, the header's monthly ask and the Pay button
 * all read the same figures. Rows follow consecutive due months: a zero ask never becomes a row, and the last
 * row takes the target day only when it falls in the target month.
 */
export function debtSchedule(row: DueRow, today: string): DebtSchedule | null {
    const line = row.account.line?.endedOn === null ? row.account.line : null;
    if (line === null) {
        return null;
    }
    const { currency } = row.account.account;
    const decimals = decimalsFor(currency);
    const planMonthly = settle(line.pace?.perMonth ?? 0, currency);
    const monthly = planMonthly > 0 ? planMonthly : settle(row.left, currency);
    const progress = progressOf(line, row.left, currency);
    const targetMonth = line.targetDay.slice(0, 7);
    const remaining = settle(row.left, currency);
    // An expired target asks its whole remainder late, with no due day to walk forward.
    if (line.targetDay < today && remaining > 0) {
        return { monthly, progress, rows: [{ amount: remaining, balance: 0, catchUp: false, day: null }] };
    }
    // A catch-up due on a day this month that has already passed is late now: it shows its label, not a new date.
    const thisMonthDay = dueDayIn(today.slice(0, 7), line.targetDay);
    const catchUpLate = (line.behind ?? 0) > 0 && thisMonthDay < today;
    let day = firstDueDay(line.targetDay, today);
    let left = remaining;
    const rows: ScheduleRow[] = [];
    // A plan cannot run past its target month; the hard cap only guards a target the pace cannot describe. A late
    // catch-up keeps the same due day, so it needs one more row than the month count gives it.
    const monthsToTarget = Math.max(1, monthIndex(targetMonth) - monthIndex(today) + 1);
    const limit = Math.min(catchUpLate ? monthsToTarget + 1 : monthsToTarget, MAX_SCHEDULE_ROWS);
    for (let step = 0; left > 0 && step < limit; step += 1) {
        const finalMonth = day.slice(0, 7) >= targetMonth;
        let ask = monthly;
        if (step === 0) {
            ask = nextAsk(line, left, today, currency, catchUpLate);
        }
        // Each rounded payment can drift by half a cent, so a leftover that small is residue, not another payment.
        const amount = stepPayment(step, left, ask, finalMonth, step === 0 && catchUpLate, currency);
        left = roundMoney(left - amount, decimals) || 0;
        const last = left === 0;
        let shownDay: string | null = day;
        if (step === 0 && catchUpLate) {
            shownDay = null;
        }
        if (last && day.slice(0, 7) === targetMonth && !(step === 0 && catchUpLate)) {
            shownDay = line.targetDay;
        }
        rows.push({ amount, balance: left, catchUp: step === 0 && (line.behind ?? 0) > 0, day: shownDay });
        if (last) {
            break;
        }
        // The catch-up's month is the elapsed one, so the next row keeps the first upcoming due day.
        if (!(step === 0 && catchUpLate)) {
            day = dueDayIn(monthKeyAt(monthIndex(day) + 1), line.targetDay);
        }
    }
    if (left > 0) {
        // The row cap ran out before the pace cleared the plan: one last row lands on the real target day.
        rows.push({ amount: left, balance: 0, catchUp: false, day: line.targetDay });
    }
    return { monthly, progress, rows };
}

function debtRow(ledger: Ledger, account: AccountRow): DebtRow {
    const movements = movementsOf(ledger, account);
    const card = account.kind === "liability";
    const standing = standingOf(account.balance, account.currency);
    return {
        account,
        amount: card ? settle(-account.balance, account.currency) : Math.abs(settle(account.balance, account.currency)),
        card,
        facts: personFacts(movements, account.currency),
        lastDay: movements[0]?.day ?? account.openedDay,
        line: planLine(ledger, account, movements),
        standing,
        value: card ? settle(-account.value, ledger.currency) : Math.abs(settle(account.value, ledger.currency)),
    };
}

const largestFirst = (a: DebtRow, b: DebtRow) => b.value - a.value;

export function debtsModel(ledger: Ledger, rows: readonly AccountRow[]): DebtsModel {
    const people = rows.filter((row) => row.kind === "person").map((row) => debtRow(ledger, row));
    const cards = rows
        .filter((row) => row.kind === "liability")
        .map((row) => debtRow(ledger, row))
        .toSorted(largestFirst);
    const owesYou = people.filter((row) => row.standing === "owesYou").toSorted(largestFirst);
    const youOwe = people.filter((row) => row.standing === "youOwe").toSorted(largestFirst);
    const settled = people
        .filter((row) => row.standing === "settled")
        .toSorted((a, b) => b.lastDay.localeCompare(a.lastDay, "en") || a.account.id.localeCompare(b.account.id, "en"));
    const sum = (list: readonly DebtRow[]) =>
        settle(
            list.reduce((total, row) => total + Math.max(0, row.value), 0),
            ledger.currency
        );
    const behind = [...youOwe, ...owesYou]
        .filter((row) => row.line?.endedOn === null && row.line.behind !== null)
        .toSorted((a, b) => (b.line?.behind ?? 0) - (a.line?.behind ?? 0));
    return {
        behind: behind[0] ?? null,
        cards,
        owesYou,
        settled,
        totals: { cards: sum(cards), owesYou: sum(owesYou), youOwe: sum(youOwe) },
        youOwe,
    };
}

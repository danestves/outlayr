import { accountRowValues } from "@outlayr/money/account-balance";
import type { BalanceRowInput } from "@outlayr/money/account-balance";
import { toAccountKind } from "@outlayr/money/account-kind";
import type { AccountKind } from "@outlayr/money/account-kind";
import { restate } from "@outlayr/money/account-overview";
import { decimalsFor } from "@outlayr/money/currency";
import { utcDateString } from "@outlayr/money/dates";
import { planStanding } from "@outlayr/money/installments";
import { accountLook } from "@outlayr/money/ledger-log";
import { accountBalances } from "@outlayr/money/ledger-view";
import { isoDay } from "@outlayr/money/ledger-zone";
import { roundMoney } from "@outlayr/money/round";
import { allocationsFor } from "@outlayr/money/split";
import { convertUsdSum, valueDatedRowsIn } from "@outlayr/money/valuation";

import { deletedAccount } from "../../../lib/account-writes";
import { endOfDay, openAccounts, startOfDay, UNCATEGORIZED_ID } from "../../../lib/dashboard-series-ledger";
import type { Ledger } from "../../../lib/dashboard-series-ledger";
import { accountFlows, netWorthPoints, ownBalanceAt } from "../../../lib/dashboard-series-net-worth";
import type { AccountFlow } from "../../../lib/dashboard-series-net-worth";
import { effectiveAllocations } from "../../../lib/installment-allocations";
import { addDays, daysBetween } from "../../../lib/ledger";
import type { Overview } from "../../ledger/overview";

export interface AccountRow {
    /** In the account's currency, signed as stored: a charged card is negative. */
    balance: number;
    checkedAt: number | null;
    creditLimit: number | null;
    currency: string;
    exact: boolean;
    id: string;
    initialBalance: number;
    kind: AccountKind;
    look: ReturnType<typeof accountLook>;
    name: string;
    openedDay: string;
    paymentDay: number | null;
    statementDay: number | null;
    /** The balance in the main currency. */
    value: number;
}

export type WorthPoint = ReturnType<typeof worthSeries>[number];

export interface AccountsModel {
    archived: ArchivedRow[];
    assets: AccountRow[];
    before: WorthPoint | undefined;
    cards: AccountRow[];
    changes: ReadonlyMap<string, number>;
    multi: boolean;
    now: WorthPoint | undefined;
    recent: ReadonlyMap<string, number[]>;
    rows: AccountRow[];
}

/** `accountBalances` keeps open accounts in `sortOrder` and one row each, so the two line up by index. */
export const isCard = (row: AccountRow) =>
    row.kind === "liability" && (row.statementDay !== null || row.creditLimit !== null);

export function accountRows(ledger: Ledger, overview: Overview): AccountRow[] {
    return openAccounts(ledger.books).flatMap((row, index) => {
        const shown = overview.balances.accounts[index];
        if (!shown || shown.name !== row.name) {
            return [];
        }
        return [
            {
                balance: shown.balance,
                checkedAt: row.checkedAt ?? null,
                creditLimit: row.creditLimit ?? null,
                currency: row.currency,
                exact: shown.exact,
                id: row.localId,
                initialBalance: row.initialBalance,
                kind: toAccountKind(row.kind),
                look: accountLook(row),
                name: row.name,
                openedDay: openedOn(ledger, row),
                paymentDay: row.paymentDay ?? null,
                statementDay: row.statementDay ?? null,
                value: shown.balanceInMainCurrency,
            },
        ];
    });
}

export interface BalanceRow {
    date: number;
    foreign: boolean;
    localId: string;
    signed: number | null;
}

interface DatedBalanceRow extends BalanceRowInput {
    date: number;
    localId: string;
}

/** The rows `accountBalances` counts for one account, valued the way it values them. */
export function balanceRows(ledger: Ledger, accountId: string): BalanceRow[] {
    const { books } = ledger;
    const account = books.accounts.find((row) => row.localId === accountId);
    if (!account) {
        return [];
    }
    const since = ledger.opening?.cutoff ?? Number.NEGATIVE_INFINITY;
    const rows: DatedBalanceRow[] = [];
    const add = (
        localId: string,
        date: number,
        amount: number,
        amountUsd: number | null,
        currency: string | null,
        income: boolean
    ) => {
        if (date > ledger.now || date < since) {
            return;
        }
        rows.push({ amount, amountUsd, currency, date, dateKey: utcDateString(date), income, localId });
    };
    for (const row of books.transactions) {
        if (row.deletedAt !== null || row.accountId !== accountId) {
            continue;
        }
        add(row.localId, row.date, row.amount, row.amountUsd, row.currency, row.income);
    }
    for (const row of books.transfers) {
        if (row.deletedAt !== null) {
            continue;
        }
        if (row.fromAccountId === accountId) {
            add(row.localId, row.date, row.fromAmount, row.fromAmountUsd, row.fromCurrency, false);
        }
        if (row.toAccountId === accountId) {
            add(row.localId, row.date, row.toAmount, row.toAmountUsd, row.toCurrency, true);
        }
    }
    const plans = new Map(
        books.installmentPlans.filter((row) => row.deletedAt === null).map((row) => [row.localId, row.accountId])
    );
    for (const row of books.outsidePayments) {
        if (row.deletedAt !== null || plans.get(row.planId) !== accountId) {
            continue;
        }
        add(row.localId, row.date, row.amount, row.amountUsd, account.currency, true);
    }
    for (const row of books.outsideMoves) {
        if (row.deletedAt !== null || row.accountId !== accountId) {
            continue;
        }
        add(row.localId, row.date, row.amount, row.amountUsd, account.currency, true);
    }
    const values = accountRowValues(rows, account.currency, ledger.rates);
    return rows.map((row, index) => ({
        date: row.date,
        foreign: row.currency !== account.currency,
        localId: row.localId,
        signed: values[index] ?? null,
    }));
}

/** A zero opening balance has no real date, so history starts at the first movement when that is earlier. */
function openedOn(ledger: Ledger, row: Ledger["books"]["accounts"][number]) {
    const day = isoDay(row.initialBalanceDate, ledger.offsetAt(row.initialBalanceDate));
    const first = row.initialBalance === 0 ? firstFlowDay(ledger, row.localId) : undefined;
    return first !== undefined && first < day ? first : day;
}

function firstFlowDay(ledger: Ledger, accountId: string) {
    const { opening } = ledger;
    if (opening?.cells.some((cell) => cell.accountId === accountId)) {
        const before = opening.cutoff - 1;
        return isoDay(before, ledger.offsetAt(before));
    }
    return flowsOf(ledger, accountId)[0]?.day;
}

const clockOf = ({ now, offsetAt }: Ledger) => ({ now, offsetAt });

/** The balance as if the account were open: `accountBalances` leaves archived ones out of every total. */
function heldAsOpen(ledger: Ledger, row: Ledger["books"]["accounts"][number]) {
    const books = { ...ledger.books, accounts: [{ ...row, archivedAt: null }] };
    return accountBalances(books, ledger.currency, ledger.rates, clockOf(ledger), ledger.opening).accounts[0];
}

export function heldBalance(ledger: Ledger, accountId: string) {
    const row = ledger.books.accounts.find((each) => each.localId === accountId);
    return (row && heldAsOpen(ledger, row)?.balance) ?? 0;
}

export interface AccountFacts {
    /** Balance corrections, which go with the account on delete while transactions stay. */
    adjustments: number;
    /** In the account's currency. */
    balance: number;
    netAfter: number;
    plans: number;
    transactions: number;
    transfers: number;
}

/**
 * What the archive and delete dialogs state. `netAfter` is the archive figure: an archived account already left net
 * worth, and its transfers stay. Delete takes transfers with it, so it states `netAfterDelete`.
 */
export function accountFacts(ledger: Ledger, accountId: string): AccountFacts | null {
    if (ledger.opening !== null) {
        return null;
    }
    const { accounts, installmentPlans, outsideMoves, transactions, transfers } = ledger.books;
    const onAccount = (entry: { accountId?: string | null; deletedAt: number | null }) =>
        entry.deletedAt === null && entry.accountId === accountId;
    const row = accounts.find((each) => each.localId === accountId);
    const held = row && heldAsOpen(ledger, row);
    const [now] = netWorthPoints(ledger, { accounts: [] }, [ledger.now]);
    const counted = row && (row.archivedAt ?? null) === null ? (held?.balanceInMainCurrency ?? 0) : 0;
    return {
        adjustments: outsideMoves.filter(onAccount).length,
        balance: held?.balance ?? 0,
        netAfter: roundMoney((now?.net ?? 0) - counted, decimalsFor(ledger.currency)),
        plans: installmentPlans.filter(onAccount).length,
        transactions: transactions.filter(onAccount).length,
        transfers: transfers.filter(
            (move) => move.deletedAt === null && (move.fromAccountId === accountId || move.toAccountId === accountId)
        ).length,
    };
}

/** Net worth once the delete lands: the account's transfers and fees also leave the accounts on the other side. */
export function netAfterDelete(ledger: Ledger, account: Ledger["books"]["accounts"][number]) {
    if (ledger.opening !== null) {
        return null;
    }
    const { books } = ledger;
    const changes = new Map(
        deletedAccount(books, account, ledger.now).map((row) => [`${row.table}|${row.localId}`, row])
    );
    const applied = <Row extends { deletedAt: number | null; localId: string }>(table: string, rows: readonly Row[]) =>
        rows.map((row) => {
            const change = changes.get(`${table}|${row.localId}`);
            return change ? { ...row, ...change.fields, deletedAt: change.deletedAt } : row;
        });
    const after = {
        ...books,
        accounts: applied("accounts", books.accounts),
        installmentPlans: applied("installmentPlans", books.installmentPlans),
        outsideMoves: applied("outsideMoves", books.outsideMoves),
        outsidePayments: applied("outsidePayments", books.outsidePayments),
        transactions: applied("transactions", books.transactions),
        transfers: applied("transfers", books.transfers),
    };
    const [point] = netWorthPoints({ ...ledger, books: after }, { accounts: [] }, [ledger.now]);
    return roundMoney(point?.net ?? 0, decimalsFor(ledger.currency));
}

export interface ArchivedRow {
    archivedDay: string;
    balance: number;
    currency: string;
    id: string;
    lastDay: string | null | undefined;
    look: ReturnType<typeof accountLook>;
    name: string;
}

/** Newest archive first. Its last entry comes from the raw books: archived accounts have no flows. */
const archivedMemo = new WeakMap<Ledger, ArchivedRow[]>();

export function archivedRows(ledger: Ledger): ArchivedRow[] {
    const kept = archivedMemo.get(ledger);
    if (kept) {
        return kept;
    }
    const rows = shelfOf(ledger);
    archivedMemo.set(ledger, rows);
    return rows;
}

function shelfOf(ledger: Ledger): ArchivedRow[] {
    const shelved = ledger.books.accounts.filter((row) => row.deletedAt === null && (row.archivedAt ?? null) !== null);
    if (shelved.length === 0) {
        return [];
    }
    const lastAt = new Map<string, number>();
    const saw = (id: string | null | undefined, at: number) => {
        if (id && at > (lastAt.get(id) ?? 0)) {
            lastAt.set(id, at);
        }
    };
    for (const entry of [...ledger.books.transactions, ...ledger.books.outsideMoves]) {
        if (entry.deletedAt === null && entry.date <= ledger.now) {
            saw(entry.accountId, entry.date);
        }
    }
    for (const move of ledger.books.transfers) {
        if (move.deletedAt === null && move.date <= ledger.now) {
            saw(move.fromAccountId, move.date);
            saw(move.toAccountId, move.date);
        }
    }
    const dayOf = (at: number) => isoDay(at, ledger.offsetAt(at));
    const cutoff = ledger.opening?.cutoff ?? Number.NEGATIVE_INFINITY;
    const folded = new Set(ledger.opening?.cells.map((cell) => cell.accountId));
    const lastDayOf = (id: string) => {
        const last = lastAt.get(id);
        if (folded.has(id) && (last === undefined || last < cutoff)) {
            return undefined;
        }
        return last === undefined ? null : dayOf(last);
    };
    return shelved
        .toSorted((a, b) => (b.archivedAt ?? 0) - (a.archivedAt ?? 0))
        .map((row) => ({
            archivedDay: dayOf(row.archivedAt ?? ledger.now),
            balance: heldAsOpen(ledger, row)?.balance ?? 0,
            currency: row.currency,
            id: row.localId,
            lastDay: lastDayOf(row.localId),
            look: accountLook(row),
            name: row.name,
        }));
}

export type AccountSort = "balance" | "order";

export function storedSort(ledger: Ledger): AccountSort {
    const byHand = ledger.books.appMeta.find((row) => row.key === "accountsByHand")?.value === "true";
    return byHand ? "order" : "balance";
}

export const sortRows = (rows: readonly AccountRow[], sort: AccountSort) =>
    sort === "order" ? [...rows] : rows.toSorted((a, b) => b.value - a.value);

export interface AccountGroups {
    assets: AccountRow[];
    cards: AccountRow[];
}

/** People are debts, listed on their own page; their balances still count toward net worth. */
export function groupRows(rows: readonly AccountRow[]): AccountGroups {
    return {
        assets: rows.filter((row) => row.kind === "asset"),
        cards: rows.filter((row) => row.kind === "liability"),
    };
}

export const STALE_AFTER_DAYS = 7;

export type CheckedAge = { days: number; state: "daysAgo" | "stale" } | { state: "never" | "today" | "yesterday" };

/** Counts local calendar days, so a check at 23:50 reads "yesterday" ten minutes into the next day. */
export function checkedAge(checkedAt: number | null, ledger: Pick<Ledger, "offsetAt" | "today">): CheckedAge {
    if (checkedAt === null) {
        return { state: "never" };
    }
    const days = daysBetween(isoDay(checkedAt, ledger.offsetAt(checkedAt)), ledger.today);
    if (days <= 0) {
        return { state: "today" };
    }
    if (days === 1) {
        return { state: "yesterday" };
    }
    return { days, state: days > STALE_AFTER_DAYS ? "stale" : "daysAgo" };
}

export interface StatementCycle {
    closedOn: string;
    dueOn: string;
    nextCloseOn: string;
}

const pad = (value: number) => String(value).padStart(2, "0");

/** The day in that month, or its last day when the month is shorter. `month` may run past 0 to 11. */
function onDay(year: number, month: number, day: number) {
    const first = new Date(Date.UTC(year, month, 1));
    const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
    return `${first.getUTCFullYear()}-${pad(first.getUTCMonth() + 1)}-${pad(Math.min(day, last))}`;
}

const yearMonth = (day: string) => [Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1] as const;

export function statementCycle(statementDay: number, paymentDay: number, today: string): StatementCycle {
    const [year, month] = yearMonth(today);
    const thisMonth = onDay(year, month, statementDay);
    const closedOn = thisMonth < today ? thisMonth : onDay(year, month - 1, statementDay);
    const [closeYear, closeMonth] = yearMonth(closedOn);
    const sameMonth = onDay(closeYear, closeMonth, paymentDay);
    return {
        closedOn,
        dueOn: sameMonth > closedOn ? sameMonth : onDay(closeYear, closeMonth + 1, paymentDay),
        nextCloseOn: onDay(closeYear, closeMonth + 1, statementDay),
    };
}

export interface OpenCycle {
    /** The close that opened the cycle being spent now. */
    closedOn: string;
    closesOn: string;
    dueOn: string;
    /** Where today sits between the open and the next close, 0 to 1. */
    progress: number;
    /** Where the next close sits between the open and the payment due, 0 to 1. */
    closeAt: number;
}

/** The cycle in flight: opened at the last close, closes next, paid after that. */
export function openCycle(statementDay: number, paymentDay: number, today: string): OpenCycle {
    const { closedOn, nextCloseOn } = statementCycle(statementDay, paymentDay, today);
    // Reading the day after the next close names the payment that close will ask for.
    const { dueOn } = statementCycle(statementDay, paymentDay, addDays(nextCloseOn, 1));
    const cycleDays = Math.max(1, daysBetween(closedOn, nextCloseOn));
    const spanDays = Math.max(cycleDays, daysBetween(closedOn, dueOn));
    return {
        closedOn,
        closesOn: nextCloseOn,
        dueOn,
        progress: Math.min(1, Math.max(0, daysBetween(closedOn, today) / cycleDays)),
        closeAt: cycleDays / spanDays,
    };
}

export interface CardStatement {
    cycle: StatementCycle;
    /** Null when the card opened after the last close. */
    due: number | null;
    overdue: boolean;
    /** Charged since the last close, stated positive. */
    since: number;
}

/** What the last statement asks for: the debt at the close, less what came in since and installments billed later. */
/** A plan with no purchase day stays whole in the statement, matching `billedLater` below, so none of it is apart. */
export const billedApart = (
    plan: Pick<PlanRow, "purchaseDay" | "rows">,
    { closedOn, dueOn }: Pick<StatementCycle, "closedOn" | "dueOn">
) => plan.rows.filter((each) => plan.purchaseDay !== null && (plan.purchaseDay > closedOn || each.day > dueOn));

export function cardStatement(
    row: Pick<AccountRow, "currency" | "openedDay" | "paymentDay" | "statementDay">,
    { flows, start }: { flows: readonly Pick<AccountFlow, "day" | "value">[]; start: number },
    today: string,
    plans: readonly Pick<PlanRow, "purchaseDay" | "rows">[]
): CardStatement | null {
    if (row.statementDay === null || row.paymentDay === null) {
        return null;
    }
    const cycle = statementCycle(row.statementDay, row.paymentDay, today);
    const decimals = decimalsFor(row.currency);
    let atClose = start;
    let inSince = 0;
    let since = 0;
    for (const flow of flows) {
        if (flow.day <= cycle.closedOn) {
            atClose += flow.value;
        } else if (flow.value > 0) {
            inSince += flow.value;
        } else {
            since -= flow.value;
        }
    }
    const billedLater = plans
        .filter((plan) => plan.purchaseDay !== null && plan.purchaseDay <= cycle.closedOn)
        .flatMap((plan) => plan.rows)
        .reduce((sum, each) => sum + (each.day > cycle.dueOn ? each.remaining : 0), 0);
    const due =
        row.openedDay > cycle.closedOn
            ? null
            : roundMoney(Math.max(0, -atClose - billedLater - inSince), decimals) || 0;
    return {
        cycle,
        due,
        overdue: due !== null && due > 0 && cycle.dueOn < today,
        since: roundMoney(since, decimals),
    };
}

export function statementOf(
    ledger: Ledger,
    row: Pick<AccountRow, "currency" | "id" | "openedDay" | "paymentDay" | "statementDay">
) {
    if (row.statementDay === null || row.paymentDay === null) {
        return null;
    }
    const { closedOn } = statementCycle(row.statementDay, row.paymentDay, ledger.today);
    return cardStatement(
        row,
        {
            flows: flowsOf(ledger, row.id).filter((flow) => flow.day > closedOn),
            start: ownBalanceAt(ledger, row.id, endOfDay(ledger, closedOn)),
        },
        ledger.today,
        plansOn(ledger, row.id)
    );
}

export interface CardPayAmounts {
    full: number;
    /** What the last statement asks for; null when the card has none yet. */
    statement: number | null;
}

export function cardPayAmounts(
    ledger: Ledger,
    row: Pick<AccountRow, "balance" | "currency" | "id" | "openedDay" | "paymentDay" | "statementDay">
): CardPayAmounts {
    return {
        full: roundMoney(Math.max(0, -row.balance), decimalsFor(row.currency)),
        statement: statementOf(ledger, row)?.due ?? null,
    };
}

export interface PeriodFlows {
    cameIn: number;
    entriesIn: number;
    entriesOut: number;
    moved: number;
    transfers: number;
    wentOut: number;
}

export function periodFlows(flows: readonly AccountFlow[], from: string, to: string, currency: string): PeriodFlows {
    const totals = { cameIn: 0, entriesIn: 0, entriesOut: 0, moved: 0, transfers: 0, wentOut: 0 };
    for (const flow of flows) {
        if (flow.day < from || flow.day > to) {
            continue;
        }
        if (flow.leg !== "flow") {
            totals.moved += flow.value;
            totals.transfers += 1;
        } else if (flow.value >= 0) {
            totals.cameIn += flow.value;
            totals.entriesIn += 1;
        } else {
            totals.wentOut -= flow.value;
            totals.entriesOut += 1;
        }
    }
    const decimals = decimalsFor(currency);
    return {
        ...totals,
        cameIn: roundMoney(totals.cameIn, decimals),
        moved: roundMoney(totals.moved, decimals),
        wentOut: roundMoney(totals.wentOut, decimals),
    };
}

const flowsMemo = new WeakMap<Ledger, Map<string, AccountFlow[]>>();

export function flowsOf(ledger: Ledger, accountId: string) {
    const memo = flowsMemo.get(ledger) ?? new Map<string, AccountFlow[]>();
    flowsMemo.set(ledger, memo);
    const kept = memo.get(accountId);
    if (kept) {
        return kept;
    }
    const flows = accountFlows(ledger, accountId);
    memo.set(accountId, flows);
    return flows;
}

export interface PlanRow {
    accountId: string;
    count: number;
    currency: string;
    each: number;
    /** Share of the schedule already paid, 0 to 1. */
    fraction: number;
    id: string;
    left: number;
    name: string;
    paidCount: number;
    /** Null when the purchase was deleted on its own: native then keeps it out of statements. */
    purchaseDay: string | null;
    rows: readonly { day: string; remaining: number; sequence: number }[];
}

const plansMemo = new WeakMap<Ledger, PlanRow[]>();

/** Every live plan with what is left, in native's reading: only transfers still arriving on its account pay it. */
export function planRows(ledger: Ledger): PlanRow[] {
    const kept = plansMemo.get(ledger);
    if (kept) {
        return kept;
    }
    const {
        accounts,
        installmentAllocations,
        installmentPlans,
        installments,
        outsidePayments,
        transactions,
        transfers,
    } = ledger.books;
    const dayOf = (at: number) => isoDay(at, ledger.offsetAt(at));
    const allocated = effectiveAllocations({
        accounts,
        installmentAllocations,
        installmentPlans,
        transfers,
    }).paidByPlan;
    const plans = installmentPlans.flatMap((plan): PlanRow[] => {
        const account = accounts.find((row) => row.localId === plan.accountId && row.deletedAt === null);
        if (plan.deletedAt !== null || !account) {
            return [];
        }
        const rows = installments
            .filter((row) => row.deletedAt === null && row.planId === plan.localId)
            .map((row) => ({
                amount: row.amount,
                dueDate: new Date(row.dueDate),
                fee: transactions
                    .filter(
                        (each) =>
                            each.deletedAt === null &&
                            each.installmentId === row.localId &&
                            !each.income &&
                            each.accountId === plan.accountId &&
                            each.currency === account.currency
                    )
                    .reduce((sum, each) => sum + each.amount, 0),
                sequence: row.sequence,
            }));
        const moved = transfers
            .filter(
                (row) =>
                    row.deletedAt === null &&
                    row.installmentPlanId === plan.localId &&
                    row.toAccountId === plan.accountId
            )
            .reduce((sum, row) => sum + row.toAmount, 0);
        const paid =
            outsidePayments
                .filter((row) => row.deletedAt === null && row.planId === plan.localId)
                .reduce((sum, row) => sum + row.amount, moved) + (allocated.get(plan.localId) ?? 0);
        const standing = planStanding(rows, paid, new Date(ledger.now), account.currency);
        const purchase = transactions.find((row) => row.localId === plan.transactionId && row.deletedAt === null);
        return [
            {
                accountId: plan.accountId,
                count: standing.installmentsTotal,
                currency: account.currency,
                each: rows.find((row) => row.sequence === 1)?.amount ?? 0,
                fraction: standing.scheduled > 0 ? Math.min(1, standing.paid / standing.scheduled) : 0,
                id: plan.localId,
                left: standing.remaining,
                name: purchase?.note.trim() ?? "",
                paidCount: standing.installmentsPaid,
                purchaseDay: purchase ? dayOf(purchase.date) : null,
                rows: standing.rows.map((each) => ({
                    day: dayOf(each.row.dueDate.getTime()),
                    remaining: each.remaining,
                    sequence: each.row.sequence,
                })),
            },
        ];
    });
    plansMemo.set(ledger, plans);
    return plans;
}

export const plansOn = (ledger: Ledger, accountId: string) =>
    planRows(ledger).filter((plan) => plan.accountId === accountId);

export const TRANSFER_ROWS = 7;

export function accountsCovered(ledger: Ledger) {
    const { opening } = ledger;
    if (opening === null) {
        return true;
    }
    const reaches = (day: string) => endOfDay(ledger, day) + 1 >= opening.cutoff;
    const open = openAccounts(ledger.books);
    const openIds = new Set(open.map((row) => row.localId));
    const bought = new Map(ledger.books.transactions.map((row) => [row.localId, row]));
    const [oldestWorth] = rangeDays(ledger, "year");
    return (
        (oldestWorth === undefined || reaches(oldestWorth)) &&
        open.every(
            (row) =>
                row.statementDay == null ||
                row.paymentDay == null ||
                reaches(statementCycle(row.statementDay, row.paymentDay, ledger.today).closedOn)
        ) &&
        ledger.books.installmentPlans.every((plan) => {
            const purchase = bought.get(plan.transactionId);
            return (
                plan.deletedAt !== null ||
                !openIds.has(plan.accountId) ||
                (purchase !== undefined && purchase.deletedAt === null && purchase.date >= opening.cutoff)
            );
        }) &&
        ledger.transfers.length >= TRANSFER_ROWS
    );
}

export type UpcomingSource =
    | { accountName: string; kind: "statement" }
    | { count: number; kind: "installment"; name: string; sequence: number }
    | { charge: Overview["upcoming"]["charges"][number]; kind: "charge" };

export interface UpcomingRow {
    /** What the row shows, in `currency`. */
    amount: number;
    currency: string;
    day: string;
    id: string;
    income: boolean;
    source: UpcomingSource;
    /** In the main currency; null when no rate covers it. */
    value: number | null;
}

/**
 * Recurring charges, card payments and installments due by `through`, soonest first; a missed one stays listed.
 * The list skips installments of a card with a statement, and a card's own view skips those its payment bills.
 */
export function upcomingRows(ledger: Ledger, overview: Overview, through: string, accountId?: string): UpcomingRow[] {
    const open = accountRows(ledger, overview);
    const cards = open.filter((row) => row.kind === "liability" && (!accountId || row.id === accountId));
    const openIds = new Set(open.map((row) => row.id));
    const statements = cards.flatMap((row): UpcomingRow[] => {
        const statement = statementOf(ledger, row);
        if (!statement?.due || statement.cycle.dueOn > through) {
            return [];
        }
        const main = inMain(ledger, statement.due, row.currency);
        return [
            {
                amount: statement.due,
                currency: row.currency,
                day: statement.cycle.dueOn,
                id: `statement-${row.id}`,
                income: false,
                source: { accountName: row.name, kind: "statement" },
                value: main.exact ? main.value : null,
            },
        ];
    });
    const withStatement = new Set(cards.filter((row) => row.statementDay !== null).map((row) => row.id));
    const [card] = cards;
    const cycle =
        accountId && card?.statementDay != null && card.paymentDay != null
            ? statementCycle(card.statementDay, card.paymentDay, ledger.today)
            : null;
    const installments = planRows(ledger)
        .filter(
            (plan) =>
                openIds.has(plan.accountId) &&
                (accountId ? plan.accountId === accountId : !withStatement.has(plan.accountId))
        )
        .flatMap((plan) =>
            (cycle ? billedApart(plan, cycle) : plan.rows)
                .filter((each) => each.remaining > 0 && each.day <= through)
                .map((each): UpcomingRow => {
                    const main = inMain(ledger, each.remaining, plan.currency);
                    return {
                        amount: each.remaining,
                        currency: plan.currency,
                        day: each.day,
                        id: `installment-${plan.id}-${each.sequence}`,
                        income: false,
                        source: { count: plan.count, kind: "installment", name: plan.name, sequence: each.sequence },
                        value: main.exact ? main.value : null,
                    };
                })
        );
    const { charges, currency } = overview.upcoming;
    const scheduled = charges
        .filter((charge) => charge.nextCharge <= through && (!accountId || charge.accountId === accountId))
        .map((charge): UpcomingRow => {
            const same = charge.currency === currency;
            return {
                amount: charge.valued ?? charge.amount,
                currency: charge.valued === null ? charge.currency : currency,
                day: charge.nextCharge,
                id: charge.id,
                income: charge.kind === "income",
                source: { charge, kind: "charge" },
                value: charge.valued ?? (same ? charge.amount : null),
            };
        });
    return [...statements, ...installments, ...scheduled].toSorted((a, b) => a.day.localeCompare(b.day));
}

export interface GoalRow {
    exact: boolean;
    /** 0 to 1. */
    fraction: number;
    id: string;
    name: string;
    saved: number;
    target: number;
}

/** A goal is held in its account, its target frozen at the rate of its creation. Payoff plans are not goals. */
export function goalRows(ledger: Ledger, rows: readonly AccountRow[]): GoalRow[] {
    const held = new Map(rows.map((row) => [row.id, row]));
    return ledger.books.savingsGoals
        .toSorted((a, b) => a.sortOrder - b.sortOrder)
        .flatMap((goal): GoalRow[] => {
            const account = held.get(goal.accountId);
            if (goal.deletedAt !== null || goal.targetAmount === 0 || !account) {
                return [];
            }
            const converted =
                goal.currency !== ledger.currency && goal.targetAmountUsd !== null
                    ? convertUsdSum(
                          goal.targetAmountUsd,
                          utcDateString(goal.dateCreated),
                          ledger.currency,
                          ledger.rates
                      )
                    : null;
            const same = goal.currency === ledger.currency;
            const target = same ? goal.targetAmount : (converted ?? goal.targetAmount);
            const saved = Math.max(0, account.value);
            return [
                {
                    exact: account.exact && (same || converted !== null),
                    fraction: target > 0 ? Math.min(1, saved / target) : 0,
                    id: goal.localId,
                    name: goal.name,
                    saved,
                    target,
                },
            ];
        });
}

/** An amount in another currency restated at today's rate, flagged when no rate covers today. */
export function inMain(ledger: Ledger, amount: number, currency: string) {
    const restated = restate(amount, currency, ledger.currency, utcDateString(ledger.now), ledger.rates);
    return { exact: restated.exact, value: roundMoney(restated.value, decimalsFor(ledger.currency)) };
}

export interface CreditLine {
    available: number;
    exact: boolean;
    limit: number;
}

/** Cards without a limit add nothing; an overdrawn line reads as zero available, not negative. */
export function creditLine(ledger: Ledger, cards: readonly AccountRow[]): CreditLine | null {
    const limited = cards.filter((row) => row.creditLimit !== null);
    if (limited.length === 0) {
        return null;
    }
    let available = 0;
    let limit = 0;
    let exact = true;
    for (const row of limited) {
        const line = row.creditLimit ?? 0;
        const free = inMain(ledger, Math.max(0, line + row.balance), row.currency);
        const whole = inMain(ledger, line, row.currency);
        available += free.value;
        limit += whole.value;
        exact &&= free.exact && whole.exact;
    }
    const decimals = decimalsFor(ledger.currency);
    return { available: roundMoney(available, decimals), exact, limit: roundMoney(limit, decimals) };
}

/** Balances in each account's own currency at the start of `from` and now, for the period column. */
export function changeSince(ledger: Ledger, from: string) {
    const [start, now] = netWorthPoints(ledger, { accounts: [] }, [startOfDay(ledger, from) - 1, ledger.now]);
    const before = new Map(start?.accounts.map((each) => [each.id, each.own]));
    return new Map(
        now?.accounts.map((each) => {
            const currency = ledger.accounts.get(each.id)?.currency ?? ledger.currency;
            return [each.id, roundMoney(each.own - (before.get(each.id) ?? 0), decimalsFor(currency))];
        })
    );
}

/** Daily balances in each account's own currency over the last `days`, oldest first. */
export function recentBalances(ledger: Ledger, days: number) {
    const instants = Array.from({ length: days + 1 }, (_, index) =>
        Math.min(ledger.now, endOfDay(ledger, addDays(ledger.today, index - days)))
    );
    const points = netWorthPoints(ledger, { accounts: [] }, instants);
    const lines = new Map<string, number[]>();
    for (const point of points) {
        for (const each of point.accounts) {
            const line = lines.get(each.id);
            if (line) {
                line.push(each.own);
            } else {
                lines.set(each.id, [each.own]);
            }
        }
    }
    return lines;
}

export type WorthRange = "all" | "month" | "quarter" | "sixMonths" | "year";

const MONTHS_IN: Record<"sixMonths" | "year", number> = { sixMonths: 6, year: 12 };
const MONTH_DAYS = 30;
const QUARTER_WEEKS = 13;
const WEEK = 7;

const monthEnd = (today: string, back: number) => {
    const [year, month] = yearMonth(today);
    const last = new Date(Date.UTC(year, month - back + 1, 0));
    return last.toISOString().slice(0, 10);
};

export const monthsBetween = (from: string, to: string) => {
    const [fromYear, fromMonth] = yearMonth(from);
    const [toYear, toMonth] = yearMonth(to);
    return (toYear - fromYear) * 12 + toMonth - fromMonth;
};

/** The days a range samples, oldest first; monthly ranges end each month and finish on today. */
export function rangeDays(ledger: Ledger, range: WorthRange) {
    if (range === "month") {
        return Array.from({ length: MONTH_DAYS + 1 }, (_, index) => addDays(ledger.today, index - MONTH_DAYS));
    }
    if (range === "quarter") {
        return Array.from({ length: QUARTER_WEEKS + 1 }, (_, index) =>
            addDays(ledger.today, (index - QUARTER_WEEKS) * WEEK)
        );
    }
    const [opened] = openAccounts(ledger.books)
        .map((row) => openedOn(ledger, row))
        .toSorted();
    const months =
        range === "all" ? Math.max(1, monthsBetween(opened ?? ledger.today, ledger.today)) + 1 : MONTHS_IN[range];
    return Array.from({ length: months }, (_, index) =>
        index === months - 1 ? ledger.today : monthEnd(ledger.today, months - 1 - index)
    );
}

/** Net worth, what is owned and what is owed at the end of each day, in the main currency. */
export function worthSeries(ledger: Ledger, days: readonly string[]) {
    const points = netWorthPoints(
        ledger,
        { accounts: [] },
        days.map((day) => Math.min(ledger.now, endOfDay(ledger, day)))
    );
    return points.map((point, index) => ({ ...point, day: days[index] ?? ledger.today }));
}

export const monthStart = (today: string) => `${today.slice(0, 8)}01`;

export interface CurrencyShare {
    code: string;
    exact: boolean;
    value: number;
}

/** What each currency adds to net worth, largest first; a card's debt pulls its currency down. */
export function byCurrency(ledger: Ledger, rows: readonly AccountRow[]): CurrencyShare[] {
    const totals = new Map<string, CurrencyShare>();
    for (const row of rows) {
        const kept = totals.get(row.currency) ?? { code: row.currency, exact: true, value: 0 };
        totals.set(row.currency, {
            ...kept,
            exact: kept.exact && row.exact,
            value: kept.value + row.value,
        });
    }
    const decimals = decimalsFor(ledger.currency);
    return [...totals.values()]
        .map((share) => ({ ...share, value: roundMoney(share.value, decimals) }))
        .toSorted((a, b) => b.value - a.value);
}

const FLIP_BELOW = 0.01;

export interface Rate {
    exact: boolean;
    from: string;
    rate: number;
    to: string;
}

/** Today's rate for each foreign currency, quoted the way that keeps four decimals meaningful. */
export function ratesFor(ledger: Ledger, codes: readonly string[]): Rate[] {
    return [...new Set(codes)]
        .filter((code) => code !== ledger.currency)
        .map((code) => {
            const { exact, value } = restate(1, code, ledger.currency, utcDateString(ledger.now), ledger.rates);
            return value > 0 && value < FLIP_BELOW
                ? { exact, from: ledger.currency, rate: 1 / value, to: code }
                : { exact, from: code, rate: value, to: ledger.currency };
        });
}

/** Daily or monthly balances of one account in its own currency, aligned with `days`. */
export function accountSeries(ledger: Ledger, accountId: string, days: readonly string[]) {
    return worthSeries(ledger, days).map((point) => ({
        day: point.day,
        value: point.accounts.find((each) => each.id === accountId)?.own ?? 0,
    }));
}

export type EntryKind = "entry" | "inbound" | "outbound";

export interface AccountEntry {
    adjustment: boolean;
    outside: boolean;
    at: number;
    categoryId: string | null;
    day: string;
    id: string;
    imageKey: string | null;
    kind: EntryKind;
    /** Signed, in the main currency as booked; null for an outside payment, which keeps no booked rate. */
    main: number | null;
    /** The other account of a transfer. */
    other: string | null;
    /** The ledger row behind this leg; `id` alone is not one, since a transfer has two legs. */
    rowId: string;
    title: string;
    /** Signed, in the account's currency. */
    value: number;
}

const receivedMemo = new WeakMap<Ledger, Map<string, number>>();

/** What each transfer booked on arrival, in the main currency; `LedgerTransfer.amount` is the sent leg. */
function receivedOf(ledger: Ledger) {
    const kept = receivedMemo.get(ledger);
    if (kept) {
        return kept;
    }
    const rows = ledger.books.transfers.filter((row) => row.deletedAt === null);
    const values = valueDatedRowsIn(
        rows.map((row) => ({
            amount: row.toAmount,
            amountUsd: row.toAmountUsd,
            currency: row.toCurrency,
            date: new Date(row.date),
        })),
        ledger.currency,
        ledger.rates
    );
    const received = new Map(rows.map((row, index) => [row.localId, values[index] ?? 0]));
    receivedMemo.set(ledger, received);
    return received;
}

const lookupsMemo = new WeakMap<Ledger, ReturnType<typeof lookupsOf>>();

function lookupsOf(ledger: Ledger) {
    return {
        adjustments: new Set(
            ledger.books.outsideMoves.flatMap((row) => (row.adjustment === true ? [row.localId] : []))
        ),
        images: new Map(ledger.books.transactions.map((row) => [row.localId, row.imageKey])),
        outside: new Set([...ledger.books.outsideMoves, ...ledger.books.outsidePayments].map((row) => row.localId)),
        rows: new Map(ledger.rows.map((row) => [row.id, row])),
        transfers: new Map(ledger.transfers.map((transfer) => [transfer.id, transfer])),
    };
}

const entriesMemo = new WeakMap<Ledger, Map<string, AccountEntry[]>>();

// Compiled callers can't give this its own cache slot (it shares a scope with menus and range tabs), so a
// ledger keeps its answers: reopening a row menu or switching the chart range must not rescan every row.
/** What moved this account between two days, newest first; transfers name the other side. */
export function accountEntries(ledger: Ledger, accountId: string, from: string, to: string): AccountEntry[] {
    const key = `${accountId}|${from}|${to}`;
    const known = entriesMemo.get(ledger) ?? new Map<string, AccountEntry[]>();
    entriesMemo.set(ledger, known);
    const kept = known.get(key);
    if (kept) {
        return kept;
    }
    const entries = scanEntries(ledger, accountId, from, to);
    known.set(key, entries);
    return entries;
}

function scanEntries(ledger: Ledger, accountId: string, from: string, to: string): AccountEntry[] {
    const lookups = lookupsMemo.get(ledger) ?? lookupsOf(ledger);
    lookupsMemo.set(ledger, lookups);
    const { adjustments, images, outside, rows, transfers } = lookups;
    return flowsOf(ledger, accountId)
        .filter((flow) => flow.day >= from && flow.day <= to)
        .map((flow): AccountEntry => {
            const row = rows.get(flow.id);
            const transfer = transfers.get(flow.id);
            const booked = row?.amount ?? (flow.leg === "inbound" ? receivedOf(ledger).get(flow.id) : transfer?.amount);
            let other: string | null = null;
            if (transfer) {
                other = flow.leg === "outbound" ? transfer.toId : transfer.fromId;
            }
            return {
                adjustment: adjustments.has(flow.id),
                at: flow.at,
                categoryId: row?.topId ?? null,
                day: flow.day,
                id: `${flow.leg}-${flow.id}`,
                imageKey: images.get(flow.id) ?? null,
                kind: flow.leg === "flow" ? "entry" : flow.leg,
                main:
                    booked === undefined
                        ? null
                        : roundMoney(Math.sign(flow.value) * Math.abs(booked), decimalsFor(ledger.currency)),
                other,
                outside: outside.has(flow.id),
                rowId: flow.id,
                title: row?.note ?? "",
                value: flow.value,
            };
        })
        .toSorted((a, b) => b.at - a.at);
}

export interface CategoryShare {
    color: string;
    id: string;
    name: string;
    value: number;
}

export function spentByCategory(ledger: Ledger, accountId: string, from: string, to: string): CategoryShare[] {
    const rows = new Map(ledger.rows.map((row) => [row.id, row]));
    const partsOf = Map.groupBy(ledger.parts, (part) => part.id);
    const totals = new Map<string, number>();
    for (const flow of flowsOf(ledger, accountId)) {
        const row = rows.get(flow.id);
        if (flow.leg === "flow" && row && !row.income && row.feeFor === null && flow.day >= from && flow.day <= to) {
            const parts = (partsOf.get(row.id) ?? []).map((part) => ({
                amount: part.original,
                categoryId: part.topId,
            }));
            for (const { amount, categoryId } of allocationsFor(
                { amount: -flow.value, categoryId: row.topId },
                parts
            )) {
                const id = categoryId ?? UNCATEGORIZED_ID;
                totals.set(id, (totals.get(id) ?? 0) + amount);
            }
        }
    }
    const decimals = decimalsFor(ledger.accounts.get(accountId)?.currency ?? ledger.currency);
    return [...totals]
        .flatMap(([id, value]) => {
            const category = ledger.categories.get(id);
            return category && value > 0 ? [{ ...category, value: roundMoney(value, decimals) }] : [];
        })
        .toSorted((a, b) => b.value - a.value);
}

/** The one account every transfer in the list went to or came from, or null when they differ. */
export function onlyCounterpart(entries: readonly Pick<AccountEntry, "kind" | "other">[]) {
    const moves = entries.filter((entry) => entry.kind !== "entry");
    const [first] = moves;
    const same = first && moves.every((entry) => entry.other === first.other && entry.kind === first.kind);
    return same && first.other ? { id: first.other, outbound: first.kind === "outbound" } : null;
}

const CHART_STEPS = 3;
const WIDEST = 20;
const NICE = [1, 2, 4, 5, 10, WIDEST];

/** Three even steps that hug the data, so a small change still reads as a slope. */
export function niceDomain(values: readonly number[]): [number, number] {
    const low = Math.min(...values);
    const high = Math.max(...values);
    const raw = (high - low || Math.abs(high) || 1) / CHART_STEPS;
    const power = 10 ** Math.floor(Math.log10(raw));
    const step = NICE.map((each) => each * power).find(
        (each) => each >= raw && Math.floor(low / each) * each + each * CHART_STEPS >= high
    );
    const size = step ?? WIDEST * power;
    const bottom = Math.floor(low / size) * size;
    return [bottom, bottom + size * CHART_STEPS];
}

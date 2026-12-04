import { isUsdValued } from "@outlayr/money/currency";
import { isoDay } from "@outlayr/money/ledger-zone";

import { nearestPaletteColor, outlayrIconFor, suggestAccountKind } from "./matching";
import type {
    SourceAccount,
    ImportAnalysis,
    BalanceGap,
    SourceEntry,
    ImportSnapshot,
    TransferPair,
    OutlayrLedgerState,
} from "./types";

export interface Face {
    amount: number;
    currency: string;
}

// Outlayr values a foreign entry on a non-USD account at that day's market rate, which drifts from what the source
// booked, so the entry comes over at the amount the account was actually charged.
export function bookedFace(entry: SourceEntry, accountCurrency: string | undefined): Face {
    if (
        accountCurrency != null &&
        !isUsdValued(accountCurrency) &&
        entry.currency !== accountCurrency &&
        entry.accountAmount != null &&
        entry.accountAmount > 0
    ) {
        return { amount: entry.accountAmount, currency: accountCurrency };
    }
    return { amount: entry.amount, currency: entry.currency };
}

export function localDay(epochMs: number): string {
    const date = new Date(epochMs);
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${date.getFullYear()}-${month}-${day}`;
}

export function ledgerMatchKey(day: string, amount: number, currency: string, income: boolean): string {
    const rounded = (Math.round(amount * 100) / 100).toFixed(2);
    return `${day}|${rounded}|${currency.trim().toUpperCase()}|${income ? "in" : "out"}`;
}

/**
 * Each Outlayr entry vouches for one source entry in its own account pool: a landed account only vouches for source
 * entries landing there, a new or accountless source entry only for unlanded accounts, and a skipped account never
 * matches. Fewer vouchers than candidates across source accounts skips none: drop a duplicate, not an entry.
 */
export function matchedEntryUids(
    snapshot: ImportSnapshot,
    ledger: OutlayrLedgerState,
    fromDay: string,
    targets: ReadonlyMap<string, string | null>
): Set<string> {
    const unclaimed = "";
    const claimed = new Set<string>();
    for (const accountId of targets.values()) {
        if (accountId !== null) {
            claimed.add(accountId);
        }
    }
    const held = new Map<string, Map<string, number>>();
    for (const entry of ledger.entries) {
        const day = isoDay(entry.date, ledger.offsetAt(entry.date));
        if (day < fromDay) {
            continue;
        }
        const pool = entry.accountId !== null && claimed.has(entry.accountId) ? entry.accountId : unclaimed;
        const key = ledgerMatchKey(day, entry.amount, entry.currency, entry.income);
        const counts = held.get(pool) ?? new Map<string, number>();
        counts.set(key, (counts.get(key) ?? 0) + 1);
        held.set(pool, counts);
    }
    const candidates = new Map<string, Map<string, SourceEntry[]>>();
    const accountCurrency = new Map(snapshot.accounts.map((account) => [account.uid, account.currency]));
    for (const entry of snapshot.entries) {
        if (entry.accountUid !== null && !targets.has(entry.accountUid)) {
            continue;
        }
        const pool = entry.accountUid === null ? unclaimed : (targets.get(entry.accountUid) ?? unclaimed);
        const face = bookedFace(entry, accountCurrency.get(entry.accountUid ?? ""));
        const key = ledgerMatchKey(entry.day, face.amount, face.currency, entry.income);
        if (entry.day < fromDay || !held.get(pool)?.has(key)) {
            continue;
        }
        const pooled = candidates.get(pool) ?? new Map<string, SourceEntry[]>();
        const list = pooled.get(key);
        if (list == null) {
            pooled.set(key, [entry]);
        } else {
            list.push(entry);
        }
        candidates.set(pool, pooled);
    }
    const matched = new Set<string>();
    for (const [pool, pooled] of candidates) {
        const counts = held.get(pool);
        for (const [key, entries] of pooled) {
            const count = counts?.get(key) ?? 0;
            const oneAccount = new Set(entries.map((entry) => entry.accountUid)).size === 1;
            if (count >= entries.length || oneAccount) {
                for (const entry of entries.slice(0, count)) {
                    matched.add(entry.uid);
                }
            }
        }
    }
    return matched;
}

function byPosition(left: { position: number; title: string }, right: { position: number; title: string }): number {
    if (left.position !== right.position) {
        return left.position - right.position;
    }
    if (left.title < right.title) {
        return -1;
    }
    if (left.title > right.title) {
        return 1;
    }
    return 0;
}

function accountGroup(account: SourceAccount): "open" | "hidden" | "deleted" {
    if (account.removed) {
        return "deleted";
    }
    if (account.hidden) {
        return "hidden";
    }
    return "open";
}

function cents(amount: number): number {
    return Math.round(amount * 100);
}

function pairEntries(snapshot: ImportSnapshot, accounts: ReadonlyMap<string, SourceAccount>): TransferPair[] {
    const groups = new Map<string, SourceEntry[]>();
    for (const entry of snapshot.entries) {
        if (entry.categoryUid != null || entry.note.trim() !== "" || entry.defaultAmount == null) {
            continue;
        }
        const account = entry.accountUid == null ? undefined : accounts.get(entry.accountUid);
        if (account == null || account.removed) {
            continue;
        }
        const key = `${entry.day}|${cents(entry.defaultAmount)}`;
        const list = groups.get(key);
        if (list == null) {
            groups.set(key, [entry]);
        } else {
            list.push(entry);
        }
    }
    const pairs: TransferPair[] = [];
    for (const group of groups.values()) {
        const expenses = group.filter((entry) => !entry.income).sort(byUid);
        const incomes = group.filter((entry) => entry.income).sort(byUid);
        const matched = maximumMatch(expenses, incomes);
        for (const expense of expenses) {
            const income = matched.get(expense.uid);
            if (income?.accountUid == null || expense.accountUid == null || expense.defaultAmount == null) {
                continue;
            }
            pairs.push({
                amount: expense.defaultAmount,
                currency: snapshot.defaultCurrency,
                day: expense.day,
                fromAccountUid: expense.accountUid,
                inUid: income.uid,
                outUid: expense.uid,
                toAccountUid: income.accountUid,
            });
        }
    }
    return pairs.sort(comparePairs);
}

function comparePairs(left: TransferPair, right: TransferPair): number {
    if (left.day < right.day) {
        return -1;
    }
    if (left.day > right.day) {
        return 1;
    }
    return byUid(left, right);
}

function byUid(left: { uid?: string; outUid?: string }, right: { uid?: string; outUid?: string }): number {
    const leftUid = left.uid ?? left.outUid ?? "";
    const rightUid = right.uid ?? right.outUid ?? "";
    if (leftUid < rightUid) {
        return -1;
    }
    if (leftUid > rightUid) {
        return 1;
    }
    return 0;
}

function maximumMatch(expenses: readonly SourceEntry[], incomes: readonly SourceEntry[]): Map<string, SourceEntry> {
    const edges = expenses.map((expense) => {
        const indexes: number[] = [];
        for (let index = 0; index < incomes.length; index += 1) {
            if (incomes[index]?.accountUid !== expense.accountUid) {
                indexes.push(index);
            }
        }
        return indexes;
    });
    const incomeMatch = Array.from({ length: incomes.length }, () => -1);
    const visit = (expenseIndex: number, seen: boolean[]): boolean => {
        const neighbors = edges[expenseIndex] ?? [];
        for (const incomeIndex of neighbors) {
            if (seen[incomeIndex]) {
                continue;
            }
            seen[incomeIndex] = true;
            const previous = incomeMatch[incomeIndex] ?? -1;
            if (previous === -1 || visit(previous, seen)) {
                incomeMatch[incomeIndex] = expenseIndex;
                return true;
            }
        }
        return false;
    };
    for (let index = 0; index < expenses.length; index += 1) {
        visit(
            index,
            Array.from({ length: incomes.length }, () => false)
        );
    }
    const matched = new Map<string, SourceEntry>();
    for (let index = 0; index < incomes.length; index += 1) {
        const expenseIndex = incomeMatch[index] ?? -1;
        const expense = expenses[expenseIndex];
        const income = incomes[index];
        if (expenseIndex >= 0 && expense != null && income != null) {
            matched.set(expense.uid, income);
        }
    }
    return matched;
}

function movementCents(snapshot: ImportSnapshot, account: SourceAccount): number {
    let computedCents = cents(account.openingBalance ?? 0);
    for (const entry of snapshot.entries) {
        if (entry.accountUid !== account.uid) {
            continue;
        }
        const face = entry.accountAmount ?? (entry.currency === account.currency ? entry.amount : null);
        if (face == null) {
            continue;
        }
        computedCents += (entry.income ? 1 : -1) * cents(face);
    }
    for (const transfer of snapshot.transfers) {
        if (transfer.fromAccountUid === account.uid && transfer.fromCurrency === account.currency) {
            computedCents -= cents(transfer.fromAmount);
        }
        if (transfer.toAccountUid === account.uid && transfer.toCurrency === account.currency) {
            computedCents += cents(transfer.toAmount);
        }
    }
    return computedCents;
}

/** What an account's movements add up to, the figure a stated balance is compared against. */
export function accountMovementBalance(snapshot: ImportSnapshot, account: SourceAccount): number {
    return movementCents(snapshot, account) / 100;
}

export function balanceGaps(snapshot: ImportSnapshot): BalanceGap[] {
    const gaps: BalanceGap[] = [];
    for (const account of snapshot.accounts) {
        if (account.removed || account.storedBalance == null) {
            continue;
        }
        const computedCents = movementCents(snapshot, account);
        const storedCents = cents(account.storedBalance);
        if (Math.abs(storedCents - computedCents) > 0) {
            gaps.push({
                accountUid: account.uid,
                computed: computedCents / 100,
                currency: account.currency,
                stored: storedCents / 100,
            });
        }
    }
    return gaps;
}

export function analyzeSnapshot(snapshot: ImportSnapshot, ledger: OutlayrLedgerState): ImportAnalysis {
    const accounts = new Map(snapshot.accounts.map((account) => [account.uid, account]));
    // An entry whose category the source deleted lands with no category, so it counts as uncategorized.
    const liveCategories = new Set(
        snapshot.categories.filter((category) => !category.removed).map((category) => category.uid)
    );
    const entryCount = new Map<string, number>();
    const categoryCount = new Map<string, number>();
    const categoryTotal = new Map<string, number>();
    const years = new Map<number, number>();
    let expenseCount = 0;
    let incomeCount = 0;
    let orphanedEntryCount = 0;
    let uncategorizedExpense = 0;
    let uncategorizedIncome = 0;
    const days: string[] = [];

    for (const entry of snapshot.entries) {
        if (entry.income) {
            incomeCount += 1;
        } else {
            expenseCount += 1;
        }
        if (entry.day !== "") {
            days.push(entry.day);
            const year = Number(entry.day.slice(0, 4));
            years.set(year, (years.get(year) ?? 0) + 1);
        }
        if (entry.accountUid != null) {
            entryCount.set(entry.accountUid, (entryCount.get(entry.accountUid) ?? 0) + 1);
        }
        const account = entry.accountUid == null ? undefined : accounts.get(entry.accountUid);
        if (account == null || account.removed) {
            orphanedEntryCount += 1;
        }
        if (entry.categoryUid == null || !liveCategories.has(entry.categoryUid)) {
            if (entry.income) {
                uncategorizedIncome += 1;
            } else {
                uncategorizedExpense += 1;
            }
        }
        if (entry.categoryUid != null) {
            categoryCount.set(entry.categoryUid, (categoryCount.get(entry.categoryUid) ?? 0) + 1);
            categoryTotal.set(
                entry.categoryUid,
                (categoryTotal.get(entry.categoryUid) ?? 0) + (entry.defaultAmount ?? 0)
            );
        }
    }
    for (const transfer of snapshot.transfers) {
        if (transfer.day !== "") {
            days.push(transfer.day);
        }
    }

    const sortedDays = [...days].sort();
    const firstDay = sortedDays[0] ?? null;
    const lastDay = sortedDays.at(-1) ?? null;
    const currencies = new Set<string>();
    for (const account of snapshot.accounts) {
        currencies.add(account.currency);
    }
    for (const entry of snapshot.entries) {
        currencies.add(entry.currency);
    }
    for (const transfer of snapshot.transfers) {
        currencies.add(transfer.fromCurrency);
        currencies.add(transfer.toCurrency);
    }

    let overlap: ImportAnalysis["overlap"] = null;
    if (firstDay != null && lastDay != null) {
        const inside = ledger.entries
            .map((entry) => isoDay(entry.date, ledger.offsetAt(entry.date)))
            .filter((day) => day >= firstDay && day <= lastDay)
            .sort();
        const [outlayrFirstDay] = inside;
        if (outlayrFirstDay != null) {
            const mmEntries = snapshot.entries.filter((entry) => entry.day >= outlayrFirstDay).length;
            const outlayrEntries = ledger.entries.filter(
                (entry) => isoDay(entry.date, ledger.offsetAt(entry.date)) >= outlayrFirstDay
            ).length;
            overlap = {
                mmEntries,
                outlayrEntries,
                outlayrFirstDay,
            };
        }
    }

    return {
        accounts: [...snapshot.accounts].sort(byPosition).map((account) => ({
            balance: account.storedBalance,
            color: nearestPaletteColor(account.mmColor),
            currency: account.currency,
            entryCount: entryCount.get(account.uid) ?? 0,
            group: accountGroup(account),
            icon: outlayrIconFor(account.mmIcon),
            suggestedKind: suggestAccountKind(account.title, account.mmIcon, account.storedBalance),
            title: account.title,
            uid: account.uid,
        })),
        categories: snapshot.categories
            .filter((category) => !category.removed)
            .sort(byPosition)
            .map((category) => ({
                color: nearestPaletteColor(category.mmColor),
                entryCount: categoryCount.get(category.uid) ?? 0,
                icon: outlayrIconFor(category.mmIcon),
                income: category.income,
                limit: category.limit,
                title: category.title,
                total: categoryTotal.get(category.uid) ?? 0,
                uid: category.uid,
            })),
        currencies: [...currencies].sort(),
        entryCount: snapshot.entries.length,
        expenseCount,
        firstDay,
        incomeCount,
        lastDay,
        orphanedEntryCount,
        overlap,
        perYear: [...years.entries()]
            .sort((left, right) => left[0] - right[0])
            .map(([year, count]) => ({ count, year })),
        reminderCount: snapshot.reminderCount,
        removedAccountCount: snapshot.accounts.filter((account) => account.removed).length,
        removedEntryCount: snapshot.removedEntryCount,
        transferCount: snapshot.transfers.length,
        uncategorized: {
            expense: uncategorizedExpense,
            income: uncategorizedIncome,
            pairs: pairEntries(snapshot, accounts),
        },
        unreadRowCount: snapshot.unreadRowCount,
    };
}

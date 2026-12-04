import { deviceOffset } from "@outlayr/money/ledger-zone";
import { differs, oracleProperty, pass } from "@tanstack/oracles";
/**
 * Owns the plan an import writes: every kept source entry once with its booked amount, direction and day, each
 * recorded transfer once, and each new account opened on the source's stated balance. Limits are on each property.
 */
import * as fc from "fast-check";
import { describe } from "vite-plus/test";

import { analyzeSnapshot } from "./analysis";
import { defaultChoices } from "./defaults";
import { buildImportPlan, skipMatchCount } from "./plan";
import type {
    ImportChoices,
    ImportPlan,
    ImportSnapshot,
    OutlayrLedgerState,
    SourceAccount,
    SourceEntry,
    SourceTransfer,
} from "./types";

type StartKind = ImportChoices["start"]["kind"];

interface AccountSpec {
    title: number;
    currency: number;
    hasStored: boolean;
    stored: number;
    hasOpening: boolean;
    opening: number;
    hidden: boolean;
}

interface EntrySpec {
    account: number;
    orphanRoll: number;
    income: boolean;
    cents: number;
    day: number;
    skew: number;
    foreign: boolean;
    foreignCurrency: number;
    foreignCents: number;
    echo: boolean;
    note: string;
    withDefault: boolean;
}

interface TransferSpec {
    from: number;
    to: number;
    cents: number;
    otherCents: number;
    day: number;
}

interface ExtraSpec {
    day: number;
    cents: number;
    income: boolean;
    currency: number;
}

interface Spec {
    defaultCurrency: number;
    accounts: AccountSpec[];
    entries: EntrySpec[];
    transfers: TransferSpec[];
    extras: ExtraSpec[];
    start: StartKind;
    pairs: boolean;
}

const CURRENCIES = ["USD", "VES", "EUR"] as const;
const TITLES = ["Cash", "cash", "Bank"] as const;
const DAY_COUNT = 60;
const HOUR_MS = 3_600_000;

const cents = fc.oneof(fc.constantFrom(100, 250, 500, 1999), fc.integer({ min: 1, max: 200_000 }));
const dayArb = fc.integer({ min: 0, max: DAY_COUNT });
const currencyIndex = fc.integer({ min: 0, max: CURRENCIES.length - 1 });

function specArbitrary(starts: readonly StartKind[]): fc.Arbitrary<Spec> {
    return fc.record({
        accounts: fc.array(
            fc.record({
                currency: currencyIndex,
                hasOpening: fc.boolean(),
                hasStored: fc.boolean(),
                hidden: fc.boolean(),
                opening: fc.integer({ min: -50_000, max: 50_000 }),
                stored: fc.integer({ min: -100_000, max: 1_000_000 }),
                title: fc.integer({ min: 0, max: TITLES.length - 1 }),
            }),
            { maxLength: 4, minLength: 1 }
        ),
        defaultCurrency: currencyIndex,
        entries: fc.array(
            fc.record({
                account: fc.nat(5),
                cents,
                day: dayArb,
                echo: fc.boolean(),
                foreign: fc.boolean(),
                foreignCents: cents,
                foreignCurrency: currencyIndex,
                income: fc.boolean(),
                note: fc.constantFrom("", " x "),
                orphanRoll: fc.integer({ min: 0, max: 9 }),
                skew: fc.integer({ min: 0, max: 2 }),
                withDefault: fc.boolean(),
            }),
            { maxLength: 8 }
        ),
        extras: fc.array(fc.record({ cents, currency: currencyIndex, day: dayArb, income: fc.boolean() }), {
            maxLength: 3,
        }),
        pairs: fc.boolean(),
        start: fc.constantFrom(...starts),
        transfers: fc.array(fc.record({ cents, day: dayArb, from: fc.nat(5), otherCents: cents, to: fc.nat(5) }), {
            maxLength: 3,
        }),
    });
}

function dayString(index: number): string {
    return new Date(Date.UTC(2024, 0, 1 + index)).toISOString().slice(0, 10);
}

function localNoon(index: number): number {
    return new Date(2024, 0, 1 + index, 12).getTime();
}

function localDayOf(date: Date): string {
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const dayOfMonth = String(date.getDate()).padStart(2, "0");
    return `${date.getFullYear()}-${month}-${dayOfMonth}`;
}

const SKEW_MS = [0, 36 * HOUR_MS, -30 * HOUR_MS] as const;

interface Resolved {
    spec: Spec;
    snapshot: ImportSnapshot;
    ledger: OutlayrLedgerState;
    ledgerDays: string[];
}

function resolve(spec: Spec): Resolved {
    const accounts: SourceAccount[] = spec.accounts.map((account, index) => {
        const source: SourceAccount = {
            currency: CURRENCIES[account.currency] ?? "USD",
            hidden: account.hidden && index > 0,
            mmColor: null,
            mmIcon: null,
            position: index,
            removed: false,
            storedBalance: account.hasStored ? account.stored / 100 : null,
            title: TITLES[account.title] ?? "Cash",
            uid: `a${index}`,
        };
        if (account.hasStored && account.hasOpening) {
            source.openingBalance = account.opening / 100;
            source.openingDay = "2023-12-01";
        }
        return source;
    });
    const entries: SourceEntry[] = spec.entries.map((entry, index) => {
        const account = entry.account % accounts.length;
        const owner = accounts[account];
        const orphan = entry.orphanRoll === 0 || owner == null;
        const foreignCurrency = CURRENCIES[entry.foreignCurrency] ?? "USD";
        const foreign = !orphan && entry.foreign && owner.currency !== "USD" && foreignCurrency !== owner.currency;
        const fallbackCurrency = orphan ? (CURRENCIES[spec.defaultCurrency] ?? "USD") : owner.currency;
        const currency = foreign ? foreignCurrency : fallbackCurrency;
        const accountAmount = foreign ? entry.foreignCents / 100 : null;
        return {
            accountAmount,
            accountUid: orphan ? null : `a${account}`,
            amount: entry.cents / 100,
            categoryUid: null,
            createdAt: localNoon(entry.day) + (SKEW_MS[entry.skew] ?? 0),
            currency,
            day: dayString(entry.day),
            defaultAmount: entry.withDefault && accountAmount == null ? entry.cents / 100 : null,
            income: entry.income,
            note: entry.note,
            uid: `e${index}`,
        };
    });
    const transfers: SourceTransfer[] =
        accounts.length < 2
            ? []
            : spec.transfers.map((transfer, index) => {
                  const fromIndex = transfer.from % accounts.length;
                  const toRaw = transfer.to % accounts.length;
                  const toIndex = toRaw === fromIndex ? (toRaw + 1) % accounts.length : toRaw;
                  const from = accounts[fromIndex];
                  const to = accounts[toIndex];
                  const fromCurrency = from?.currency ?? "USD";
                  const toCurrency = to?.currency ?? "USD";
                  return {
                      createdAt: localNoon(transfer.day),
                      day: dayString(transfer.day),
                      fromAccountUid: `a${fromIndex}`,
                      fromAmount: transfer.cents / 100,
                      fromCurrency,
                      note: "T",
                      toAccountUid: `a${toIndex}`,
                      toAmount: (fromCurrency === toCurrency ? transfer.cents : transfer.otherCents) / 100,
                      toCurrency,
                      uid: `t${index}`,
                  };
              });
    const ledgerRows: { day: number; amount: number; currency: string; income: boolean }[] = spec.extras.map(
        (extra) => ({
            amount: extra.cents / 100,
            currency: CURRENCIES[extra.currency] ?? "USD",
            day: extra.day,
            income: extra.income,
        })
    );
    for (const [index, entry] of spec.entries.entries()) {
        const source = entries[index];
        if (entry.echo && source != null) {
            const face = bookedFace(source, accounts);
            ledgerRows.push({ amount: face.amount, currency: face.currency, day: entry.day, income: source.income });
        }
    }
    return {
        ledger: {
            accounts: [],
            budgetCategoryIds: [],
            categories: [],
            currency: "USD",
            currencyChosen: true,
            entries: ledgerRows.map((row) => ({
                accountId: null,
                amount: row.amount,
                currency: row.currency,
                date: localNoon(row.day),
                income: row.income,
            })),
            offsetAt: deviceOffset,
            presetLabel: (preset) => preset,
        },
        ledgerDays: ledgerRows.map((row) => dayString(row.day)),
        snapshot: {
            accounts,
            categories: [],
            defaultCurrency: CURRENCIES[spec.defaultCurrency] ?? "USD",
            entries,
            reminderCount: 0,
            removedEntryCount: 0,
            transfers,
            unreadRowCount: 0,
            version: 1,
        },
        spec,
    };
}

/** A foreign entry on a non-USD account is booked at what the account was charged. */
function bookedFace(entry: SourceEntry, accounts: readonly SourceAccount[]): { amount: number; currency: string } {
    const account = accounts.find((candidate) => candidate.uid === entry.accountUid);
    if (
        account != null &&
        account.currency !== "USD" &&
        entry.currency !== account.currency &&
        entry.accountAmount != null &&
        entry.accountAmount > 0
    ) {
        return { amount: entry.accountAmount, currency: account.currency };
    }
    return { amount: entry.amount, currency: entry.currency };
}

interface MoneyRow {
    account: string | null;
    cents: number;
    currency: string;
    day: string;
    income: boolean;
}

interface TransferRow {
    day: string;
    fromAccount: string;
    fromCents: number;
    fromCurrency: string;
    note: string;
    toAccount: string;
    toCents: number;
    toCurrency: string;
}

interface AccountRow {
    currency: string;
    existing: boolean;
    initialCents: number;
    key: string;
}

interface Written {
    accounts: AccountRow[];
    entries: MoneyRow[];
    transfers: TransferRow[];
}

type Targets = Record<string, { accountId?: string; kind: string; intoUid?: string }>;

function toCents(amount: number): number {
    return Math.round(amount * 100);
}

function writtenOf(plan: ImportPlan): Written {
    return {
        accounts: plan.accounts.map((account) => ({
            currency: account.currency,
            existing: account.existingId != null,
            initialCents: toCents(account.initialBalance),
            key: account.key,
        })),
        entries: plan.entries.map((entry) => ({
            account: entry.accountKey,
            cents: toCents(entry.amount),
            currency: entry.currency,
            day: localDayOf(entry.date),
            income: entry.income,
        })),
        transfers: plan.transfers.map((transfer) => ({
            day: localDayOf(transfer.date),
            fromAccount: transfer.fromAccountKey,
            fromCents: toCents(transfer.fromAmount),
            fromCurrency: transfer.fromCurrency,
            note: transfer.note,
            toAccount: transfer.toAccountKey,
            toCents: toCents(transfer.toAmount),
            toCurrency: transfer.toCurrency,
        })),
    };
}

interface RunInputs {
    choices: Targets;
    overlap: boolean;
    matches: number;
}

function planOf(resolved: Resolved, start: StartKind): { inputs: RunInputs; plan: ImportPlan } {
    const analysis = analyzeSnapshot(resolved.snapshot, resolved.ledger);
    const base = defaultChoices(resolved.snapshot, analysis, resolved.ledger);
    const choices: ImportChoices = { ...base, pairsAsTransfers: resolved.spec.pairs, start: { kind: start } };
    return {
        inputs: {
            choices: base.accounts,
            matches: skipMatchCount(resolved.snapshot, analysis, choices, resolved.ledger),
            overlap: analysis.overlap != null,
        },
        plan: buildImportPlan(resolved.snapshot, analysis, choices, resolved.ledger),
    };
}

function landing(uid: string | null, choices: Targets): string | null {
    let current = uid;
    const seen = new Set<string>();
    while (current != null) {
        const choice = choices[current];
        if (choice == null || choice.kind === "skip" || seen.has(current)) {
            return null;
        }
        if (choice.kind === "merge") {
            seen.add(current);
            current = choice.intoUid ?? null;
            continue;
        }
        return current;
    }
    return null;
}

function cutoffDay(resolved: Resolved): string | null {
    const days = [
        ...resolved.snapshot.entries.map((entry) => entry.day),
        ...resolved.snapshot.transfers.map((transfer) => transfer.day),
    ].sort();
    const [first] = days;
    const last = days.at(-1);
    if (first == null || last == null) {
        return null;
    }
    return resolved.ledgerDays.filter((ledgerDay) => ledgerDay >= first && ledgerDay <= last).sort()[0] ?? null;
}

function keyOf(day: string, amountCents: number, currency: string, income: boolean): string {
    return `${day}|${amountCents}|${currency}|${income ? "in" : "out"}`;
}

/** The source entries a start choice leaves out. */
function droppedUids(resolved: Resolved, choices: Targets, start: StartKind): Set<string> {
    const dropped = new Set<string>();
    const from = cutoffDay(resolved);
    if (from == null || start === "all") {
        return dropped;
    }
    const { entries, accounts } = resolved.snapshot;
    if (start === "cutoff") {
        for (const entry of entries) {
            if (entry.day >= from) {
                dropped.add(entry.uid);
            }
        }
        return dropped;
    }
    const claimed = new Set<string>();
    for (const choice of Object.values(choices)) {
        if (choice.kind === "existing" && choice.accountId != null) {
            claimed.add(choice.accountId);
        }
    }
    const held = new Map<string | null, Map<string, number>>();
    for (const [index, ledgerDay] of resolved.ledgerDays.entries()) {
        const row = resolved.ledger.entries[index];
        if (row == null || ledgerDay < from) {
            continue;
        }
        const pool = row.accountId != null && claimed.has(row.accountId) ? row.accountId : null;
        const key = keyOf(ledgerDay, toCents(row.amount), row.currency, row.income);
        const counts = held.get(pool) ?? new Map<string, number>();
        counts.set(key, (counts.get(key) ?? 0) + 1);
        held.set(pool, counts);
    }
    const candidates = new Map<string | null, Map<string, SourceEntry[]>>();
    for (const entry of entries) {
        if (entry.accountUid != null && landing(entry.accountUid, choices) == null) {
            continue;
        }
        const landed = entry.accountUid == null ? null : landing(entry.accountUid, choices);
        const target = landed == null ? undefined : choices[landed];
        const pool = target?.kind === "existing" && target.accountId != null ? target.accountId : null;
        const face = bookedFace(entry, accounts);
        const key = keyOf(entry.day, toCents(face.amount), face.currency, entry.income);
        if (entry.day < from || !held.get(pool)?.has(key)) {
            continue;
        }
        const pooled = candidates.get(pool) ?? new Map<string, SourceEntry[]>();
        pooled.set(key, [...(pooled.get(key) ?? []), entry]);
        candidates.set(pool, pooled);
    }
    for (const uid of matchUids(held, candidates)) {
        dropped.add(uid);
    }
    return dropped;
}

function matchUids(
    held: ReadonlyMap<string | null, Map<string, number>>,
    candidates: ReadonlyMap<string | null, Map<string, SourceEntry[]>>
): Set<string> {
    const matched = new Set<string>();
    for (const [pool, pooled] of candidates) {
        const counts = held.get(pool);
        for (const [key, list] of pooled) {
            const count = counts?.get(key) ?? 0;
            const sameAccount = new Set(list.map((entry) => entry.accountUid)).size === 1;
            if (list.length <= count || sameAccount) {
                for (const entry of list.slice(0, count)) {
                    matched.add(entry.uid);
                }
            }
        }
    }
    return matched;
}

function expectedRows(resolved: Resolved, inputs: RunInputs, start: StartKind): MoneyRow[] {
    const dropped = droppedUids(resolved, inputs.choices, start);
    return resolved.snapshot.entries
        .filter((entry) => !dropped.has(entry.uid))
        .map((entry) => {
            const face = bookedFace(entry, resolved.snapshot.accounts);
            return {
                account: landing(entry.accountUid, inputs.choices),
                cents: toCents(face.amount),
                currency: face.currency,
                day: entry.day,
                income: entry.income,
            };
        });
}

function expandedRows(written: Written): MoneyRow[] {
    const rows = [...written.entries];
    for (const transfer of written.transfers) {
        if (transfer.note === "") {
            rows.push(
                {
                    account: transfer.fromAccount,
                    cents: transfer.fromCents,
                    currency: transfer.fromCurrency,
                    day: transfer.day,
                    income: false,
                },
                {
                    account: transfer.toAccount,
                    cents: transfer.toCents,
                    currency: transfer.toCurrency,
                    day: transfer.day,
                    income: true,
                }
            );
        }
    }
    return rows;
}

function sortedJson(values: readonly unknown[]): string[] {
    return values.map((value) => JSON.stringify(value)).sort();
}

function expectedTransfers(resolved: Resolved, inputs: RunInputs, start: StartKind): TransferRow[] {
    const from = start === "cutoff" ? cutoffDay(resolved) : null;
    const rows: TransferRow[] = [];
    for (const transfer of resolved.snapshot.transfers) {
        const fromAccount = landing(transfer.fromAccountUid, inputs.choices);
        const toAccount = landing(transfer.toAccountUid, inputs.choices);
        if (
            (from != null && transfer.day >= from) ||
            fromAccount == null ||
            toAccount == null ||
            fromAccount === toAccount
        ) {
            continue;
        }
        rows.push({
            day: transfer.day,
            fromAccount,
            fromCents: toCents(transfer.fromAmount),
            fromCurrency: transfer.fromCurrency,
            note: "T",
            toAccount,
            toCents: toCents(transfer.toAmount),
            toCurrency: transfer.toCurrency,
        });
    }
    return rows;
}

function statedBalances(resolved: Resolved, inputs: RunInputs): Map<string, number> {
    const totals = new Map<string, number>();
    for (const account of resolved.snapshot.accounts) {
        const target = landing(account.uid, inputs.choices);
        if (target != null && account.storedBalance != null && inputs.choices[target]?.kind === "new") {
            totals.set(target, (totals.get(target) ?? 0) + toCents(account.storedBalance));
        }
    }
    return totals;
}

function endingCents(written: Written, account: AccountRow): number {
    let balance = account.initialCents;
    for (const entry of written.entries) {
        if (entry.account === account.key) {
            balance += entry.income ? entry.cents : -entry.cents;
        }
    }
    for (const transfer of written.transfers) {
        if (transfer.fromAccount === account.key) {
            balance -= transfer.fromCents;
        }
        if (transfer.toAccount === account.key) {
            balance += transfer.toCents;
        }
    }
    return balance;
}

const STATES = ["merged accounts", "cutoff", "pair", "foreign booked", "recorded transfer", "matches"] as const;

function reached(resolved: Resolved, inputs: RunInputs, written: Written, start: StartKind): string[] {
    const states: string[] = [];
    if (Object.values(inputs.choices).some((choice) => choice.kind === "merge")) {
        states.push("merged accounts");
    }
    if (start === "cutoff" && inputs.overlap) {
        states.push("cutoff");
    }
    if (written.transfers.some((transfer) => transfer.note === "")) {
        states.push("pair");
    }
    if (resolved.snapshot.entries.some((entry) => entry.accountAmount != null)) {
        states.push("foreign booked");
    }
    if (written.transfers.some((transfer) => transfer.note === "T")) {
        states.push("recorded transfer");
    }
    if (start === "skipMatches" && inputs.matches > 0) {
        states.push("matches");
    }
    return states;
}

interface Trace {
    inputs: RunInputs;
    written: Written;
}

function readTrace(observations: readonly { checkpoint: string; value: unknown }[]): Trace | null {
    const inputs = observations.find((entry) => entry.checkpoint === "inputs")?.value as RunInputs | undefined;
    const written = observations.find((entry) => entry.checkpoint === "written")?.value as Written | undefined;
    return inputs == null || written == null ? null : { inputs, written };
}

const START_STATE_ARBITRARY = specArbitrary(["all", "cutoff", "skipMatches"]);

const account = (overrides: Partial<AccountSpec> = {}): AccountSpec => ({
    currency: 0,
    hasOpening: false,
    hasStored: true,
    hidden: false,
    opening: 0,
    stored: 5000,
    title: 2,
    ...overrides,
});

const entry = (overrides: Partial<EntrySpec> = {}): EntrySpec => ({
    account: 0,
    cents: 1000,
    day: 10,
    echo: false,
    foreign: false,
    foreignCents: 100,
    foreignCurrency: 1,
    income: false,
    note: "",
    orphanRoll: 5,
    skew: 0,
    withDefault: false,
    ...overrides,
});

const CONSTRUCTED = [
    {
        build: (base: Spec): Spec => ({
            ...base,
            accounts: [account({ title: 0 }), account({ opening: 700, hasOpening: true, stored: 1200, title: 0 })],
            entries: [entry({ cents: 300 }), entry({ account: 1, cents: 450, income: true, day: 12 })],
            pairs: false,
            start: "all",
            transfers: [],
        }),
        enters: ["merged accounts"],
        name: "two accounts with one title and stated balances merge",
    },
    {
        build: (base: Spec): Spec => ({
            ...base,
            accounts: [account()],
            entries: [entry({ day: 5 }), entry({ day: 20, income: true })],
            extras: [{ cents: 777, currency: 0, day: 10, income: false }],
            pairs: false,
            start: "cutoff",
            transfers: [],
        }),
        enters: ["cutoff"],
        name: "a ledger entry mid-backup cuts the backup at its day",
    },
    {
        build: (base: Spec): Spec => ({
            ...base,
            accounts: [account({ title: 0 }), account({ title: 2 })],
            entries: [
                entry({ cents: 2500, withDefault: true }),
                entry({ account: 1, cents: 2500, income: true, withDefault: true }),
            ],
            extras: [],
            pairs: true,
            start: "all",
            transfers: [],
        }),
        enters: ["pair"],
        name: "an uncategorized expense and income of one amount become a transfer",
    },
    {
        build: (base: Spec): Spec => ({
            ...base,
            accounts: [account({ currency: 1, stored: 150_000 })],
            entries: [entry({ account: 0, cents: 1500, foreign: true, foreignCents: 150_000, foreignCurrency: 0 })],
            extras: [],
            pairs: false,
            start: "all",
            transfers: [],
        }),
        enters: ["foreign booked"],
        name: "a dollar entry on a bolivar account is booked in bolivars",
    },
    {
        build: (base: Spec): Spec => ({
            ...base,
            accounts: [account({ title: 0, stored: 10_000 }), account({ title: 2, stored: 0 })],
            entries: [entry({ cents: 2000, income: true })],
            extras: [],
            pairs: false,
            start: "all",
            transfers: [{ cents: 4000, day: 11, from: 0, otherCents: 4000, to: 1 }],
        }),
        enters: ["recorded transfer"],
        name: "a transfer between two accounts is written with both amounts",
    },
    {
        build: (base: Spec): Spec => ({
            ...base,
            accounts: [account({ title: 0 })],
            entries: [entry({ cents: 999, echo: true }), entry({ cents: 999, echo: true, income: true })],
            extras: [],
            pairs: false,
            start: "skipMatches",
            transfers: [],
        }),
        enters: ["matches"],
        name: "ledger entries that echo source entries are skipped",
    },
] as const;

function history(
    id: string,
    arbitrary: fc.Arbitrary<Spec>,
    reachOf: (spec: Spec) => string[]
): {
    arbitrary: fc.Arbitrary<Spec>;
    constructed: typeof CONSTRUCTED;
    fixedSeeds: readonly number[];
    runs: number;
    states: readonly string[];
} {
    void id;
    void reachOf;
    return { arbitrary, constructed: CONSTRUCTED, fixedSeeds: [1], runs: 120, states: STATES };
}

function drive(resolved: Resolved, observe: (checkpoint: string, value: unknown) => void, start: StartKind): void {
    const { inputs, plan } = planOf(resolved, start);
    const written = writtenOf(plan);
    observe("inputs", inputs);
    observe("written", written);
    for (const state of reached(resolved, inputs, written, start)) {
        observe("reach", state);
    }
}

describe("import plan oracle", () => {
    oracleProperty({
        calibrations: [
            {
                corrupt: (trace) =>
                    trace.map((observation) => {
                        if (observation.checkpoint !== "written") {
                            return observation;
                        }
                        const written = observation.value as Written;
                        return {
                            ...observation,
                            value: {
                                ...written,
                                accounts: written.accounts.map((row) => ({
                                    ...row,
                                    initialCents: row.initialCents + 1,
                                })),
                            },
                        };
                    }),
                history: { constructed: "two accounts with one title and stated balances merge" },
                law: "balance lands",
                name: "an opening balance one cent off",
            },
        ],
        check: (resolved, observations) => {
            const trace = readTrace(observations);
            if (trace == null) {
                return pass;
            }
            const expected = statedBalances(resolved, trace.inputs);
            for (const row of trace.written.accounts) {
                const stated = expected.get(row.key);
                if (stated == null || row.existing) {
                    continue;
                }
                const verdict = differs(
                    `ending balance of ${row.key}`,
                    "balance lands",
                    endingCents(trace.written, row),
                    stated
                );
                if (verdict != null) {
                    return verdict;
                }
            }
            return pass;
        },
        driver: (resolved, observe) => {
            drive(resolved, observe, resolved.spec.start);
        },
        histories: history("balance", START_STATE_ARBITRARY, () => []),
        id: "import-plan-balance-lands",
        law: {
            authority:
                "packages/importer/src/plan.test.ts:66 'opens an account on the balance left by the entries a cutoff writes' (opening balance plus written movements is the stated balance); commit 36ed63958 'land Money Manager accounts on their real balance after a cutoff'; packages/importer/src/types.ts PlannedAccount.expectedBalance 'the folded source balance travels with the account'",
            limits: "Entries in a foreign currency without an account amount, removed accounts, existing Outlayr accounts and switched-off balance matching are outside the domain. A blank-stated member's own opening balance is not generated. Transfers between merged accounts with unequal amounts (a fee) are not generated.",
            statement:
                "For every backup, every start choice and every pair setting, each new account that has a stated source balance (summed over the accounts merged into it) opens so that its opening balance plus the entries and transfers the plan writes on it ends at that stated balance.",
        },
        model: (resolved, trace) => {
            const read = readTrace(trace);
            return read == null ? new Map<string, number>() : statedBalances(resolved, read.inputs);
        },
        owns: ["src/plan.ts#buildImportPlan"],
        resolve,
    });

    oracleProperty({
        calibrations: [
            {
                corrupt: (trace) =>
                    trace.map((observation) => {
                        if (observation.checkpoint !== "written") {
                            return observation;
                        }
                        const written = observation.value as Written;
                        return { ...observation, value: { ...written, entries: written.entries.slice(1) } };
                    }),
                history: { constructed: "two accounts with one title and stated balances merge" },
                law: "rows land once",
                name: "the first written entry lost",
            },
        ],
        check: (resolved, observations) => {
            const trace = readTrace(observations);
            if (trace == null) {
                return pass;
            }
            const want = sortedJson(expectedRows(resolved, trace.inputs, resolved.spec.start));
            const got = sortedJson(expandedRows(trace.written));
            return differs("written money rows", "rows land once", got, want) ?? pass;
        },
        driver: (resolved, observe) => {
            drive(resolved, observe, resolved.spec.start);
        },
        histories: history("rows", START_STATE_ARBITRARY, () => []),
        id: "import-plan-rows-land-once",
        law: {
            authority:
                "apps/native/src/domain/app-import/plan.test.ts:38 (a foreign entry on a non-USD account is booked at what the account was charged), :105 (rows on or after the overlap day are dropped), :175 (noon when the write time falls on another local day); packages/importer/src/analysis.ts matchedEntryUids JSDoc 'each Outlayr entry vouches for one source entry'; packages/importer/src/plan.test.ts:139; apps/native/src/content/app-import.content.ts skipMatches 'Same account, day, amount and currency count as a match'",
            limits: "Categories, notes, budgets, one-sided transfers, removed and existing accounts are outside the domain. A pair is judged as its two entries. Transfers do not take part in matching.",
            statement:
                "For every backup and every start choice, each source entry that the start choice keeps is written exactly once, as a plain entry or as one end of a pair transfer, with its booked amount, currency, direction, local day and landing account, and no entry the start choice drops is written.",
        },
        model: (resolved, trace) => {
            const read = readTrace(trace);
            return read == null ? [] : expectedRows(resolved, read.inputs, resolved.spec.start);
        },
        owns: ["src/plan.ts#buildImportPlan", "src/analysis.ts#matchedEntryUids"],
        resolve,
    });

    oracleProperty({
        calibrations: [
            {
                corrupt: (trace) =>
                    trace.map((observation) => {
                        if (observation.checkpoint !== "written") {
                            return observation;
                        }
                        const written = observation.value as Written;
                        return { ...observation, value: { ...written, transfers: [] } };
                    }),
                history: { constructed: "a transfer between two accounts is written with both amounts" },
                law: "recorded transfers land once",
                name: "the recorded transfer lost",
            },
        ],
        check: (resolved, observations) => {
            const trace = readTrace(observations);
            if (trace == null) {
                return pass;
            }
            const want = sortedJson(expectedTransfers(resolved, trace.inputs, resolved.spec.start));
            const got = sortedJson(trace.written.transfers.filter((transfer) => transfer.note === "T"));
            return differs("recorded transfers", "recorded transfers land once", got, want) ?? pass;
        },
        driver: (resolved, observe) => {
            drive(resolved, observe, resolved.spec.start);
        },
        histories: history("transfers", START_STATE_ARBITRARY, () => []),
        id: "import-plan-recorded-transfers-land-once",
        law: {
            authority:
                "commit 733df978b 'read Rial transfers instead of dropping them'; apps/native/src/domain/app-import/plan.test.ts:58 (pairs, a one-sided transfer and a frozen rate)",
            limits: "A transfer whose two ends land on the same account is dropped by design of this check (see the report's design question). Transfers cut by a cutoff follow the cutoff day.",
            statement:
                "For every backup, each recorded transfer between two different landing accounts that the start choice keeps is written exactly once with both amounts, both currencies and its local day.",
        },
        model: (resolved, trace) => {
            const read = readTrace(trace);
            return read == null ? [] : expectedTransfers(resolved, read.inputs, resolved.spec.start);
        },
        owns: ["src/plan.ts#buildImportPlan"],
        resolve,
    });
});

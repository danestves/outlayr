import { deviceOffset, fixedOffset, fromWall, isoDay, zoneOffsets } from "@outlayr/money/ledger-zone";
import type { OffsetAt } from "@outlayr/money/ledger-zone";
import { describe, expect, it } from "vite-plus/test";

import { analyzeSnapshot, balanceGaps } from "./analysis";
import { defaultChoices } from "./defaults";
import { buildImportPlan, skipMatchCount, writtenBalanceGaps } from "./plan";
import type { SourceAccount, SourceEntry, ImportChoices, ImportSnapshot, OutlayrLedgerState } from "./types";

function account(fields: Partial<SourceAccount> & Pick<SourceAccount, "uid" | "currency">): SourceAccount {
    return {
        hidden: false,
        mmColor: null,
        mmIcon: null,
        position: 0,
        removed: false,
        storedBalance: null,
        title: fields.uid,
        ...fields,
    };
}

function entry(
    fields: Partial<SourceEntry> & Pick<SourceEntry, "uid" | "day" | "amount" | "currency" | "income">
): SourceEntry {
    return {
        accountAmount: null,
        accountUid: "a",
        categoryUid: null,
        createdAt: new Date(`${fields.day}T12:00:00`).getTime(),
        defaultAmount: null,
        note: "",
        ...fields,
    };
}

function snapshot(accounts: SourceAccount[], entries: SourceEntry[], defaultCurrency: string): ImportSnapshot {
    return {
        accounts,
        categories: [],
        defaultCurrency,
        entries,
        reminderCount: 0,
        removedEntryCount: 0,
        transfers: [],
        unreadRowCount: 0,
        version: 1,
    };
}

function signed(amount: number, income: boolean): number {
    return income ? amount : -amount;
}

function ledger(
    entries: OutlayrLedgerState["entries"],
    accounts: OutlayrLedgerState["accounts"] = [],
    offsetAt: OffsetAt = deviceOffset
): OutlayrLedgerState {
    return {
        accounts,
        budgetCategoryIds: [],
        categories: [],
        currency: "USD",
        currencyChosen: true,
        entries,
        offsetAt,
        presetLabel: (preset) => preset,
    };
}

describe(buildImportPlan, () => {
    it("opens an account on the balance left by the entries a cutoff writes", () => {
        const backup = snapshot(
            [account({ storedBalance: 80, uid: "a", currency: "USD" })],
            [
                entry({ amount: 100, currency: "USD", day: "2024-01-05", income: true, uid: "before" }),
                entry({ amount: 20, currency: "USD", day: "2024-03-10", income: false, uid: "after" }),
            ],
            "USD"
        );
        const state = ledger([
            {
                accountId: null,
                amount: 50,
                currency: "USD",
                date: new Date(2024, 2, 1, 12).getTime(),
                income: false,
            },
        ]);
        const analysis = analyzeSnapshot(backup, state);
        expect(analysis.overlap?.outlayrFirstDay).toBe("2024-03-01");
        const choices = defaultChoices(backup, analysis, state);
        expect(choices.start.kind).toBe("cutoff");
        const plan = buildImportPlan(backup, analysis, choices, state);
        const [planned] = plan.accounts;
        const written = plan.entries
            .filter((item) => item.accountKey === planned?.key)
            .reduce((sum, item) => sum + signed(item.amount, item.income), 0);
        expect((planned?.initialBalance ?? Number.NaN) + written).toBe(80);
    });

    it("opens a new account at its opening balance with no balance gap", () => {
        const backup = snapshot(
            [account({ openingBalance: 100, openingDay: "2023-12-01", storedBalance: 70, uid: "a", currency: "USD" })],
            [entry({ amount: 30, currency: "USD", day: "2024-01-05", income: false, uid: "spend" })],
            "USD"
        );
        const state = ledger([]);
        const analysis = analyzeSnapshot(backup, state);
        expect(balanceGaps(backup)).toStrictEqual([]);
        const choices = defaultChoices(backup, analysis, state);
        const plan = buildImportPlan(backup, analysis, choices, state);
        expect(plan.accounts[0]?.initialBalance).toBe(100);
        expect(plan.accounts[0]?.initialBalanceDate).toStrictEqual(new Date(2023, 11, 1));
        expect(writtenBalanceGaps(backup, analysis, choices, state)).toStrictEqual([]);
    });

    it("dates the opening balance of a transfers-only account at its first transfer", () => {
        const backup: ImportSnapshot = {
            ...snapshot(
                [
                    account({ storedBalance: 500, uid: "a", currency: "USD" }),
                    account({ openingBalance: -20_000, storedBalance: -19_500, uid: "loan", currency: "USD" }),
                ],
                [entry({ amount: 1000, currency: "USD", day: "2024-01-05", income: true, uid: "pay" })],
                "USD"
            ),
            transfers: [
                {
                    createdAt: new Date(2021, 2, 1, 12).getTime(),
                    day: "2021-03-01",
                    fromAccountUid: "a",
                    fromAmount: 500,
                    fromCurrency: "USD",
                    note: "",
                    toAccountUid: "loan",
                    toAmount: 500,
                    toCurrency: "USD",
                    uid: "payment",
                },
            ],
        };
        const state = ledger([]);
        const analysis = analyzeSnapshot(backup, state);
        const plan = buildImportPlan(backup, analysis, defaultChoices(backup, analysis, state), state);
        const loan = plan.accounts.find((planned) => planned.key === "loan");
        expect(loan?.initialBalance).toBe(-20_000);
        expect(loan?.initialBalanceDate).toStrictEqual(new Date(2021, 2, 1));
    });

    it("skips a converted entry the ledger already holds", () => {
        const backup = snapshot(
            [account({ uid: "a", currency: "VES" })],
            [
                entry({
                    accountAmount: 1500,
                    amount: 15,
                    currency: "USD",
                    day: "2024-03-01",
                    defaultAmount: 15,
                    income: false,
                    uid: "purchase",
                }),
            ],
            "USD"
        );
        const state = ledger([
            {
                accountId: null,
                amount: 1500,
                currency: "VES",
                date: new Date(2024, 2, 1, 12).getTime(),
                income: false,
            },
        ]);
        const analysis = analyzeSnapshot(backup, state);
        expect(analysis.overlap?.outlayrFirstDay).toBe("2024-03-01");
        const choices = { ...defaultChoices(backup, analysis, state), start: { kind: "skipMatches" as const } };
        expect(buildImportPlan(backup, analysis, choices, state).entries).toStrictEqual([]);
    });

    it("only skips a backup entry for one in the account it lands in", () => {
        const backup = snapshot(
            [account({ uid: "a", currency: "USD" }), account({ uid: "b", currency: "USD" })],
            [
                entry({
                    accountUid: "a",
                    amount: 5,
                    currency: "USD",
                    day: "2024-03-01",
                    income: false,
                    uid: "a-spend",
                }),
                entry({
                    accountUid: "b",
                    amount: 5,
                    currency: "USD",
                    day: "2024-03-01",
                    income: false,
                    uid: "b-spend",
                }),
            ],
            "USD"
        );
        const state = ledger(
            [
                {
                    accountId: "o1",
                    amount: 5,
                    currency: "USD",
                    date: new Date(2024, 2, 1, 12).getTime(),
                    income: false,
                },
            ],
            [
                { currency: "USD", id: "o1", kind: "asset", name: "Cash" },
                { currency: "USD", id: "o2", kind: "asset", name: "Card" },
            ]
        );
        const analysis = analyzeSnapshot(backup, state);
        const choices: ImportChoices = {
            ...defaultChoices(backup, analysis, state),
            accounts: { a: { accountId: "o1", kind: "existing" }, b: { accountId: "o2", kind: "existing" } },
            start: { kind: "skipMatches" },
        };
        expect(skipMatchCount(backup, analysis, choices, state)).toBe(1);
        expect(buildImportPlan(backup, analysis, choices, state).entries.map((item) => item.accountKey)).toStrictEqual([
            "b",
        ]);
    });

    it("keeps a backup entry landing in a new account out of another account's match", () => {
        const backup = snapshot(
            [account({ uid: "a", currency: "USD" }), account({ uid: "b", currency: "USD" })],
            [
                entry({
                    accountUid: "a",
                    amount: 5,
                    currency: "USD",
                    day: "2024-03-01",
                    income: false,
                    uid: "a-spend",
                }),
                entry({
                    accountUid: "b",
                    amount: 5,
                    currency: "USD",
                    day: "2024-03-01",
                    income: false,
                    uid: "b-spend",
                }),
            ],
            "USD"
        );
        const state = ledger(
            [
                {
                    accountId: "o1",
                    amount: 5,
                    currency: "USD",
                    date: new Date(2024, 2, 1, 12).getTime(),
                    income: false,
                },
            ],
            [
                { currency: "USD", id: "o1", kind: "asset", name: "Cash" },
                { currency: "USD", id: "o2", kind: "asset", name: "Card" },
            ]
        );
        const analysis = analyzeSnapshot(backup, state);
        const choices: ImportChoices = {
            ...defaultChoices(backup, analysis, state),
            accounts: { a: { accountId: "o1", kind: "existing" }, b: { accountKind: "asset", kind: "new" } },
            start: { kind: "skipMatches" },
        };
        expect(skipMatchCount(backup, analysis, choices, state)).toBe(1);
        expect(buildImportPlan(backup, analysis, choices, state).entries.map((item) => item.accountKey)).toStrictEqual([
            "b",
        ]);
    });

    it("reads and writes an entry day on the ledger's clock, not the device's", () => {
        const day = "2024-03-10";
        // Five hours west of the device, so a device-side 00:30 falls on the previous ledger day.
        const offsetAt = fixedOffset(deviceOffset(new Date(2024, 2, 10, 0, 30).getTime()) - 5 * 3_600_000);
        const backup = snapshot(
            [account({ uid: "a", currency: "USD" })],
            [
                entry({
                    amount: 10,
                    createdAt: new Date(2024, 2, 10, 0, 30).getTime(),
                    currency: "USD",
                    day,
                    income: false,
                    uid: "spend",
                }),
            ],
            "USD"
        );
        const state = ledger([], [], offsetAt);
        const analysis = analyzeSnapshot(backup, state);
        const plan = buildImportPlan(backup, analysis, defaultChoices(backup, analysis, state), state);
        const [planned] = plan.entries;
        const instant = planned?.date.getTime() ?? Number.NaN;
        expect(isoDay(instant, offsetAt(instant))).toBe(day);

        // 23:30 ledger wall time keeps its exact instant rather than moving to the device's day.
        const late = fromWall(Date.parse(`${day}T23:30:00Z`), offsetAt);
        const second = snapshot(
            [account({ uid: "a", currency: "USD" })],
            [entry({ amount: 20, createdAt: late, currency: "USD", day, income: false, uid: "late" })],
            "USD"
        );
        const secondAnalysis = analyzeSnapshot(second, state);
        const secondPlan = buildImportPlan(
            second,
            secondAnalysis,
            defaultChoices(second, secondAnalysis, state),
            state
        );
        expect(secondPlan.entries[0]?.date.getTime()).toBe(late);

        const held = ledger(
            [{ accountId: "o1", amount: 20, currency: "USD", date: late, income: false }],
            [{ currency: "USD", id: "o1", kind: "asset", name: "Cash" }],
            offsetAt
        );
        const heldAnalysis = analyzeSnapshot(second, held);
        const skipping: ImportChoices = {
            ...defaultChoices(second, heldAnalysis, held),
            accounts: { a: { accountId: "o1", kind: "existing" } },
            start: { kind: "skipMatches" },
        };
        expect(buildImportPlan(second, heldAnalysis, skipping, held).entries).toStrictEqual([]);
    });

    it("opens an account on its first day where DST skips that midnight", () => {
        const offsetAt = zoneOffsets("America/Santiago") ?? deviceOffset;
        const backup = snapshot(
            [account({ storedBalance: 50, uid: "a", currency: "USD" })],
            [entry({ amount: 10, currency: "USD", day: "2024-09-08", income: false, uid: "spend" })],
            "USD"
        );
        const state = ledger([], [], offsetAt);
        const analysis = analyzeSnapshot(backup, state);
        const [opened] = buildImportPlan(backup, analysis, defaultChoices(backup, analysis, state), state).accounts;
        const instant = opened?.initialBalanceDate.getTime() ?? Number.NaN;
        expect(isoDay(instant, offsetAt(instant))).toBe("2024-09-08");
        expect(opened?.initialBalanceDate.toISOString()).toBe("2024-09-08T04:00:00.000Z");
    });

    it("opens an account on its first day where DST repeats that midnight", () => {
        const offsetAt = zoneOffsets("Asia/Amman") ?? deviceOffset;
        const backup = snapshot(
            [account({ storedBalance: 50, uid: "a", currency: "USD" })],
            [entry({ amount: 10, currency: "USD", day: "2021-10-29", income: false, uid: "spend" })],
            "USD"
        );
        const state = ledger([], [], offsetAt);
        const analysis = analyzeSnapshot(backup, state);
        const [opened] = buildImportPlan(backup, analysis, defaultChoices(backup, analysis, state), state).accounts;
        expect(opened?.initialBalanceDate.toISOString()).toBe("2021-10-28T21:00:00.000Z");
    });
});

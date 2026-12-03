import { describe, expect, it } from "vite-plus/test";

import { analyzeSnapshot } from "./analysis";
import { defaultChoices } from "./defaults";
import { buildImportPlan } from "./plan";
import type { SourceAccount, SourceEntry, ImportSnapshot, OutlayrLedgerState } from "./types";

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

function ledger(entries: OutlayrLedgerState["entries"]): OutlayrLedgerState {
    return {
        accounts: [],
        budgetCategoryIds: [],
        categories: [],
        currency: "USD",
        currencyChosen: true,
        entries,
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
            { amount: 50, currency: "USD", date: new Date(2024, 2, 1, 12).getTime(), income: false },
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
            { amount: 1500, currency: "VES", date: new Date(2024, 2, 1, 12).getTime(), income: false },
        ]);
        const analysis = analyzeSnapshot(backup, state);
        expect(analysis.overlap?.outlayrFirstDay).toBe("2024-03-01");
        const choices = { ...defaultChoices(backup, analysis, state), start: { kind: "skipMatches" as const } };
        expect(buildImportPlan(backup, analysis, choices, state).entries).toStrictEqual([]);
    });
});

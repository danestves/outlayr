import type { Doc, TableNames } from "@outlayr/backend/convex/_generated/dataModel";
import { RECURRING_TYPE } from "@outlayr/money/recurrence";
import { describe, expect, it } from "vite-plus/test";

import { heldBalance } from "@/components/dashboard/accounts/model";
import { prepareLedger } from "@/lib/dashboard-series-ledger";
import type { LedgerBooks } from "@/lib/ledger-books";

import { balanceAfterRemoval, removedValue } from "./undo-value";

const at = (iso: string) => Date.parse(iso);
const NOW = at("2026-12-04T15:00:00Z");

let sequence = 0;
const envelope = (localId: string) => {
    sequence += 1;
    return { deletedAt: null, deviceId: "device", localId, seq: sequence, updatedAt: 0, userId: "owner" };
};
const docOf = <Table extends TableNames>(row: Omit<Doc<Table>, "_creationTime" | "_id">) =>
    ({ _creationTime: 0, _id: `doc-${(sequence += 1)}`, ...row }) as unknown as Doc<Table>;

const account = docOf<"accounts">({
    ...envelope("visa"),
    currency: "USD",
    customColor: null,
    dateCreated: 0,
    emoji: null,
    icon: null,
    imageColor: null,
    imageKey: null,
    initialBalance: 0,
    initialBalanceDate: 0,
    initialBalanceUsd: 0,
    name: "Visa Banesco",
    sortOrder: 0,
});

interface EntryFields {
    amountUsd?: number | null;
    currency?: string;
    deletedAt?: number | null;
    feeForId?: string | null;
    income?: boolean;
}

const entry = (localId: string, iso: string, amount: number, fields: EntryFields = {}) =>
    docOf<"transactions">({
        ...envelope(localId),
        accountId: "visa",
        amount,
        amountUsd: amount,
        categoryId: null,
        currency: "USD",
        customColor: null,
        date: at(iso),
        day: at(iso),
        details: null,
        emoji: null,
        exchangeRate: null,
        exchangeRateType: null,
        icon: null,
        imageColor: null,
        imageKey: null,
        income: false,
        month: 0,
        note: "",
        onceRecurring: false,
        recurringCoefficient: 1,
        recurringEndDate: null,
        recurringType: RECURRING_TYPE.none,
        ...fields,
    });

const books: LedgerBooks = {
    accounts: [account],
    appMeta: [{ key: "timeZone", value: "UTC" }],
    budgetPlans: [],
    budgets: [],
    categories: [],
    exchangeRates: [],
    installmentAllocations: [],
    installmentPlans: [],
    installments: [],
    mainBudget: [],
    outsideMoves: [],
    outsidePayments: [],
    savingsGoals: [],
    transactionSplits: [],
    transactions: [
        entry("normal", "2026-12-02T16:00:00Z", 20),
        entry("foreign", "2026-12-03T16:00:00Z", 100, { currency: "VES", amountUsd: 1 }),
        entry("future", "2026-12-11T16:00:00Z", 15.49),
    ],
    transfers: [],
};

describe("removedValue", () => {
    it("leaves out future-dated rows and values a foreign row in the account currency", () => {
        const ledger = prepareLedger(books, NOW);
        const ids = new Set(["normal", "foreign", "future"]);

        const removed = removedValue(ledger, "visa", ids);

        expect(removed).toBe(-21);
        expect(balanceAfterRemoval(heldBalance(ledger, "visa"), removed)).toBe(0);
    });

    it("counts a fee linked to an imported entry, which the undo's deletion plan removes too", () => {
        const transactions = [
            entry("imported", "2026-12-02T16:00:00Z", 20),
            entry("fee", "2026-12-02T16:00:00Z", 1.5, { feeForId: "imported" }),
        ];
        const ledger = prepareLedger({ ...books, transactions }, NOW);

        const removed = removedValue(ledger, "visa", ["imported"]);

        expect(balanceAfterRemoval(heldBalance(ledger, "visa"), removed)).toBe(0);
    });
});

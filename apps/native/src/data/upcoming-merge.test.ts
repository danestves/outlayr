import { RECURRING_TYPE } from "@outlayr/money/recurrence";
import { buildRateTable } from "@outlayr/money/valuation";
import { describe, expect, it } from "vite-plus/test";

import type { DuePayment } from "./due-payments";
import type { TransactionWithCategory } from "./transactions";
import { mergeUpcoming, monthDueTotals } from "./upcoming-merge";

const at = (year: number, month: number, day: number, hour = 0): Date => new Date(year, month - 1, day, hour);

function transaction(
    overrides: Partial<TransactionWithCategory> & { date: Date; id: string }
): TransactionWithCategory {
    return {
        amount: 9.99,
        amountUsd: 9.99,
        categoryColor: null,
        categoryEmoji: null,
        categoryIcon: null,
        categoryId: null,
        categoryName: null,
        createdBy: null,
        currency: "USD",
        customColor: null,
        day: at(overrides.date.getFullYear(), overrides.date.getMonth() + 1, overrides.date.getDate()),
        emoji: null,
        exchangeRate: null,
        exchangeRateType: null,
        feeForId: null,
        icon: null,
        imageColor: null,
        imageUri: null,
        income: false,
        lent: 0,
        installmentId: null,
        note: "Netflix",
        recurringAnchorDay: null,
        recurringCoefficient: 1,
        recurringEndDate: null,
        recurringType: RECURRING_TYPE.none,
        transferId: null,
        uncleared: false,
        unreviewed: false,
        unsent: false,
        ...overrides,
    };
}

function cuotaDue(id: string, dueOn: Date, purchaseId: string, amount = 40): DuePayment {
    return {
        accountId: "visa",
        amount,
        count: 2,
        currency: "USD",
        date: dueOn,
        dueOn,
        id,
        income: false,
        index: 1,
        installmentId: `installment-${id}`,
        kind: "cuota",
        name: "Shoes",
        overdue: false,
        planId: "plan",
        purchase: { amount: 80, date: at(2026, 12, 1), id: purchaseId, note: "Shoes" },
    };
}

function debtDue(id: string, dueOn: Date, amount = 100): DuePayment {
    return {
        accountId: "loan",
        amount,
        currency: "USD",
        date: dueOn,
        dueOn,
        goalId: `goal-${id}`,
        id,
        income: false,
        kind: "debt",
        name: "Loan",
        person: false,
    };
}

describe("mergeUpcoming", () => {
    it("puts transactions and dues on one date order", () => {
        const entries = mergeUpcoming(
            [transaction({ date: at(2026, 12, 20), id: "late" }), transaction({ date: at(2026, 12, 10), id: "early" })],
            [debtDue("due", at(2026, 12, 15))],
            at(2026, 12, 1)
        );

        expect(entries.map((entry) => entry.id)).toStrictEqual(["early", "due", "late"]);
    });

    it("keeps only what lands inside the window", () => {
        const entries = mergeUpcoming(
            [
                transaction({ date: at(2026, 12, 1), id: "before" }),
                transaction({ date: at(2026, 12, 3), id: "inside" }),
                transaction({ date: at(2026, 12, 9), id: "after" }),
            ],
            [debtDue("due", at(2026, 12, 8))],
            at(2026, 12, 2),
            { from: at(2026, 12, 2), to: at(2026, 12, 9) }
        );

        expect(entries.map((entry) => entry.id)).toStrictEqual(["inside", "due"]);
    });

    it("leaves income and transfers out when only expenses may show", () => {
        const entries = mergeUpcoming(
            [
                transaction({ date: at(2026, 12, 3), id: "expense" }),
                transaction({ date: at(2026, 12, 4), id: "income", income: true }),
                transaction({ date: at(2026, 12, 5), id: "transfer", transferId: "transfer" }),
            ],
            [],
            at(2026, 12, 1),
            { expensesOnly: true }
        );

        expect(entries.map((entry) => entry.id)).toStrictEqual(["expense"]);
    });
});

describe("monthDueTotals", () => {
    it("counts the month's expenses and dues, not the transfer that pays a card", () => {
        const transactions = [
            transaction({ amount: 20, date: at(2026, 12, 18), id: "coffee" }),
            transaction({ amount: 300, date: at(2026, 12, 21), id: "transfer", transferId: "transfer" }),
            transaction({ amount: 50, date: at(2027, 1, 2), id: "next-month" }),
        ];
        const totals = monthDueTotals(
            transactions,
            [debtDue("due", at(2026, 12, 20), 100)],
            at(2026, 12, 15),
            "USD",
            buildRateTable([])
        );

        expect(totals).toStrictEqual([{ amount: -120, currencyCode: "USD", transactionCount: 2 }]);
    });

    it("counts the cuota and not its purchase", () => {
        const totals = monthDueTotals(
            [transaction({ amount: 80, date: at(2026, 12, 20), id: "shoes" })],
            [cuotaDue("cuota:first", at(2026, 12, 25), "shoes")],
            at(2026, 12, 15),
            "USD",
            buildRateTable([])
        );

        expect(totals).toStrictEqual([{ amount: -40, currencyCode: "USD", transactionCount: 1 }]);
    });
});

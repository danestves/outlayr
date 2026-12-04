import { planStanding } from "@outlayr/money/installments";
import { describe, expect, it } from "vite-plus/test";

import { planAllocations, unappliedStatement } from "./installment-allocations";
import type { FreePayment } from "./installment-allocations";
import type { PlanWithStanding } from "./installments-core";

const day = (year: number, month: number, date: number) => new Date(year, month - 1, date);
const AT = day(2026, 9, 1);
const CYCLE = { closedOn: day(2026, 10, 31), dueOn: day(2026, 11, 10), nextCloseOn: day(2026, 11, 30) };

let serial = 0;

function planWith({
    paid = 0,
    purchase = AT,
    rows,
}: {
    paid?: number;
    purchase?: Date | null;
    rows: readonly { amount: number; dueDate: Date; sequence: number }[];
}): PlanWithStanding {
    serial += 1;
    const id = `plan-${serial}`;
    const transactionId = `tx-${serial}`;
    return {
        outsidePayments: [],
        plan: { accountId: "card", currency: "USD", dateCreated: AT, id, transactionId },
        purchase:
            purchase === null ? null : { amount: 300, date: purchase, id: transactionId, note: `Purchase ${serial}` },
        standing: planStanding(
            rows.map((row) => ({ ...row, fee: 0, id: `${id}-${row.sequence}`, planId: id })),
            paid,
            AT,
            "USD"
        ),
    };
}

const free = (transferId: string, date: Date, amount: number): FreePayment => ({
    date,
    free: amount,
    fromAccountId: "bank",
    toAmount: amount,
    transferId,
});

describe("planAllocations", () => {
    it("splits cuotas across payments, oldest first and never past a payment's free amount", () => {
        const rows = planAllocations(
            [
                { amount: 30, planId: "a" },
                { amount: 30, planId: "b" },
            ],
            [
                { free: 20, transferId: "t1" },
                { free: 30, transferId: "t2" },
            ],
            "USD"
        );

        expect(rows).toStrictEqual([
            { amount: 20, planId: "a", transferId: "t1" },
            { amount: 10, planId: "a", transferId: "t2" },
            { amount: 20, planId: "b", transferId: "t2" },
        ]);
    });

    it("stops at the total free amount", () => {
        const rows = planAllocations([{ amount: 100, planId: "a" }], [{ free: 30, transferId: "t1" }], "USD");

        expect(rows).toStrictEqual([{ amount: 30, planId: "a", transferId: "t1" }]);
    });

    it("merges rows that pay the same plan from the same transfer", () => {
        const rows = planAllocations(
            [
                { amount: 10, planId: "a" },
                { amount: 20, planId: "a" },
            ],
            [{ free: 50, transferId: "t1" }],
            "USD"
        );

        expect(rows).toStrictEqual([{ amount: 30, planId: "a", transferId: "t1" }]);
    });
});

describe("unappliedStatement", () => {
    it("is null while the statement still owes something", () => {
        const plan = planWith({ rows: [{ amount: 40, dueDate: day(2026, 10, 1), sequence: 1 }] });

        expect(
            unappliedStatement(
                { currency: "USD" },
                { cycle: CYCLE, due: 5 },
                [plan],
                [free("t1", day(2026, 11, 1), 40)]
            )
        ).toBeNull();
    });

    it("keeps billed unpaid rows and drops later rows and purchases after the close", () => {
        const billed = planWith({
            rows: [
                { amount: 40, dueDate: day(2026, 10, 1), sequence: 1 },
                { amount: 40, dueDate: day(2026, 11, 20), sequence: 2 },
            ],
        });
        const laterPurchase = planWith({
            purchase: day(2026, 11, 5),
            rows: [{ amount: 40, dueDate: day(2026, 11, 1), sequence: 1 }],
        });
        const alreadyPaid = planWith({
            paid: 40,
            rows: [{ amount: 40, dueDate: day(2026, 11, 1), sequence: 1 }],
        });

        const result = unappliedStatement(
            { currency: "USD" },
            { cycle: CYCLE, due: 0 },
            [laterPurchase, billed, alreadyPaid],
            [free("before", day(2026, 10, 15), 50), free("after", day(2026, 11, 1), 40)]
        );

        expect(result?.cuotas.map((row) => [row.planId, row.sequence])).toStrictEqual([[billed.plan.id, 1]]);
        expect(result?.payments.map((row) => row.transferId)).toStrictEqual(["after"]);
    });

    it("is null when there is nothing to apply or nothing free to apply with", () => {
        const plan = planWith({ rows: [{ amount: 40, dueDate: day(2026, 10, 1), sequence: 1 }] });

        expect(unappliedStatement({ currency: "USD" }, { cycle: CYCLE, due: 0 }, [plan], [])).toBeNull();
        expect(
            unappliedStatement({ currency: "USD" }, { cycle: CYCLE, due: 0 }, [], [free("t1", day(2026, 11, 1), 40)])
        ).toBeNull();
    });
});

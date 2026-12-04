import { describe, expect, it } from "vite-plus/test";

import { prepareLedger } from "@/lib/dashboard-series-ledger";
import { pendingDeletion } from "@/lib/installment-writes";
import type { LedgerBooks } from "@/lib/ledger-books";

import {
    cadenceOf,
    comingRows,
    debtFree,
    freshTarget,
    installmentsSummary,
    liveOrder,
    monthTotals,
    owingAfter,
    planViews,
    visibleRows,
} from "./model";
import type { InstallmentView } from "./model";

const NOW = Date.parse("2026-11-10T15:00:00Z");
const DUE = ["2026-10-01", "2026-11-01", "2026-12-01"] as const;

const envelope = (localId: string) => ({ deletedAt: null, deviceId: "d", localId, seq: 1, updatedAt: 0, userId: "u" });
const account = (localId: string, kind: "asset" | "liability") => ({
    ...envelope(localId),
    currency: "USD",
    initialBalance: 0,
    initialBalanceDate: 0,
    kind,
    name: localId,
});

function ledgerWith({
    allocations = [],
    deleted = [],
    fees = [],
    funding = [],
    outside = [],
    transfers = [],
}: {
    allocations?: [number, string][];
    deleted?: string[];
    fees?: [number, string][];
    funding?: [number, string, string][];
    outside?: [number, string][];
    transfers?: [number, string][];
}) {
    return prepareLedger(
        {
            accounts: [account("card", "liability"), account("checking", "asset")],
            appMeta: [{ key: "timeZone", value: "UTC" }],
            budgetPlans: [],
            budgets: [],
            categories: [],
            exchangeRates: [],
            installmentAllocations: allocations.map(([amount, transferId], index) => ({
                ...envelope(`alloc${index}`),
                amount,
                dateCreated: Date.parse("2026-11-01T12:00:00Z"),
                planId: "plan",
                transferId,
            })),
            installmentPlans: [{ ...envelope("plan"), accountId: "card", dateCreated: 0, transactionId: "desk" }],
            installments: DUE.map((day, index) => ({
                ...envelope(`i${index + 1}`),
                amount: 100,
                deletedAt: deleted.includes(`i${index + 1}`) ? NOW : null,
                dueDate: Date.parse(`${day}T00:00:00Z`),
                planId: "plan",
                sequence: index + 1,
            })),
            mainBudget: [],
            outsideMoves: [],
            outsidePayments: outside.map(([amount, day], index) => ({
                ...envelope(`out${index}`),
                amount,
                amountUsd: amount,
                date: Date.parse(`${day}T12:00:00Z`),
                planId: "plan",
            })),
            savingsGoals: [],
            transactions: [
                {
                    ...envelope("desk"),
                    accountId: "card",
                    amount: 300,
                    amountUsd: 300,
                    categoryId: null,
                    currency: "USD",
                    date: Date.parse("2026-09-01T12:00:00Z"),
                    income: false,
                    note: "Desk",
                },
                ...fees.map(([amount, installmentId], index) => ({
                    ...envelope(`fee${index}`),
                    accountId: "card",
                    amount,
                    amountUsd: amount,
                    categoryId: null,
                    currency: "USD",
                    date: Date.parse("2026-11-05T12:00:00Z"),
                    income: false,
                    installmentId,
                    note: "Late fee",
                })),
            ],
            transfers: [
                ...transfers.map(([amount, day], index) => ({
                    ...envelope(`move${index}`),
                    date: Date.parse(`${day}T12:00:00Z`),
                    fromAccountId: "checking",
                    fromAmount: amount,
                    installmentPlanId: "plan",
                    toAccountId: "card",
                    toAmount: amount,
                })),
                ...funding.map(([amount, day, id]) => ({
                    ...envelope(id),
                    date: Date.parse(`${day}T12:00:00Z`),
                    fromAccountId: "checking",
                    fromAmount: amount,
                    installmentPlanId: null,
                    toAccountId: "card",
                    toAmount: amount,
                    toCurrency: "USD",
                })),
            ],
            // SAFETY: rows carry what the plan reader reads, the validators are not under test.
        } as unknown as LedgerBooks,
        NOW
    );
}

const onlyPlan = (ledger: ReturnType<typeof ledgerWith>) => {
    const [view] = planViews(ledger);
    if (!view) {
        throw new Error("no plan");
    }
    return view;
};

describe("planViews", () => {
    it("credits each row to the payment that finished covering it", () => {
        const view = onlyPlan(ledgerWith({ outside: [[50, "2026-11-02"]], transfers: [[150, "2026-10-01"]] }));
        expect(view.rows.map((row) => [row.status, row.paidFrom])).toEqual([
            ["paid", "checking"],
            ["paid", null],
            ["unpaid", null],
        ]);
        expect([view.paid, view.left, view.next?.id]).toEqual([200, 100, "i3"]);
        expect(view.rows.map((row) => row.paidOn)).toEqual(["2026-10-01", "2026-11-02", null]);
    });

    it("leaves a partly paid row overdue for what it still owes", () => {
        const view = onlyPlan(ledgerWith({ transfers: [[150, "2026-10-01"]] }));
        expect(view.rows[1]).toMatchObject({ covered: 50, overdue: true, remaining: 50, status: "partial" });
        expect(view.overdue).toEqual({ amount: 50, since: "2026-11-01" });
    });

    it("dates the payoff on the payment that finished the last row", () => {
        const view = onlyPlan(ledgerWith({ outside: [[200, "2026-11-05"]], transfers: [[100, "2026-10-01"]] }));
        expect([view.finished, view.paidOff, view.left]).toEqual([true, "2026-11-05", 0]);
    });

    it("keeps one history row when two allocations fund the plan from one transfer", () => {
        const view = onlyPlan(
            ledgerWith({
                allocations: [
                    [60, "fund"],
                    [40, "fund"],
                ],
                funding: [[150, "2026-10-15", "fund"]],
            })
        );
        expect(view.left).toBe(200);
        expect(view.payments).toHaveLength(1);
        expect(view.payments[0]).toMatchObject({ amount: 100, day: "2026-10-15", from: "checking", id: "fund" });
    });

    it("keeps a pinned target only while it is still the row the plan pays next", () => {
        const views = planViews(ledgerWith({ transfers: [[100, "2026-10-01"]] }));
        expect(freshTarget(views, "plan", "i1")).toBeNull();
        expect(freshTarget(views, "plan", "i2")?.id).toBe("i2");
    });
});

describe("installmentsSummary", () => {
    it("counts overdue rows in the next 30 days, and leaves paid ones out", () => {
        const ledger = ledgerWith({ transfers: [[150, "2026-10-01"]] });
        const { overdue, soon } = installmentsSummary(ledger, planViews(ledger));
        expect(soon.rows.map(({ row }) => row.id)).toEqual(["i2", "i3"]);
        expect(soon.amount).toBe(150);
        expect(overdue?.amount).toBe(50);
    });

    it("sweeps every open row due by the end of this month, late months included", () => {
        const ledger = ledgerWith({});
        const { dueMonth } = installmentsSummary(ledger, planViews(ledger));
        expect(dueMonth).toEqual({ count: 2, late: 2, total: 200 });
    });

    it("keeps a paid-off order in what was paid and in the total it was paid from", () => {
        const ledger = ledgerWith({ outside: [[300, "2026-11-05"]] });
        const { paid, scheduled, left } = installmentsSummary(ledger, planViews(ledger));
        expect([paid, scheduled, left]).toEqual([300, 300, 0]);
    });
});

describe("cadenceOf", () => {
    it("reads month ends clamped to short months as monthly", () => {
        expect(cadenceOf(["2027-01-31", "2027-02-28", "2027-03-31"])).toEqual({ kind: "monthly" });
    });

    it("tells twice a month apart from a fixed gap", () => {
        expect(cadenceOf(["2026-11-15", "2026-11-30", "2026-12-15", "2026-12-31"])).toEqual({ kind: "semimonthly" });
        expect(cadenceOf(["2026-11-01", "2026-11-15", "2026-11-29"])).toEqual({ every: 14, kind: "days" });
    });
});

describe("month strip", () => {
    const coming = (day: string, remaining: number) =>
        ({
            plan: { currency: "USD", finished: false, name: day, rows: [] },
            row: { day, remaining },
        }) as unknown as Parameters<typeof monthTotals>[0][number];

    it("walks the month edges from the ledger's today, carrying the overdue rows into every cell", () => {
        const totals = monthTotals(
            [coming("2026-11-28", 40), coming("2026-11-30", 20), coming("2026-12-15", 60), coming("2027-01-01", 10)],
            "2026-11-30",
            3
        );
        expect(totals).toEqual([
            { key: "2026-11", late: 40, total: 60 },
            { key: "2026-12", late: 40, total: 100 },
            { key: "2027-01", late: 40, total: 50 },
        ]);
    });

    it("carries late rows from earlier months into each month's cell", () => {
        const totals = monthTotals(
            [coming("2026-10-05", 15), coming("2026-11-28", 40), coming("2026-12-15", 60)],
            "2026-11-30",
            2
        );
        expect(totals).toEqual([
            { key: "2026-11", late: 55, total: 55 },
            { key: "2026-12", late: 55, total: 115 },
        ]);
    });

    it("shows the selected month's visible rows in its tab count and its strip total", () => {
        const today = "2026-02-10";
        const rows = [coming("2026-01-20", 95), coming("2026-02-20", 100), coming("2026-03-20", 110)];
        expect(visibleRows(rows, "2026-03", today).map(({ row }) => row.remaining)).toStrictEqual([95, 110]);
        expect(monthTotals(rows, today, 3)[1]).toEqual({ key: "2026-03", late: 95, total: 205 });
    });

    it("reads the strip's last month and the plan's last open day", () => {
        const long = {
            finished: false,
            name: "Desk",
            rows: [
                { day: "2026-12-01", remaining: 100 },
                { day: "2027-07-01", remaining: 50 },
            ],
        } as unknown as Parameters<typeof comingRows>[0][number];
        const rows = comingRows([long]);
        expect(rows.map(({ row }) => row.day)).toEqual(["2026-12-01", "2027-07-01"]);
        expect(debtFree(rows)).toBe("2027-07-01");
        expect(debtFree([])).toBeNull();
    });

    it("rounds each cell at the main currency's decimals, not at two", () => {
        const totals = monthTotals(
            [coming("2026-11-05", 0.1), coming("2026-11-06", 0.2), coming("2026-11-07", 0.001)],
            "2026-11-30",
            1,
            ({ row }) => row.remaining,
            3
        );
        expect(totals).toStrictEqual([{ key: "2026-11", late: 0.301, total: 0.301 }]);
    });

    it("adds what several currencies convert to before rounding the cell", () => {
        const totals = monthTotals(
            [coming("2026-11-05", 0.0006), coming("2026-11-07", 0.0006)],
            "2026-11-30",
            1,
            ({ row }) => row.remaining,
            3
        );
        // Summed first, 0.0012 rounds to 0.001; rounding each at three decimals would read 0.002.
        expect(totals[0]).toMatchObject({ total: 0.001 });
    });
});

describe("live row order", () => {
    it("numbers the rows left on the plan and calls only the last one last", () => {
        const view = onlyPlan(ledgerWith({ deleted: ["i1"] }));
        const order = liveOrder(view);
        expect(view.rows.map((row) => row.id)).toStrictEqual(["i2", "i3"]);
        expect(order.get("i2")).toStrictEqual({ index: 1, last: false, total: 2 });
        expect(order.get("i3")).toStrictEqual({ index: 2, last: true, total: 2 });
    });
});

describe("pay preview", () => {
    const installment = (id: string, day: string, amount: number, sequence: number, fee = 0, at = `${day}T00:00:00Z`) =>
        ({
            amount,
            covered: 0,
            day,
            dueAt: Date.parse(at),
            fee,
            id,
            remaining: amount,
            sequence,
            status: "unpaid",
        }) as unknown as InstallmentView;
    const rows = [
        installment("one", "2026-12-01", 100, 1),
        installment("two", "2027-01-01", 100, 2),
        installment("three", "2027-02-01", 100, 3),
    ];
    const view = (paid = 0, list = rows) => ({ currency: "USD", paid, rows: list });

    it("names the first row a part payment still leaves owing", () => {
        expect(owingAfter(view(), 50)).toMatchObject({ id: "one", remaining: 50 });
    });

    it("orders two cuotas on one ledger day by their stored instants", () => {
        const sameDay = [
            installment("one", "2026-12-01", 100, 1, 0, "2026-12-01T18:00:00Z"),
            installment("two", "2026-12-01", 40, 2, 0, "2026-12-01T09:00:00Z"),
        ];
        expect(owingAfter(view(0, sameDay), 40)).toMatchObject({ id: "one", remaining: 100 });
    });

    it("moves to the next row when the amount covers this one whole", () => {
        expect(owingAfter(view(), 200)).toMatchObject({ id: "three", remaining: 100 });
    });

    it("shows no next row once the amount covers everything", () => {
        expect(owingAfter(view(), 300)).toBeNull();
    });

    it("adds a fee to the row it lands on before pouring the payment", () => {
        expect(owingAfter(view(), 200, { add: 10, id: "two" })).toMatchObject({ id: "two", remaining: 10 });
    });

    it("pours the plan's whole paid total when a removed fee frees an earlier overpayment", () => {
        // 115 paid toward a 100 row with a 20 fee leaves 5; removing the fee frees 15, and adding 10 carries 25
        // into the next row. The preview must match the ledger's oldest-first allocation, not this payment alone.
        const feeRow = [installment("one", "2026-12-01", 100, 1, 20), installment("two", "2027-01-01", 100, 2)];
        expect(owingAfter(view(115, feeRow), 10, { add: -20, id: "one" })).toMatchObject({
            id: "two",
            remaining: 75,
        });
    });
});

describe("pendingDeletion", () => {
    it("keeps paid rows, shrinks a partly paid one to what covered it, and drops the rest", () => {
        const ledger = ledgerWith({ transfers: [[150, "2026-10-01"]] });
        const rows = pendingDeletion(ledger.books, onlyPlan(ledger), NOW);
        expect(
            rows.map((row) => [row.localId, row.deletedAt, row.table === "installments" && row.fields.amount])
        ).toEqual([
            ["i2", null, 50],
            ["i3", NOW, 100],
        ]);
    });

    it("keeps the late fee on a dropped row as a plain charge", () => {
        const ledger = ledgerWith({ fees: [[5, "i2"]], transfers: [[100, "2026-10-01"]] });
        const rows = pendingDeletion(ledger.books, onlyPlan(ledger), NOW);
        expect(rows.find((row) => row.localId === "fee0")).toMatchObject({
            deletedAt: null,
            fields: { installmentId: null },
        });
    });

    it("drops a plan with nothing paid whole and keeps its transfers as plain ones", () => {
        const ledger = ledgerWith({ transfers: [[0, "2026-10-01"]] });
        const rows = pendingDeletion(ledger.books, onlyPlan(ledger), NOW);
        expect(rows.find((row) => row.table === "transfers")?.fields).toMatchObject({ installmentPlanId: null });
        expect(rows.find((row) => row.table === "installmentPlans")?.deletedAt).toBe(NOW);
        expect(rows.filter((row) => row.table === "installments")).toHaveLength(3);
    });
});

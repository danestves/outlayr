import { describe, expect, it } from "vite-plus/test";

import { planViews } from "@/components/dashboard/installments/model";
import { prepareLedger } from "@/lib/dashboard-series-ledger";
import { freePayments } from "@/lib/installment-allocations";
import { allocatedPayment } from "@/lib/installment-writes";
import type { LedgerBooks } from "@/lib/ledger-books";

const NOW = Date.parse("2026-11-10T15:00:00Z");
const DUE = ["2026-10-01", "2026-11-01", "2026-12-01"] as const;

const envelope = (localId: string) => ({ deletedAt: null, deviceId: "d", localId, seq: 1, updatedAt: 0, userId: "u" });

const transfer = (localId: string, day: string, amount: number, change: Record<string, unknown> = {}) => ({
    ...envelope(localId),
    date: Date.parse(`${day}T12:00:00Z`),
    fromAccountId: "checking",
    fromAmount: amount,
    installmentPlanId: null,
    toAccountId: "card",
    toAmount: amount,
    toCurrency: "USD",
    ...change,
});

function ledgerWith({
    allocations = [],
    transfers = [],
}: {
    allocations?: [number, string][];
    transfers?: ReturnType<typeof transfer>[];
}) {
    return prepareLedger(
        {
            accounts: [
                {
                    ...envelope("card"),
                    currency: "USD",
                    initialBalance: 0,
                    initialBalanceDate: 0,
                    kind: "liability",
                    name: "card",
                },
                {
                    ...envelope("checking"),
                    currency: "USD",
                    initialBalance: 0,
                    initialBalanceDate: 0,
                    kind: "asset",
                    name: "checking",
                },
            ],
            appMeta: [{ key: "timeZone", value: "UTC" }],
            budgetPlans: [],
            budgets: [],
            categories: [],
            exchangeRates: [],
            installmentAllocations: allocations.map(([amount, transferId], index) => ({
                ...envelope(`alloc${index}`),
                amount,
                dateCreated: Date.parse("2026-10-05T12:00:00Z"),
                planId: "plan",
                transferId,
            })),
            installmentPlans: [{ ...envelope("plan"), accountId: "card", dateCreated: 0, transactionId: "desk" }],
            installments: DUE.map((day, index) => ({
                ...envelope(`i${index + 1}`),
                amount: 100,
                dueDate: Date.parse(`${day}T00:00:00Z`),
                planId: "plan",
                sequence: index + 1,
            })),
            mainBudget: [],
            outsideMoves: [],
            outsidePayments: [],
            savingsGoals: [],
            transactionSplits: [],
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
            ],
            transfers,
            // SAFETY: rows carry what the plan reader reads, the validators are not under test.
        } as unknown as LedgerBooks,
        NOW
    );
}

describe("freePayments", () => {
    it("offers only live, untagged transfers into the plan's account after the purchase, newest first", () => {
        const ledger = ledgerWith({
            allocations: [
                [50, "part"],
                [50, "spent"],
            ],
            transfers: [
                transfer("early", "2026-08-01", 80),
                transfer("future", "2026-12-01", 80),
                transfer("tagged", "2026-10-01", 80, { installmentPlanId: "plan" }),
                transfer("euro", "2026-10-02", 80, { toCurrency: "EUR" }),
                transfer("elsewhere", "2026-10-03", 80, { toAccountId: "checking" }),
                transfer("spent", "2026-10-06", 50),
                transfer("part", "2026-10-04", 150),
                transfer("z-tie", "2026-10-04", 20),
                transfer("a-tie", "2026-10-04", 20),
                transfer("newest", "2026-10-10", 40),
            ],
        });
        expect(freePayments(ledger.books, "plan", NOW).map(({ free, transferId }) => [transferId, free])).toStrictEqual(
            [
                ["newest", 40],
                ["a-tie", 20],
                ["part", 100],
                ["z-tie", 20],
            ]
        );
    });
});

describe("allocatedPayment", () => {
    it("pays only the covered installment", () => {
        const ledger = ledgerWith({ transfers: [transfer("fund", "2026-10-01", 100)] });
        const row = allocatedPayment({ id: "plan" }, { amount: 100, transferId: "fund" }, "alloc1", NOW);
        const books: LedgerBooks = {
            ...ledger.books,
            // SAFETY: the allocator reads the row's fields, and prepareLedger's fixture is already loose.
            installmentAllocations: [
                ...ledger.books.installmentAllocations,
                { ...envelope("alloc1"), ...row.fields } as unknown as LedgerBooks["installmentAllocations"][number],
            ],
        };
        const [view] = planViews({ ...ledger, books });
        expect(view?.rows.map((each) => each.status)).toStrictEqual(["paid", "unpaid", "unpaid"]);
        expect([view?.paid, view?.left, view?.next?.id]).toStrictEqual([100, 200, "i2"]);
    });
});

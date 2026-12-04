import { describe, expect, it } from "vite-plus/test";

import { installmentAllocations } from "./installment-allocations";
import type { AllocationPlan, AllocationRow, AllocationTransfer } from "./installment-allocations";

const AT = new Date(2026, 9, 1);
const plan = (id: string, accountId = "card"): AllocationPlan => ({ accountId, id });
const transfer = (overrides: Partial<AllocationTransfer> = {}): AllocationTransfer => ({
    date: AT,
    fromAccountId: "bank",
    id: "transfer",
    installmentPlanId: null,
    toAccountId: "card",
    toAmount: 100,
    toCurrency: "USD",
    ...overrides,
});
const allocation = (
    id: string,
    planId: string,
    amount: number,
    overrides: Partial<AllocationRow> = {}
): AllocationRow => ({ amount, dateCreated: AT, id, planId, transferId: "transfer", ...overrides });

describe("installmentAllocations", () => {
    it("caps what each transfer pays, oldest allocation first", () => {
        const standing = installmentAllocations(
            [plan("first"), plan("second")],
            [transfer({ toAmount: 100 })],
            [
                allocation("b", "second", 60, { dateCreated: new Date(2026, 9, 2) }),
                allocation("a", "first", 60, { dateCreated: new Date(2026, 9, 1) }),
            ]
        );

        expect(standing.paidByPlan.get("first")).toBe(60);
        expect(standing.paidByPlan.get("second")).toBe(40);
        expect(standing.freeByTransfer.get("transfer")).toBe(0);
        expect(standing.applied.map((row) => [row.planId, row.amount])).toStrictEqual([
            ["first", 60],
            ["second", 40],
        ]);
    });

    it("counts nothing from a transfer in another currency than the plan's account", () => {
        const standing = installmentAllocations(
            [{ accountId: "card", currency: "JPY", id: "yen plan" }],
            [transfer({ toAmount: 100, toCurrency: "USD" })],
            [allocation("a", "yen plan", 50)]
        );

        expect(standing.paidByPlan.get("yen plan")).toBeUndefined();
        expect(standing.freeByTransfer.get("transfer")).toBe(100);
    });

    it("breaks a dateCreated tie by id", () => {
        const standing = installmentAllocations(
            [plan("first"), plan("second")],
            [transfer({ toAmount: 100 })],
            [allocation("b", "second", 60), allocation("a", "first", 60)]
        );

        expect(standing.paidByPlan.get("first")).toBe(60);
        expect(standing.paidByPlan.get("second")).toBe(40);
    });

    it("counts nothing from a dead, tagged or other-account transfer", () => {
        const standing = installmentAllocations(
            [plan("card plan")],
            [
                transfer({ deletedAt: AT, id: "dead", toAmount: 500 }),
                transfer({ id: "tagged", installmentPlanId: "card plan", toAmount: 500 }),
                transfer({ id: "wrong", toAccountId: "other", toAmount: 500 }),
            ],
            [
                allocation("a", "card plan", 10, { transferId: "dead" }),
                allocation("b", "card plan", 10, { transferId: "tagged" }),
                allocation("c", "card plan", 10, { transferId: "wrong" }),
            ]
        );

        expect(standing.paidByPlan.size).toBe(0);
        expect(standing.applied).toStrictEqual([]);
        expect(standing.freeByTransfer.has("dead")).toBeFalsy();
        expect(standing.freeByTransfer.has("tagged")).toBeFalsy();
        expect(standing.freeByTransfer.get("wrong")).toBe(500);
    });

    it("keeps its sums in whole minor units", () => {
        const standing = installmentAllocations(
            [plan("first", "yen"), plan("second", "yen")],
            [transfer({ toAccountId: "yen", toAmount: 100, toCurrency: "JPY" })],
            [allocation("a", "first", 33.4, { transferId: "transfer" }), allocation("b", "second", 66.7)]
        );

        expect(standing.paidByPlan.get("first")).toBe(33);
        expect(standing.paidByPlan.get("second")).toBe(67);
        expect(standing.freeByTransfer.get("transfer")).toBe(0);
        expect(standing.applied.map((row) => row.amount)).toStrictEqual([33, 67]);
    });

    it("does not drift when cents are added in float", () => {
        const standing = installmentAllocations(
            [plan("first"), plan("second")],
            [transfer({ toAmount: 0.3 })],
            [allocation("a", "first", 0.1), allocation("b", "second", 0.2)]
        );

        expect(standing.paidByPlan.get("first")).toBe(0.1);
        expect(standing.paidByPlan.get("second")).toBe(0.2);
        expect(standing.freeByTransfer.get("transfer")).toBe(0);
    });
});

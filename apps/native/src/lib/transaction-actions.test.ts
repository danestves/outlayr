import { describe, expect, it, vi } from "vite-plus/test";

import type { TransactionRowActions } from "@/domain/transaction-actions";
import type { TranslateFn } from "@/i18n/context";

import { transactionMenuItems } from "./transaction-actions";

const t: TranslateFn = (key) => key;

function items(actions: TransactionRowActions, overrides: Partial<Parameters<typeof transactionMenuItems>[0]> = {}) {
    return transactionMenuItems({
        actions,
        onDelete: vi.fn(),
        onEdit: vi.fn(),
        onLogAgain: vi.fn(),
        onStopRecurring: vi.fn(),
        t,
        ...overrides,
    });
}

describe("transactionMenuItems", () => {
    it("leaves only Edit when every guard is closed", () => {
        const guarded: TransactionRowActions = { canDelete: false, canLogAgain: false, canStopRecurring: false };
        expect(items(guarded).map((item) => item.id)).toStrictEqual(["edit"]);
    });
});

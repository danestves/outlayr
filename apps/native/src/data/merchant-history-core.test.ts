import { merchantKey } from "@outlayr/money/merchant-key";
import * as Effect from "effect/Effect";
import { beforeEach, describe, expect, it } from "vite-plus/test";

import type { Database } from "@/db/client";
import { categories, transactions } from "@/db/schema";
import { migratedDatabase } from "@/db/test-database";

import {
    merchantDetailRows,
    recentMerchantNotesQuery,
    recentMerchants,
    rememberedCategoryFor,
} from "./merchant-history-core";

let db: Database;
let clock = 0;

function log(
    note: string,
    categoryId: string | null,
    options: { accountId?: string; income?: boolean; deleted?: boolean; feeForId?: string; transferId?: string } = {}
): void {
    clock += 1;
    const date = new Date(clock * 1000);
    const income = options.income ?? false;
    if (categoryId != null) {
        db.insert(categories)
            .values({ id: categoryId, income, name: categoryId, sortOrder: 0, updatedAt: date })
            .onConflictDoNothing()
            .run();
    }
    db.insert(transactions)
        .values({
            accountId: options.accountId ?? null,
            amount: 10,
            categoryId,
            date,
            day: date,
            deletedAt: options.deleted === true ? date : null,
            feeForId: options.feeForId ?? null,
            id: `tx-${clock}`,
            income,
            month: date,
            note,
            transferId: options.transferId ?? null,
            updatedAt: date,
        })
        .run();
}

function remembered(name: string, income = false): Promise<string | null> {
    return Effect.runPromise(rememberedCategoryFor(db, merchantKey(name), income));
}

beforeEach(() => {
    db = migratedDatabase();
    clock = 0;
});

describe("reading a merchant's category back out of the ledger", () => {
    it("matches an accented merchant typed without accents", async () => {
        // The reason the lookup reads a recency window instead of narrowing with
        // SQL LIKE: SQLite would not fold "Panadería" onto the normalised key.
        log("Panadería La Mejor", "food");
        await expect(remembered("Panaderia La Mejor")).resolves.toBe("food");
    });

    it("does not answer with a category from the other side of the ledger", async () => {
        log("Acme", "salary", { income: true });
        await expect(remembered("Acme", false)).resolves.toBeNull();
        await expect(remembered("Acme", true)).resolves.toBe("salary");
    });

    it("ignores deleted entries", async () => {
        log("Netflix", "entertainment", { deleted: true });
        await expect(remembered("Netflix")).resolves.toBeNull();
    });
});

/** The names the "recently" cluster would offer, most recent first. */
async function recent(limit = 6, income = false): Promise<string[]> {
    return recentMerchants(await recentMerchantNotesQuery(db, income), limit);
}

describe("reading the merchants this ledger already knows", () => {
    it("ignores deleted entries", async () => {
        log("Netflix", "entertainment", { deleted: true });
        await expect(recent()).resolves.toStrictEqual([]);
    });
});

describe("the entries a selected entry's history lists", () => {
    const rows = [
        { id: "a", note: "Panadería La Mejor" },
        { id: "b", note: "Panaderia La Mejor" },
        { id: "c", note: "Netflix" },
        { id: "d", note: "PANADERIA la mejor" },
        { id: "e", note: "Panaderia La Mejor" },
        { id: "f", note: "Panaderia La Mejor" },
    ];

    it("folds accents and case onto one merchant and skips the selected entry", () => {
        const matches = merchantDetailRows(rows, merchantKey("Panaderia La Mejor"), "b");
        expect(matches.map((row) => row.id)).toStrictEqual(["a", "d", "e", "f"]);
    });

    it("stops at the limit", () => {
        expect(merchantDetailRows(rows, merchantKey("Panaderia La Mejor"), "a", 2).map((row) => row.id)).toStrictEqual([
            "b",
            "d",
        ]);
    });
});

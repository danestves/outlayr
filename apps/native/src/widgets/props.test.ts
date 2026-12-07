import BetterSqlite3 from "better-sqlite3";
import * as Effect from "effect/Effect";
import { describe, expect, it } from "vite-plus/test";

import type { SpendDb } from "@/data/budget-spent";
import { budgets, categories, mainBudget, transactionSplits, transactions } from "@/db/schema";
import { testSpendDb } from "@/db/test-database";

import { buildWidgetProps as buildProps } from "./props";

const buildWidgetProps = (db: SpendDb, now: Date) => Effect.runPromise(buildProps(db, now));

function makeDb(): SpendDb {
    const sqlite = new BetterSqlite3(":memory:");
    sqlite.exec(`
		CREATE TABLE appMeta (
			key text PRIMARY KEY NOT NULL,
			value text
		);
		CREATE TABLE exchangeRates (
			quote text NOT NULL,
			rateType text NOT NULL,
			date text NOT NULL,
			rate real NOT NULL,
			source text NOT NULL,
			fetchedAt integer NOT NULL,
			PRIMARY KEY (quote, rateType, date)
		);
		CREATE TABLE categories (
			id text PRIMARY KEY NOT NULL,
			name text,
			color text DEFAULT '#FFFFFF',
			icon text,
			emoji text,
			income integer NOT NULL DEFAULT 0,
			sortOrder integer NOT NULL DEFAULT 0,
			dateCreated integer,
			parentId text,
			preset text, customName integer NOT NULL DEFAULT 0,
			updatedAt integer NOT NULL,
			deletedAt integer
		);
		CREATE TABLE budgets (
			id text PRIMARY KEY NOT NULL,
			name text,
			amount real NOT NULL,
			type integer NOT NULL,
			startDate integer,
			dateCreated integer,
			green integer NOT NULL DEFAULT 0,
			rollover integer NOT NULL DEFAULT 0,
			currency text,
			amountUsd real,
			categoryId text UNIQUE,
			updatedAt integer NOT NULL,
			deletedAt integer
		);
		CREATE TABLE mainBudget (
			id text PRIMARY KEY NOT NULL,
			name text,
			amount real NOT NULL,
			type integer NOT NULL,
			startDate integer,
			dateCreated integer,
			green integer NOT NULL DEFAULT 0,
			rollover integer NOT NULL DEFAULT 0,
			currency text,
			amountUsd real,
			updatedAt integer NOT NULL,
			deletedAt integer
		);
		CREATE TABLE transactions (
			createdBy text,
			id text PRIMARY KEY NOT NULL,
			amount real NOT NULL,
			income integer NOT NULL,
			currency text,
			note text NOT NULL DEFAULT '',
			details text,
			date integer NOT NULL,
			day integer NOT NULL,
			month integer NOT NULL,
			icon text,
			emoji text,
			customColor text,
			imageColor text,
			imageUri text,
			imageKey text,
			onceRecurring integer NOT NULL DEFAULT 0,
			recurringType integer NOT NULL DEFAULT 0,
			recurringCoefficient integer NOT NULL DEFAULT 1,
			recurringEndDate integer,
			recurringAnchorDay integer,
			reminderLeadDays integer,
			categoryId text,
			accountId text,
			amountUsd real,
			exchangeRate real,
			exchangeRateType text,
			transferId text,
			feeForId text,
			feeRate real,
			paidVia text,
			receipt text,
			installmentId text,
			restoredAt integer,
			uncleared integer NOT NULL DEFAULT 0,
			unreviewed integer NOT NULL DEFAULT 0,
			updatedAt integer NOT NULL,
			deletedAt integer
		);
		CREATE TABLE transactionSplits (
			amount real NOT NULL,
			categoryId text,
			deletedAt integer,
			id text PRIMARY KEY NOT NULL,
			sortOrder integer NOT NULL DEFAULT 0,
			transactionId text NOT NULL,
			updatedAt integer NOT NULL
		);
	`);
    return testSpendDb(sqlite);
}

const NOW = new Date(Date.UTC(2026, 6, 28, 12));

describe("the Ledger widget's entries", () => {
    it("quotes an entry it cannot value in the currency it was kept in", async () => {
        const db = makeDb();
        await db.insert(categories).values({
            color: "#FF0000",
            id: "cat-1",
            income: false,
            name: "Food",
            updatedAt: NOW,
        });
        await db.insert(transactions).values({
            amount: 12_000,
            categoryId: "cat-1",
            currency: "JPY",
            date: NOW,
            day: NOW,
            id: "t1",
            income: false,
            month: NOW,
            note: "Ramen",
            updatedAt: NOW,
        });

        const props = await buildWidgetProps(db, NOW);

        expect(props.Ledger.entries).toHaveLength(1);
        expect(props.Ledger.entries[0]?.amount).toBe("¥12,000");
    });

    it("states an entry it can value in the display currency, like the headers above it", async () => {
        const db = makeDb();
        await db.insert(transactions).values({
            amount: 8770,
            amountUsd: 9.96,
            currency: "VES",
            date: NOW,
            day: NOW,
            id: "t1",
            income: false,
            month: NOW,
            note: "Farmatodo",
            updatedAt: NOW,
        });

        const props = await buildWidgetProps(db, NOW);

        expect(props.Ledger.entries[0]?.amount).toBe("$9.96");
        expect(props.Ledger.headers.today.spent.amount).toBe("$9.96");
    });

    it("falls back to the ledger's currency when the entry named none", async () => {
        const db = makeDb();
        await db.insert(transactions).values({
            amount: 18.5,
            currency: null,
            date: NOW,
            day: NOW,
            id: "t1",
            income: false,
            month: NOW,
            note: "Coffee",
            updatedAt: NOW,
        });
        const props = await buildWidgetProps(db, NOW);

        expect(props.Ledger.entries[0]?.amount).toBe("$18.50");
    });

    it("keeps a split entry whole in the ledger while its parts feed the category slices", async () => {
        const db = makeDb();
        await db.insert(categories).values([
            { id: "food", income: false, name: "Food", updatedAt: NOW },
            { id: "home", income: false, name: "Home", updatedAt: NOW },
        ]);
        await db.insert(transactions).values({
            amount: 100,
            categoryId: "food",
            date: NOW,
            day: NOW,
            id: "t1",
            income: false,
            month: NOW,
            note: "Run",
            updatedAt: NOW,
        });
        await db.insert(transactionSplits).values([
            { amount: 70, categoryId: "food", id: "p1", sortOrder: 0, transactionId: "t1", updatedAt: NOW },
            { amount: 30, categoryId: "home", id: "p2", sortOrder: 1, transactionId: "t1", updatedAt: NOW },
        ]);

        const props = await buildWidgetProps(db, NOW);
        const { slices } = props.Insights.windows.month;

        expect(props.Ledger.entries).toHaveLength(1);
        expect(props.Ledger.entries[0]?.amount).toBe("$100.00");
        expect(props.Log.todaySpent).toBe("$100.00");
        expect(slices.map((slice) => [slice.name, slice.amount])).toStrictEqual([
            ["Food", "$70.00"],
            ["Home", "$30.00"],
        ]);
    });
});

describe("the Budget widget's selections", () => {
    async function withBudgets(overall: boolean): Promise<SpendDb> {
        const db = makeDb();
        await db.insert(categories).values([
            { id: "cat-1", income: false, name: "Food", updatedAt: NOW },
            { id: "cat-2", income: false, name: "Transit", updatedAt: NOW },
        ]);
        if (overall) {
            await db.insert(mainBudget).values({
                amount: 1000,
                id: "main",
                name: "Overall Budget",
                startDate: new Date(Date.UTC(2026, 6, 1)),
                type: 3,
                updatedAt: NOW,
            });
        }
        await db.insert(budgets).values([
            {
                amount: 100,
                categoryId: "cat-1",
                id: "b-food",
                startDate: new Date(Date.UTC(2026, 6, 1)),
                type: 3,
                updatedAt: NOW,
            },
            {
                amount: 100,
                categoryId: "cat-2",
                id: "b-transit",
                startDate: new Date(Date.UTC(2026, 6, 1)),
                type: 3,
                updatedAt: NOW,
            },
        ]);
        await db.insert(transactions).values([
            {
                amount: 90,
                categoryId: "cat-1",
                date: NOW,
                day: NOW,
                id: "t1",
                income: false,
                month: NOW,
                note: "Groceries",
                updatedAt: NOW,
            },
            {
                amount: 10,
                categoryId: "cat-2",
                date: NOW,
                day: NOW,
                id: "t2",
                income: false,
                month: NOW,
                note: "Bus",
                updatedAt: NOW,
            },
        ]);
        return db;
    }

    it("publishes the overall and the closest-to-its-limit budget side by side", async () => {
        const props = await buildWidgetProps(await withBudgets(true), NOW);

        expect(props.Budget.views.overall.name).toBe("Overall Budget");
        expect(props.Budget.views.worst.name).toBe("Food");
        expect(props.Budget.views.auto).toStrictEqual(props.Budget.views.overall);
    });

    it("names the same budget the Budgets screen ranks first", async () => {
        const db = await withBudgets(false);
        await db.insert(categories).values({ id: "cat-3", income: false, name: "Tips", updatedAt: NOW });
        await db.insert(budgets).values({
            amount: 10,
            categoryId: "cat-3",
            id: "b-tips",
            startDate: new Date(Date.UTC(2026, 6, 1)),
            type: 3,
            updatedAt: NOW,
        });
        // Food: 110 of 100, $10 over (1.1x). Tips: 12 of 10, $2 over (1.2x).
        await db.insert(transactions).values([
            {
                amount: 20,
                categoryId: "cat-1",
                date: NOW,
                day: NOW,
                id: "t3",
                income: false,
                month: NOW,
                note: "More groceries",
                updatedAt: NOW,
            },
            {
                amount: 12,
                categoryId: "cat-3",
                date: NOW,
                day: NOW,
                id: "t4",
                income: false,
                month: NOW,
                note: "Tip",
                updatedAt: NOW,
            },
        ]);

        const props = await buildWidgetProps(db, NOW);

        expect(props.Budget.views.worst.name).toBe("Food");
    });

    it("gives a rollover budget the limit it carried forward, as the Budgets screen does", async () => {
        const db = makeDb();
        await db.insert(categories).values({ id: "cat-1", income: false, name: "Food", updatedAt: NOW });
        await db.insert(budgets).values({
            amount: 100,
            categoryId: "cat-1",
            dateCreated: new Date(2026, 5, 1),
            id: "b-food",
            rollover: true,
            startDate: new Date(2026, 5, 1),
            type: 3,
            updatedAt: NOW,
        });
        const june = new Date(2026, 5, 10);
        await db.insert(transactions).values([
            {
                amount: 40,
                categoryId: "cat-1",
                date: june,
                day: june,
                id: "t1",
                income: false,
                month: june,
                updatedAt: NOW,
            },
            {
                amount: 120,
                categoryId: "cat-1",
                date: NOW,
                day: NOW,
                id: "t2",
                income: false,
                month: NOW,
                updatedAt: NOW,
            },
        ]);

        const props = await buildWidgetProps(db, NOW);

        expect(props.Budget.views.worst).toMatchObject({ limit: "$160", over: false, remaining: "$40.00" });
    });
});

describe("the watch's last 7 days", () => {
    it("totals each day's spending, oldest first, ending today", async () => {
        const db = makeDb();
        const daysAgo = (days: number) => new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() - days, 7);
        const rows = [
            { amount: 10, days: 0, id: "today", income: false },
            { amount: 50, days: 0, id: "salary", income: true },
            { amount: 20, days: 1, id: "yesterday", income: false },
            { amount: 5, days: 6, id: "first", income: false },
            { amount: 100, days: 7, id: "outside", income: false },
        ];
        await db.insert(transactions).values(
            rows.map(({ amount, days, id, income }) => ({
                amount,
                currency: "USD",
                date: daysAgo(days),
                day: daysAgo(days),
                id,
                income,
                month: daysAgo(days),
                note: "",
                updatedAt: NOW,
            }))
        );

        const { week } = await buildWidgetProps(db, NOW);

        expect(week.days.map((day) => day.value)).toStrictEqual([5, 0, 0, 0, 0, 20, 10]);
        expect(week.days.map((day) => day.label)).toStrictEqual(["W", "T", "F", "S", "S", "M", "T"]);
        expect(week.average).toBe("$5");
    });
});

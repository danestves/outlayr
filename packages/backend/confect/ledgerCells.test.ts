/// <reference types="vite/client" />

import { compareLedgerCells, LEDGER_CELLS_VERSION, ledgerCellsOf } from "@outlayr/money/ledger-cells";
import { accountBalances, rateTableOf } from "@outlayr/money/ledger-view";
import { fixedOffset } from "@outlayr/money/ledger-zone";
import revenuecatTest from "convex-revenuecat/test";
import { convexTest } from "convex-test";
import type { TestConvex } from "convex-test";
import type { FunctionArgs, FunctionReturnType } from "convex/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { api, internal } from "../convex/_generated/api";
import schema from "../convex/schema";
import type { AccountsDoc, TransactionsDoc } from "./_generated/docs";
import { SYNCED_TABLES } from "./lib/syncTables";
import { authenticatedAs, seedProUser } from "./test.helpers";
import type { SeededIdentity } from "./test.helpers";

function harness() {
    const t = convexTest(schema, modules);
    revenuecatTest.register(t);
    return t;
}

const modules = import.meta.glob("../convex/**/*.ts");

type TestClient = TestConvex<typeof schema>;
type PushRow = FunctionArgs<typeof api.sync.push>["rows"][number];
type PulledRow = NonNullable<FunctionReturnType<typeof api.sync.pullSinceV2>>["rows"][number];
type TransactionArm = Extract<PushRow, { table: "transactions" }>;
type AccountArm = Extract<PushRow, { table: "accounts" }>;

const DAY_MS = 86_400_000;
const FIRST_DAY = Date.UTC(2026, 0, 25);
const DAYS = 60;
const LOCAL_IDS = [
    "entry-1",
    "entry-2",
    "entry-3",
    "entry-4",
    "entry-5",
    "transfer-1",
    "transfer-2",
    "payment-1",
    "move-1",
];

const MANY_IDS = [
    ...Array.from({ length: 40 }, (_, index) => `entry-${index}`),
    ...Array.from({ length: 10 }, (_, index) => `transfer-${index}`),
    ...Array.from({ length: 5 }, (_, index) => `payment-${index}`),
    ...Array.from({ length: 5 }, (_, index) => `move-${index}`),
];

const holder = (localId: string, currency: string): PushRow => ({
    deletedAt: null,
    fields: {
        currency,
        customColor: null,
        dateCreated: FIRST_DAY,
        emoji: null,
        icon: null,
        imageColor: null,
        imageKey: null,
        initialBalance: 100,
        initialBalanceDate: FIRST_DAY,
        initialBalanceUsd: null,
        name: localId,
        sortOrder: 0,
    },
    localId,
    table: "accounts",
    updatedAt: 1,
});

const order = (localId: string, accountId: string): PushRow => ({
    deletedAt: null,
    fields: { accountId, dateCreated: FIRST_DAY, transactionId: "entry-0" },
    localId,
    table: "installmentPlans",
    updatedAt: 1,
});

// A push rebuilds a stored row as the wire sees it: no system fields, no storage-only columns.
function transactionPush(
    doc: TransactionsDoc,
    updatedAt: number,
    changes: Partial<TransactionArm["fields"]> = {},
    deletedAt: number | null = null,
    localId = doc.localId
): TransactionArm {
    const {
        _creationTime,
        _id,
        deletedAt: _storedDeletedAt,
        deviceId: _deviceId,
        imageUri: _imageUri,
        localId: _storedLocalId,
        restoredAt,
        seq: _seq,
        updatedAt: _storedUpdatedAt,
        userId: _userId,
        ...fields
    } = doc;
    return {
        deletedAt,
        fields: { ...fields, accountId: fields.accountId ?? null, ...changes },
        localId,
        ...(restoredAt != null && { restoredAt }),
        table: "transactions",
        updatedAt,
    };
}

function accountPush(doc: AccountsDoc, updatedAt: number, changes: Partial<AccountArm["fields"]> = {}): AccountArm {
    const {
        _creationTime,
        _id,
        deletedAt,
        deviceId: _deviceId,
        localId,
        restoredAt,
        seq: _seq,
        updatedAt: _storedUpdatedAt,
        userId: _userId,
        ...fields
    } = doc;
    return {
        deletedAt,
        fields: { ...fields, ...changes },
        localId,
        ...(restoredAt != null && { restoredAt }),
        table: "accounts",
        updatedAt,
    };
}

function seededRandom(seed: number) {
    let state = seed;
    return () => {
        state = (state * 1_664_525 + 1_013_904_223) % 2 ** 32;
        return state / 2 ** 32;
    };
}

function ledgerWriter(seed: number, ids: readonly string[] = LOCAL_IDS) {
    const random = seededRandom(seed);
    const pick = <T>(values: readonly T[]) => values[Math.floor(random() * values.length)] as T;
    const deleted = new Set<string>();
    let clock = 0;

    const fields = (localId: string): Pick<PushRow, "fields" | "table"> => {
        const date = FIRST_DAY + Math.floor(random() * DAYS) * DAY_MS + Math.floor(random() * DAY_MS);
        const amount = random() * 100;
        const amountUsd = random() < 0.25 ? null : random() * 100;
        if (localId.startsWith("transfer")) {
            return {
                fields: {
                    date,
                    dateCreated: date,
                    day: date,
                    exchangeRate: null,
                    exchangeRateType: null,
                    fromAccountId: pick(["cash", "bank"]),
                    fromAmount: amount,
                    fromAmountUsd: amountUsd,
                    fromCurrency: pick(["USD", "VES"]),
                    month: date,
                    note: "",
                    toAccountId: pick(["cash", "bank"]),
                    toAmount: random() * 100,
                    toAmountUsd: amountUsd,
                    toCurrency: pick(["USD", "VES"]),
                },
                table: "transfers",
            };
        }
        if (localId.startsWith("payment")) {
            return {
                fields: { amount, amountUsd, date, planId: pick(["plan-1", "plan-2"]) },
                table: "outsidePayments",
            };
        }
        if (localId.startsWith("move")) {
            return {
                fields: { accountId: pick(["cash", "bank"]), amount, amountUsd, date, note: "" },
                table: "outsideMoves",
            };
        }
        return {
            fields: {
                accountId: pick(["cash", "bank", null]),
                amount,
                amountUsd,
                categoryId: null,
                currency: pick(["USD", "VES"]),
                customColor: null,
                date,
                day: date,
                details: null,
                emoji: null,
                exchangeRate: null,
                exchangeRateType: null,
                icon: null,
                imageColor: null,
                imageKey: null,
                income: random() < 0.3,
                month: date,
                note: "",
                onceRecurring: false,
                recurringCoefficient: 1,
                recurringEndDate: null,
                recurringType: 0,
            },
            table: "transactions",
        };
    };

    return (count: number): PushRow[] =>
        Array.from({ length: count }, () => {
            const localId = pick(ids);
            clock += 1;
            const remove = random() < 0.2;
            const restoredAt = !remove && deleted.delete(localId) ? clock : undefined;
            if (remove) {
                deleted.add(localId);
            }
            // SAFETY: `fields` pairs each table with its own field set; the union cannot see that through a spread.
            return {
                ...fields(localId),
                deletedAt: remove ? clock : null,
                localId,
                restoredAt,
                updatedAt: clock,
            } as PushRow;
        });
}

const push = (t: TestClient, owner: SeededIdentity, rows: PushRow[], deviceId = "device-aaaa") =>
    authenticatedAs(t, owner).mutation(api.sync.push, { deviceId, rows });

const settle = (t: TestClient) => t.finishAllScheduledFunctions(vi.runAllTimers);

async function cellsOfRows(t: TestClient, userId: string) {
    const live = <Row extends { deletedAt: number | null; userId: string }>(rows: Row[]) =>
        rows.filter((row) => row.userId === userId && row.deletedAt === null);
    return await t.run(async (ctx) =>
        ledgerCellsOf({
            outsideMoves: live(await ctx.db.query("outsideMoves").collect()),
            outsidePayments: live(await ctx.db.query("outsidePayments").collect()),
            transactions: live(await ctx.db.query("transactions").collect()),
            transfers: live(await ctx.db.query("transfers").collect()),
        })
    );
}

async function storedMonths(t: TestClient, userId: string) {
    return await t.run((ctx) =>
        ctx.db
            .query("ledgerCells")
            .withIndex("by_user_and_month", (q) => q.eq("userId", userId))
            .collect()
    );
}

async function expectCellsToMatchRows(t: TestClient, userId: string) {
    const months = await storedMonths(t, userId);
    const expected = await cellsOfRows(t, userId);
    expect(months.flatMap((month) => month.cells).sort(compareLedgerCells)).toStrictEqual(expected);
    const misfiled = months.filter(
        ({ cells, month }) => cells.length === 0 || cells.some((cell) => !cell.dateKey.startsWith(month))
    );
    expect(misfiled).toStrictEqual([]);
    return expected;
}

describe("ledger cells", () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("stay equal to a fold of the live rows through edits, moves, deletes and restores from two devices", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        await t.mutation(internal.ledgerCells.rebuild, { step: null, userId: owner.userId });
        const write = ledgerWriter(7);

        let seen = 0;
        for (let round = 0; round < 25; round += 1) {
            await push(t, owner, write(1 + (round % 5)), round % 2 === 0 ? "device-aaaa" : "device-bbbb");
            await settle(t);
            seen = Math.max(seen, (await expectCellsToMatchRows(t, owner.userId)).length);
        }
        expect(seen).toBeGreaterThan(5);
    });

    it("are not kept for a ledger that was never built", async () => {
        const t = harness();
        const owner = await seedProUser(t);

        await push(t, owner, ledgerWriter(3)(20));
        await settle(t);

        await expect(storedMonths(t, owner.userId)).resolves.toStrictEqual([]);
    });

    it("match the rows after a rebuild that pushes landed in the middle of", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const write = ledgerWriter(11);
        await push(t, owner, write(40));

        await t.mutation(internal.ledgerCells.rebuild, { step: null, userId: owner.userId });
        await push(t, owner, write(15), "device-bbbb");
        await settle(t);

        const cells = await expectCellsToMatchRows(t, owner.userId);
        expect(cells.length).toBeGreaterThan(5);
        const state = await t.run((ctx) =>
            ctx.db
                .query("syncState")
                .withIndex("by_user", (q) => q.eq("userId", owner.userId))
                .unique()
        );
        expect(state?.cells).toStrictEqual({ building: false, run: 1, version: LEDGER_CELLS_VERSION });
    });

    it("hand a page the rows since a day, the schedules before it, and the balance of the rest", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const asOwner = authenticatedAs(t, owner);
        const written = ledgerWriter(13, MANY_IDS)(300);
        const entry = written.find((row) => row.table === "transactions");
        const rent: PushRow[] = entry
            ? [
                  {
                      ...entry,
                      deletedAt: null,
                      fields: { ...entry.fields, accountId: "bank", date: FIRST_DAY, recurringType: 1 },
                      localId: "rent",
                      restoredAt: undefined,
                  },
              ]
            : [];
        await push(t, owner, [
            holder("cash", "USD"),
            holder("bank", "VES"),
            order("plan-1", "cash"),
            order("plan-2", "bank"),
            ...written,
            ...rent,
        ]);
        const since = FIRST_DAY + 30 * DAY_MS;
        const asked = { since: since + DAY_MS / 3, tables: ["accounts", "installmentPlans"] as const };

        await expect(asOwner.query(api.sync.pullRecent, { ...asked, tables: [...asked.tables] })).resolves.toBeNull();
        await asOwner.mutation(api.ledgerCells.build, {});
        await settle(t);
        await asOwner.mutation(api.ledgerCells.build, {});
        await settle(t);
        const page = await asOwner.query(api.sync.pullRecent, { ...asked, tables: [...asked.tables] });

        const all = await t.run(async (ctx) => ({
            accounts: await ctx.db.query("accounts").collect(),
            installmentPlans: await ctx.db.query("installmentPlans").collect(),
            outsideMoves: await ctx.db.query("outsideMoves").collect(),
            outsidePayments: await ctx.db.query("outsidePayments").collect(),
            state: await ctx.db.query("syncState").collect(),
            transactions: await ctx.db.query("transactions").collect(),
            transfers: await ctx.db.query("transfers").collect(),
        }));
        const sent = new Set(page?.rows.map((row) => `${row.table}:${row.localId}`));
        const kept = <Row extends { localId: string }>(table: string, rows: Row[]) =>
            rows.filter((row) => sent.has(`${table}:${row.localId}`));
        const recent = {
            ...all,
            outsideMoves: kept("outsideMoves", all.outsideMoves),
            outsidePayments: kept("outsidePayments", all.outsidePayments),
            transactions: kept("transactions", all.transactions),
            transfers: kept("transfers", all.transfers),
        };
        const early = [...recent.outsideMoves, ...recent.outsidePayments, ...recent.transactions, ...recent.transfers]
            .filter((row) => row.date < since)
            .map((row) => row.localId);
        const clock = { now: FIRST_DAY + DAYS * DAY_MS, offsetAt: fixedOffset(0) };
        const rates = rateTableOf([]);

        expect(all.state.map((state) => state.cells?.run)).toStrictEqual([1]);
        expect(page?.since).toBe(since);
        expect(early).toStrictEqual(["rent"]);
        expect(recent.transactions.length).toBeLessThan(all.transactions.length);
        expect(
            accountBalances(recent, "USD", rates, clock, { cells: page?.opening ?? [], cutoff: since })
        ).toStrictEqual(accountBalances(all, "USD", rates, clock));
    });

    it("a light seed plus the pulls it skips equals the full pull through writes and deletes in between", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const asOwner = authenticatedAs(t, owner);
        const since = FIRST_DAY + 30 * DAY_MS;
        const written = ledgerWriter(23, MANY_IDS)(260);
        const seedEntry = written.find((row) => row.table === "transactions");
        const rent: PushRow[] = seedEntry
            ? [
                  {
                      ...seedEntry,
                      deletedAt: null,
                      fields: { ...seedEntry.fields, accountId: "bank", date: FIRST_DAY, recurringType: 1 },
                      localId: "rent",
                      restoredAt: undefined,
                      updatedAt: 1,
                  },
              ]
            : [];
        // A contiguous run of rows the seed holds, so some pages scan nothing but held rows.
        const packed: PushRow[] = seedEntry
            ? Array.from({ length: 24 }, (_, index) => ({
                  ...seedEntry,
                  deletedAt: null,
                  fields: { ...seedEntry.fields, accountId: "bank", date: since + DAY_MS, recurringType: 0 },
                  localId: `packed-${index}`,
                  restoredAt: undefined,
                  updatedAt: 1,
              }))
            : [];
        const tag: PushRow = {
            deletedAt: null,
            fields: { color: null, name: "festival", sortOrder: 0 },
            localId: "tag-1",
            table: "tags",
            updatedAt: 1,
        };
        const link: PushRow = {
            deletedAt: null,
            fields: { tagId: "tag-1", transactionId: "entry-0" },
            localId: "link-1",
            table: "transactionTags",
            updatedAt: 1,
        };
        await push(t, owner, [
            holder("cash", "USD"),
            holder("bank", "VES"),
            order("plan-1", "cash"),
            order("plan-2", "bank"),
            tag,
            link,
            ...written,
            ...rent,
            ...packed,
        ]);
        await asOwner.mutation(api.ledgerCells.build, {});
        await settle(t);
        await asOwner.mutation(api.ledgerCells.build, {});
        await settle(t);

        const seedTables = [...SYNCED_TABLES].filter((table) => table !== "transactionTags");
        const allTables = [...SYNCED_TABLES];
        const page = await asOwner.query(api.sync.pullRecent, { since, tables: seedTables });
        if (page === null) {
            throw new Error("the seed was refused");
        }
        expect(page.since).toBe(since);
        expect(page.through).toBeGreaterThan(0);
        const through = page.through ?? 0;

        const stored = await t.run(async (ctx) => ({
            accounts: await ctx.db.query("accounts").collect(),
            transactions: await ctx.db.query("transactions").collect(),
        }));
        const recent = stored.transactions.filter(
            (doc) => doc.deletedAt === null && doc.seq <= through && doc.date >= since
        );
        const old = stored.transactions.filter(
            (doc) => doc.deletedAt === null && doc.date < since && doc.localId !== "rent"
        );
        const [editMe, moveBack, deleteMe] = recent;
        const [moveForward, deleteOld] = old;
        const recurring = stored.transactions.find((doc) => doc.localId === "rent");
        const account = stored.accounts.find((doc) => doc.localId === "cash");
        if (!editMe || !moveBack || !deleteMe || !moveForward || !deleteOld || !recurring || !account) {
            throw new Error("the random ledger left the test without a row to move");
        }

        await push(t, owner, [
            transactionPush(editMe, 900, { amount: 1234, note: "edited" }),
            transactionPush(moveBack, 901, { date: FIRST_DAY - DAY_MS }),
            transactionPush(moveForward, 902, { date: since + DAY_MS }),
            transactionPush(deleteMe, 903, {}, 903),
            transactionPush(deleteOld, 904, {}, 904),
            transactionPush(recurring, 905, {}, 905),
            accountPush(account, 906, { name: "renamed" }),
            transactionPush(editMe, 907, { amount: 5, date: since + 2 * DAY_MS }, null, "new-recent"),
            transactionPush(editMe, 908, { amount: 6, date: FIRST_DAY }, null, "new-old"),
        ]);
        await settle(t);

        const keyOf = (row: PulledRow) => `${row.table}:${row.localId}`;
        const seedCopy = new Map<string, PulledRow>();
        for (const row of page.rows) {
            seedCopy.set(keyOf(row), row);
        }

        const PULL_LIMIT = 7;
        const MAX_PAGES = 500;
        const pullAll = async (
            start: Map<string, PulledRow>,
            seeded?: { since: number; tables: typeof seedTables; through: number }
        ) => {
            const held = new Map(start);
            let cursor = 0;
            let returned = 0;
            let pages = 0;
            let empty = 0;
            for (; pages < MAX_PAGES; pages += 1) {
                const answer = await asOwner.query(api.sync.pullSinceV2, {
                    cursor,
                    limit: PULL_LIMIT,
                    ...(seeded && { seeded }),
                    tables: allTables,
                });
                if (answer === null) {
                    throw new Error("the pull was refused");
                }
                returned += answer.rows.length;
                if (answer.rows.length === 0 && answer.hasMore) {
                    empty += 1;
                }
                for (const row of answer.rows) {
                    if (row.seq > cursor) {
                        held.set(keyOf(row), row);
                    }
                }
                ({ cursor } = answer);
                if (!answer.hasMore) {
                    break;
                }
            }
            expect(pages).toBeLessThan(MAX_PAGES);
            return { empty, held, returned };
        };

        const seeded = await pullAll(seedCopy, { since, tables: seedTables, through });
        const full = await pullAll(new Map());
        const sorted = (rows: Map<string, PulledRow>) =>
            [...rows.entries()].sort(([left], [right]) => left.localeCompare(right));

        expect(sorted(seeded.held)).toStrictEqual(sorted(full.held));
        expect(seeded.returned).toBeLessThan(full.returned);
        expect(seeded.empty).toBeGreaterThan(0);
    });
});

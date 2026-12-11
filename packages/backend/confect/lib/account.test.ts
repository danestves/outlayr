/// <reference types="vite/client" />

import { storageComponent } from "@outlayr/storage/test";
import revenuecatTest from "convex-revenuecat/test";
import { convexTest } from "convex-test";
import type { TestConvex } from "convex-test";
import type { FunctionArgs } from "convex/server";
import { describe, expect, it } from "vite-plus/test";

import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { authenticatedAs, seedProUser } from "../test.helpers";
import { purgeUserBatch } from "./account";
import { photoKeyFor } from "./photoKeys";
import { runEdge } from "./runEdge";

function harness() {
    const t = convexTest(schema, modules);
    revenuecatTest.register(t);
    t.registerComponent("storage", storageComponent.schema, storageComponent.modules);
    return t;
}

const modules = import.meta.glob("../../convex/**/*.ts");

type TestClient = TestConvex<typeof schema>;
type PushRows = FunctionArgs<typeof api.sync.push>["rows"];

const DEVICE = "device-aaaa";
const WORK = "6f1c2b3a-4d5e-4f60-8a7b-9c0d1e2f3a4b";

function transactionRow(localId: string): PushRows[number] {
    return {
        deletedAt: null,
        fields: {
            accountId: null,
            amount: 12.5,
            amountUsd: 12.5,
            categoryId: null,
            currency: "USD",
            customColor: null,
            date: 1_700_000_000_000,
            day: 1_700_000_000_000,
            details: null,
            emoji: null,
            exchangeRate: 1,
            exchangeRateType: "official",
            icon: null,
            imageColor: null,
            imageKey: null,
            income: false,
            month: 1_700_000_000_000,
            note: "coffee",
            onceRecurring: false,
            recurringCoefficient: 1,
            recurringEndDate: null,
            recurringType: 0,
        },
        localId,
        table: "transactions",
        updatedAt: 100,
    };
}

async function purgeAll(t: TestClient, userId: string): Promise<number> {
    let passes = 0;
    let done = false;
    while (!done) {
        ({ done } = await t.run((ctx) => runEdge(purgeUserBatch(ctx, userId))));
        passes += 1;
        if (passes > 50) {
            throw new Error("purgeUserBatch never reported done");
        }
    }
    return passes;
}

async function countRows(t: TestClient, userId: string): Promise<number> {
    return await t.run(async (ctx) => {
        const rows = await ctx.db
            .query("transactions")
            .withIndex("by_user_and_seq", (q) => q.eq("userId", userId))
            .collect();
        return rows.length;
    });
}

describe("purging an account", () => {
    it("removes the caller's ledger and reports done", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        await authenticatedAs(t, owner).mutation(api.sync.push, {
            deviceId: DEVICE,
            rows: [transactionRow("a"), transactionRow("b")],
        });
        await expect(countRows(t, owner.userId)).resolves.toBe(2);

        await purgeAll(t, owner.userId);

        await expect(countRows(t, owner.userId)).resolves.toBe(0);
    });

    it("leaves another account's ledger untouched", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const stranger = await seedProUser(t);
        await authenticatedAs(t, owner).mutation(api.sync.push, {
            deviceId: DEVICE,
            rows: [transactionRow("a")],
        });
        await authenticatedAs(t, stranger).mutation(api.sync.push, {
            deviceId: DEVICE,
            rows: [transactionRow("a")],
        });

        await purgeAll(t, owner.userId);

        await expect(countRows(t, owner.userId)).resolves.toBe(0);
        await expect(countRows(t, stranger.userId)).resolves.toBe(1);
    });

    it("drops the seq counter only once the rows are gone", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        await authenticatedAs(t, owner).mutation(api.sync.push, {
            deviceId: DEVICE,
            rows: [transactionRow("a")],
        });

        const first = await t.run((ctx) => runEdge(purgeUserBatch(ctx, owner.userId)));
        expect(first.done).toBeFalsy();
        const stateAfterFirst = await t.run(async (ctx) =>
            ctx.db
                .query("syncState")
                .withIndex("by_user", (q) => q.eq("userId", owner.userId))
                .unique()
        );
        expect(stateAfterFirst).not.toBeNull();

        await purgeAll(t, owner.userId);
        const stateAtEnd = await t.run(async (ctx) =>
            ctx.db
                .query("syncState")
                .withIndex("by_user", (q) => q.eq("userId", owner.userId))
                .unique()
        );
        expect(stateAtEnd).toBeNull();
    });

    it("removes the cells summed from every one of the caller's ledgers and leaves another account's", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const other = await seedProUser(t, { email: "other@example.com" });
        await t.run(async (ctx) => {
            await ctx.db.insert("ledgerCells", { cells: [], month: "2026-01", userId: owner.userId });
            await ctx.db.insert("ledgerCells", { cells: [], month: "2026-01", userId: `${owner.userId}:${WORK}` });
            await ctx.db.insert("ledgerCells", { cells: [], month: "2026-01", userId: other.userId });
            await ctx.db.insert("ledgerCells", { cells: [], month: "2026-01", userId: `${other.userId}:${WORK}` });
        });

        await purgeAll(t, owner.userId);

        const left = await t.run((ctx) => ctx.db.query("ledgerCells").collect());
        expect(left.map((row) => row.userId).toSorted()).toStrictEqual([other.userId, `${other.userId}:${WORK}`]);
    });

    it("deletes the account's feature requests and leaves anonymous and other accounts' ones", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const other = await seedProUser(t, { email: "other@example.com" });
        const request = {
            appVersion: "1.4.0",
            locale: "en",
            matchRejected: false,
            notify: true,
            osName: "iOS",
            osVersion: "26.1",
            reason: "",
            status: "new" as const,
            wish: "split a bill",
        };
        await t.run(async (ctx) => {
            await ctx.db.insert("featureRequests", { ...request, submissionId: "owner", userId: owner.userId });
            await ctx.db.insert("featureRequests", { ...request, submissionId: "other", userId: other.userId });
            await ctx.db.insert("featureRequests", { ...request, notify: false, submissionId: "anonymous" });
        });

        await purgeAll(t, owner.userId);

        const left = await t.run((ctx) => ctx.db.query("featureRequests").collect());
        expect(left.map((row) => row.submissionId).toSorted()).toStrictEqual(["anonymous", "other"]);
    });

    it("frees the account's photos and forgets what they weighed", async () => {
        // A legacy row: the app storage id is still what purge deletes itself.
        const t = harness();
        const owner = await seedProUser(t);
        const key = photoKeyFor(owner.userId, "a.jpg");
        const storageId = await t.run(async (ctx) => await ctx.storage.store(new Blob(["bytes"])));
        await t.run(async (ctx) => {
            await ctx.db.insert("photoObjects", { key, storageId });
            await ctx.db.insert("photoSizes", { bytes: 5, key, userId: owner.userId });
        });

        await purgeAll(t, owner.userId);

        const leftovers = await t.run(async (ctx) => ({
            objects: await ctx.db.query("photoObjects").collect(),
            sizes: await ctx.db.query("photoSizes").collect(),
            url: await ctx.storage.getUrl(storageId),
        }));
        expect(leftovers.sizes).toStrictEqual([]);
        expect(leftovers.objects).toStrictEqual([]);
        expect(leftovers.url).toBeNull();
    });

    it("forgets the account's invite code, the friends it invited, its banked months and its name on an invite", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const quitter = await seedProUser(t);
        const referral = {
            claimedAt: 1,
            daysLogged: 0,
            lastCountedAt: null,
            referredName: "Mariana",
            rewardedAt: null,
            status: "counting" as const,
        };
        const earned = { ...referral, daysLogged: 3, lastCountedAt: 2, rewardedAt: 2, status: "rewarded" as const };
        const ownInvite = await t.run(async (ctx) => {
            await ctx.db.insert("referralCodes", { code: "7Q4KM9TX", userId: owner.userId });
            await ctx.db.insert("referralRewards", { bankedMonths: 1, promoEndsAt: null, userId: owner.userId });
            await ctx.db.insert("referrals", { ...referral, referredId: "friend", referrerId: owner.userId });
            await ctx.db.insert("referrals", { ...referral, referredId: quitter.userId, referrerId: "someone" });
            await ctx.db.insert("referrals", { ...referral, referredId: "bystander", referrerId: "someone" });
            return await ctx.db.insert("referrals", { ...earned, referredId: owner.userId, referrerId: "someone" });
        });

        await purgeAll(t, owner.userId);
        await purgeAll(t, quitter.userId);

        const left = await t.run(async (ctx) => ({
            codes: await ctx.db.query("referralCodes").collect(),
            referrals: await ctx.db.query("referrals").collect(),
            rewards: await ctx.db.query("referralRewards").collect(),
        }));
        expect(left.codes).toStrictEqual([]);
        expect(left.rewards).toStrictEqual([]);
        expect(left.referrals).toMatchObject([
            { referredId: "bystander", referredName: "Mariana" },
            { referredId: `deleted:${ownInvite}`, referredName: null, referrerId: "someone", rewardedAt: 2 },
        ]);
    });

    it("is safe to run again on an account already purged", async () => {
        const t = harness();
        const owner = await seedProUser(t);

        const passes = await purgeAll(t, owner.userId);
        expect(passes).toBe(1);
        await expect(purgeAll(t, owner.userId)).resolves.toBe(1);
    });

    it("finishes on a deployment without R2 when a reserved photo never confirmed", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        await t.run(async (ctx) => {
            await ctx.db.insert("photoSizes", {
                bytes: 0,
                key: photoKeyFor(owner.userId, "never-confirmed"),
                userId: owner.userId,
            });
        });

        await expect(purgeAll(t, owner.userId)).resolves.toBeGreaterThan(0);
        const left = await t.run(async (ctx) =>
            ctx.db
                .query("photoSizes")
                .withIndex("by_user", (q) => q.eq("userId", owner.userId))
                .collect()
        );
        expect(left).toStrictEqual([]);
    });
});

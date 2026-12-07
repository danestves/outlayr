/// <reference types="vite/client" />

import revenuecatTest from "convex-revenuecat/test";
import { convexTest } from "convex-test";
import type { TestConvex } from "convex-test";
import type { FunctionArgs } from "convex/server";
import { describe, expect, it } from "vite-plus/test";

import { api } from "../convex/_generated/api";
import schema from "../convex/schema";
import { authenticatedAs, seedAuthUser, seedProUser } from "./test.helpers";

const modules = import.meta.glob("../convex/**/*.ts");

const DEVICE = "device-aaaa";
const TOKEN = "a".repeat(64);

type PushRows = FunctionArgs<typeof api.sync.push>["rows"];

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

const scheduledChecks = (t: TestConvex<typeof schema>) =>
    t.run(async (ctx) =>
        (await ctx.db.system.query("_scheduled_functions").collect()).filter(
            (row) => row.name.includes("budgetAlerts") && row.name.includes("check")
        )
    );

describe("budget alert checks", () => {
    it("schedules one debounced check per ledger when a device opted in", async () => {
        const t = convexTest(schema, modules);
        revenuecatTest.register(t);
        const owner = await seedProUser(t);
        await t.run((ctx) =>
            ctx.db.insert("budgetAlertTargets", {
                deviceId: DEVICE,
                environment: "development",
                hideAmounts: false,
                language: "en",
                token: TOKEN,
                userId: owner.userId,
            })
        );
        const phone = authenticatedAs(t, owner);

        await phone.mutation(api.sync.push, { deviceId: DEVICE, rows: [transactionRow("a")] });
        await phone.mutation(api.sync.push, { deviceId: DEVICE, rows: [transactionRow("b")] });

        const checks = await scheduledChecks(t);
        expect(checks).toHaveLength(1);
        expect(checks[0]?.args).toStrictEqual([{ ledgerKey: owner.userId }]);
    });

    it("schedules a check when only an entry's category split changed", async () => {
        const t = convexTest(schema, modules);
        revenuecatTest.register(t);
        const owner = await seedProUser(t);
        await t.run((ctx) =>
            ctx.db.insert("budgetAlertTargets", {
                deviceId: DEVICE,
                environment: "development",
                hideAmounts: false,
                language: "en",
                token: TOKEN,
                userId: owner.userId,
            })
        );

        await authenticatedAs(t, owner).mutation(api.sync.push, {
            deviceId: DEVICE,
            rows: [
                {
                    deletedAt: null,
                    fields: { amount: 5, categoryId: "food", sortOrder: 0, transactionId: "a" },
                    localId: "part",
                    table: "transactionSplits",
                    updatedAt: 100,
                },
            ],
        });

        await expect(scheduledChecks(t)).resolves.toHaveLength(1);
    });

    it("schedules nothing when no device opted in", async () => {
        const t = convexTest(schema, modules);
        revenuecatTest.register(t);
        const owner = await seedProUser(t);

        await authenticatedAs(t, owner).mutation(api.sync.push, {
            deviceId: DEVICE,
            rows: [transactionRow("a")],
        });

        await expect(scheduledChecks(t)).resolves.toHaveLength(0);
    });
});

describe("budget alert target", () => {
    it("drops the last account's target when another account registers the same phone", async () => {
        const t = convexTest(schema, modules);
        revenuecatTest.register(t);
        const previous = await seedAuthUser(t);
        const next = await seedAuthUser(t);
        const target = {
            deviceId: DEVICE,
            environment: "development",
            hideAmounts: false,
            language: "en",
            token: TOKEN,
        } as const;
        await authenticatedAs(t, previous).mutation(api.budgetAlerts.setTarget, target);

        // The previous account's sign-out never cleared its target.
        await authenticatedAs(t, next).mutation(api.budgetAlerts.setTarget, target);

        const rows = await t.run((ctx) => ctx.db.query("budgetAlertTargets").collect());
        expect(rows.map((row) => row.userId)).toStrictEqual([next.userId]);
    });
});

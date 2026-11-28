import * as Effect from "effect/Effect";
import { expect, test, vi } from "vite-plus/test";

import { accounts, budgets, mainBudget } from "@/db/schema";
import { migratedDatabase } from "@/db/test-database";

vi.mock("@react-native-async-storage/async-storage", async () => {
    vi.stubGlobal("jest", vi);
    return import("@react-native-async-storage/async-storage/jest/async-storage-mock");
});
vi.mock("expo-core-spotlight", () => ({ __esModule: true, default: {} }));

const activeProfile = vi.hoisted(() => ({ id: undefined as string | undefined }));
vi.mock("@/lib/active-profile", () => ({ activeProfileId: () => activeProfile.id }));

import { isBudgetPush, resolveReminderTap } from "./notification-taps";

test("a missed Apple Pay tap opens a new entry on the card's account and currency, at the tap's time", async () => {
    const db = migratedDatabase();
    const opened = new Date(0);
    await db.insert(accounts).values({
        currency: "EUR",
        dateCreated: opened,
        id: "chase",
        initialBalance: 0,
        initialBalanceDate: opened,
        name: "Chase",
        updatedAt: opened,
    });

    const target = await Effect.runPromise(
        resolveReminderTap(db, { card: "Chase Sapphire", date: "1760500000000", note: "Blue Bottle", open: "create" })
    );

    expect(target).toStrictEqual({
        params: { accountId: "chase", currency: "EUR", date: "1760500000000", note: "Blue Bottle" },
        pathname: "/transactions/create",
    });
});

test("a budget push opens its budget, or the list when this profile does not hold it", async () => {
    activeProfile.id = undefined;
    const db = migratedDatabase();
    const opened = new Date(0);
    await db.insert(budgets).values({ amount: 100, id: "groceries", type: 0, updatedAt: opened });

    await expect(Effect.runPromise(resolveReminderTap(db, { budget: "groceries", open: "budget" }))).resolves.toBe(
        "/balances/groceries"
    );
    await expect(Effect.runPromise(resolveReminderTap(db, { budget: "gone", open: "budget" }))).resolves.toBe(
        "/balances"
    );
    await expect(Effect.runPromise(resolveReminderTap(db, { budget: "overall", open: "budget" }))).resolves.toBe(
        "/balances"
    );

    await db.insert(mainBudget).values({ amount: 900, id: "main", type: 0, updatedAt: opened });

    await expect(Effect.runPromise(resolveReminderTap(db, { budget: "overall", open: "budget" }))).resolves.toBe(
        "/balances/overall"
    );
});

test("a budget tap from another profile falls back to the list", async () => {
    activeProfile.id = "work";
    const db = migratedDatabase();
    const opened = new Date(0);
    await db.insert(budgets).values({ amount: 100, id: "groceries", type: 0, updatedAt: opened });

    await expect(Effect.runPromise(resolveReminderTap(db, { budget: "groceries", open: "budget" }))).resolves.toBe(
        "/balances"
    );
    await expect(
        Effect.runPromise(resolveReminderTap(db, { budget: "groceries", open: "budget", profile: "home" }))
    ).resolves.toBe("/balances");
    await expect(
        Effect.runPromise(resolveReminderTap(db, { budget: "groceries", open: "budget", profile: "work" }))
    ).resolves.toBe("/balances/groceries");
});

test("only a budget push is shown while the app is open", () => {
    expect(isBudgetPush({ request: { trigger: { payload: { open: "budget" }, type: "push" } } })).toBe(true);
    expect(isBudgetPush({ request: { trigger: { payload: { open: "review" }, type: "push" } } })).toBe(false);
    expect(isBudgetPush({ request: { trigger: null } })).toBe(false);
});

import { startOfDay } from "@outlayr/money/calendar";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Effect from "effect/Effect";
import * as StoreReview from "expo-store-review";
import { AppState } from "react-native";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { Meta } from "@/data/app-meta-core";
import { holdAutologWrite } from "@/data/autolog-cap-core";
import type { Database } from "@/db/client";
import { transactions } from "@/db/schema";
import { migratedDatabase } from "@/db/test-database";

import { askForReview as ask, askForReviewIfPending as askIfPending } from "./review-prompt";

const askForReview = (db: Database) => Effect.runPromise(ask(db));
const askForReviewIfPending = (db: Database) => Effect.runPromise(askIfPending(db));
const markPending = (db: Database) => Effect.runPromise(Meta.set(db, "reviewPending", true));
const pending = (db: Database) => Effect.runPromise(Meta.get(db, "reviewPending"));

vi.mock("@react-native-async-storage/async-storage", async () => {
    vi.stubGlobal("jest", vi);
    return import("@react-native-async-storage/async-storage/jest/async-storage-mock");
});
const capture = vi.hoisted(() => vi.fn());
vi.mock("@/lib/posthog", () => ({ posthog: { capture } }));
vi.mock("expo-store-review", () => ({
    isAvailableAsync: vi.fn(async () => true),
    requestReview: vi.fn(async () => undefined),
}));

const mockStoreReview = vi.mocked(StoreReview);
const ASKED_AT_KEY = "outlayr.review-asked-at";
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

async function writeEntries(db: Database, perDay: number[], deletedAt: Date | null = null): Promise<void> {
    const rows = perDay.flatMap((entries, offset) =>
        Array.from({ length: entries }, (_, index) => {
            const at = new Date(2026, 9, offset + 1, 12);
            return {
                amount: 4.5,
                date: at,
                day: startOfDay(at),
                deletedAt,
                id: `${deletedAt ? "gone" : "live"}-${offset}-${index}`,
                income: false,
                month: new Date(2026, 9, 1),
                note: "Coffee",
                updatedAt: at,
            };
        })
    );
    await db.insert(transactions).values(rows);
}

describe("askForReview", () => {
    let db: Database;

    beforeEach(async () => {
        db = migratedDatabase();
        await AsyncStorage.clear();
        AppState.currentState = "active";
        mockStoreReview.isAvailableAsync.mockResolvedValue(true);
        mockStoreReview.requestReview.mockClear();
        capture.mockClear();
    });

    it("asks after three live entries on one day, and records the ask", async () => {
        await writeEntries(db, [3]);

        await askForReview(db);
        await askForReview(db);

        expect(mockStoreReview.requestReview).toHaveBeenCalledOnce();
        expect(capture).toHaveBeenCalledExactlyOnceWith("review_prompt_requested");
    });

    it("re-asks after 30 days, then after 90, then no more inside the year", async () => {
        await writeEntries(db, [3]);
        const now = Date.now();

        await AsyncStorage.setItem(ASKED_AT_KEY, JSON.stringify([now - 29 * DAY_MS]));
        await askForReview(db);
        expect(mockStoreReview.requestReview).not.toHaveBeenCalled();

        await AsyncStorage.setItem(ASKED_AT_KEY, JSON.stringify([now - 31 * DAY_MS]));
        await askForReview(db);
        expect(mockStoreReview.requestReview).toHaveBeenCalledOnce();

        await AsyncStorage.setItem(ASKED_AT_KEY, JSON.stringify([now - 200 * DAY_MS, now - 89 * DAY_MS]));
        await askForReview(db);
        expect(mockStoreReview.requestReview).toHaveBeenCalledOnce();

        await AsyncStorage.setItem(ASKED_AT_KEY, JSON.stringify([now - 200 * DAY_MS, now - 91 * DAY_MS]));
        await askForReview(db);
        expect(mockStoreReview.requestReview).toHaveBeenCalledTimes(2);

        await AsyncStorage.setItem(
            ASKED_AT_KEY,
            JSON.stringify([now - 300 * DAY_MS, now - 200 * DAY_MS, now - 120 * DAY_MS])
        );
        await askForReview(db);
        expect(mockStoreReview.requestReview).toHaveBeenCalledTimes(2);

        await AsyncStorage.setItem(
            ASKED_AT_KEY,
            JSON.stringify([now - 366 * DAY_MS, now - 200 * DAY_MS, now - 120 * DAY_MS])
        );
        await askForReview(db);
        expect(mockStoreReview.requestReview).toHaveBeenCalledTimes(3);
    });

    it("counts a legacy single-number value as one ask", async () => {
        await writeEntries(db, [3]);

        await AsyncStorage.setItem(ASKED_AT_KEY, String(Date.now()));
        await askForReview(db);
        expect(mockStoreReview.requestReview).not.toHaveBeenCalled();

        const legacy = Date.now() - 31 * DAY_MS;
        await AsyncStorage.setItem(ASKED_AT_KEY, String(legacy));
        await askForReview(db);
        expect(mockStoreReview.requestReview).toHaveBeenCalledOnce();
        const stored = await AsyncStorage.getItem(ASKED_AT_KEY);
        expect(JSON.parse(stored ?? "null")).toStrictEqual([legacy, expect.any(Number)]);
    });

    it("does not ask on the day an old auto-logged purchase is held at the free limit", async () => {
        await writeEntries(db, [3]);
        const bought = Date.now() - 3 * DAY_MS;
        const write = { amount: 4.5, category: null, date: bought, id: "held", income: false, note: "Coffee" };

        await Effect.runPromise(holdAutologWrite(db, {}, write, bought));
        await askForReview(db);

        expect(mockStoreReview.requestReview).not.toHaveBeenCalled();
    });

    it("spends no ask when the stored history does not decode", async () => {
        await writeEntries(db, [3]);
        await AsyncStorage.setItem(ASKED_AT_KEY, "not a timestamp");

        await expect(askForReview(db)).rejects.toThrow("asked-at");

        expect(mockStoreReview.requestReview).not.toHaveBeenCalled();
        await expect(AsyncStorage.getItem(ASKED_AT_KEY)).resolves.toBe("not a timestamp");
    });

    it("does not ask within a day of a paywall or free-plan limit", async () => {
        await writeEntries(db, [3]);
        const now = Date.now();

        await Effect.runPromise(Meta.set(db, "limitHitAt", now - 23 * HOUR_MS));
        await askForReview(db);
        expect(mockStoreReview.requestReview).not.toHaveBeenCalled();

        await Effect.runPromise(Meta.set(db, "limitHitAt", now - 25 * HOUR_MS));
        await askForReview(db);
        expect(mockStoreReview.requestReview).toHaveBeenCalledOnce();
    });

    it("asks once when two asks land at the same moment", async () => {
        await writeEntries(db, [3]);

        await markPending(db);
        await Promise.all([askForReview(db), askForReviewIfPending(db)]);

        expect(mockStoreReview.requestReview).toHaveBeenCalledOnce();
    });

    it("asks for the auto-logged expense a drain recorded, once, and not again without a new one", async () => {
        await writeEntries(db, [3]);
        await markPending(db);

        await askForReviewIfPending(db);
        await AsyncStorage.removeItem(ASKED_AT_KEY);
        await askForReviewIfPending(db);

        expect(mockStoreReview.requestReview).toHaveBeenCalledOnce();
        await expect(pending(db)).resolves.toBe(false);
    });

    it("keeps the record until the sheet is requested, so the monthly recap offer cannot open under it", async () => {
        await writeEntries(db, [3]);
        await markPending(db);
        let pendingDuringRequest: boolean | undefined;
        mockStoreReview.requestReview.mockImplementationOnce(async () => {
            pendingDuringRequest = await pending(db);
        });

        await askForReviewIfPending(db);

        expect(pendingDuringRequest).toBe(true);
        await expect(pending(db)).resolves.toBe(false);
    });

    it("does not retry a failed request for a second ask queued behind it", async () => {
        await writeEntries(db, [3]);
        await markPending(db);
        mockStoreReview.requestReview.mockRejectedValueOnce(new Error("no window scene"));

        await Promise.allSettled([askForReviewIfPending(db), askForReviewIfPending(db)]);

        expect(mockStoreReview.requestReview).toHaveBeenCalledOnce();
    });

    it("spends no ask when the store request fails, so the next entry asks again without looping", async () => {
        await writeEntries(db, [3]);
        await markPending(db);
        mockStoreReview.requestReview.mockRejectedValueOnce(new Error("no window scene"));

        await expect(askForReviewIfPending(db)).rejects.toThrow();

        await expect(pending(db)).resolves.toBe(false);
        await expect(AsyncStorage.getItem(ASKED_AT_KEY)).resolves.toBeNull();
        expect(capture).not.toHaveBeenCalled();

        await markPending(db);
        await askForReviewIfPending(db);

        expect(mockStoreReview.requestReview).toHaveBeenCalledTimes(2);
        expect(capture).toHaveBeenCalledOnce();
    });

    it("does not ask on its own when no drain recorded an auto-logged expense", async () => {
        await writeEntries(db, [3]);

        await askForReviewIfPending(db);

        expect(mockStoreReview.requestReview).not.toHaveBeenCalled();
    });

    it("keeps the record for the next time the Log is on screen when the app is in the background", async () => {
        await writeEntries(db, [3]);
        await markPending(db);
        AppState.currentState = "background";

        await askForReviewIfPending(db);

        expect(mockStoreReview.requestReview).not.toHaveBeenCalled();
        await expect(pending(db)).resolves.toBe(true);
    });

    it("does not ask at two entries, and a deleted third does not count", async () => {
        await writeEntries(db, [2]);
        await askForReview(db);
        expect(mockStoreReview.requestReview).not.toHaveBeenCalled();

        await writeEntries(db, [1], new Date(2026, 9, 2, 13));
        await askForReview(db);
        expect(mockStoreReview.requestReview).not.toHaveBeenCalled();
    });

    it("never asks from a background launch", async () => {
        await writeEntries(db, [3]);
        AppState.currentState = "background";

        await askForReview(db);

        expect(mockStoreReview.requestReview).not.toHaveBeenCalled();
        await expect(AsyncStorage.getItem(ASKED_AT_KEY)).resolves.toBeNull();
    });

    it("keeps the ask for later where the system prompt is unavailable, as on TestFlight", async () => {
        await writeEntries(db, [3]);
        mockStoreReview.isAvailableAsync.mockResolvedValue(false);

        await askForReview(db);

        expect(mockStoreReview.requestReview).not.toHaveBeenCalled();
        await expect(AsyncStorage.getItem(ASKED_AT_KEY)).resolves.toBeNull();
    });
});

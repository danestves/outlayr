import { eq } from "drizzle-orm";
import type * as Cause from "effect/Cause";
import * as Effect from "effect/Effect";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import type { Database } from "@/db/client";
import { transactions } from "@/db/schema";
import { migratedDatabase } from "@/db/test-database";
import { clearEnrichmentCache } from "@/domain/enrichment-cache";
import type { RemoteEnrichmentResult } from "@/domain/enrichment-cache";

import { attachMissingLogos } from "./logo-backfill-core";
import type { LogoBackfillDeps } from "./logo-backfill-core";
import { rememberLogoCandidate, rememberLogoDismissal } from "./logo-backfill-state";

const makeDb = migratedDatabase;

const NOW = new Date("2026-09-07T21:00:00Z");
const JUST_AFTER_NOW = new Date(NOW.getTime() + 1);
const LOGO = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);

const REMOTE: RemoteEnrichmentResult = {
    categoryName: "Groceries",
    domain: "intermarche.com",
    emoji: null,
    grounding: false,
    isNewCategory: false,
    merchantName: null,
    parentCategoryName: null,
    tags: [],
};

async function seedRow(
    db: Database,
    id: string,
    note: string,
    overrides: Partial<typeof transactions.$inferInsert> = {}
): Promise<void> {
    await Effect.runPromise(rememberLogoCandidate(db, id, NOW.getTime(), 14 * 24 * 60 * 60 * 1000));
    await db.insert(transactions).values({
        amount: 10,
        currency: "EUR",
        date: NOW,
        day: NOW,
        id,
        income: false,
        month: NOW,
        note,
        updatedAt: NOW,
        ...overrides,
    });
}

function makeDeps(
    overrides: Partial<LogoBackfillDeps<Cause.UnknownError>> = {}
): LogoBackfillDeps<Cause.UnknownError> & {
    enrichCalls: string[];
    fetched: string[];
} {
    const enrichCalls: string[] = [];
    const fetched: string[] = [];
    return {
        enrich: ({ name }) =>
            Effect.tryPromise(async () => {
                enrichCalls.push(name);
                return { groundedLookup: true, result: REMOTE };
            }),
        enrichCalls,
        fetchImage: ({ domain }) =>
            Effect.sync(() => {
                fetched.push(domain ?? "");
                return { bytes: LOGO, kind: "logo" } as const;
            }),
        fetched,
        now: NOW.getTime(),
        persist: () => Effect.tryPromise(async () => ({ imageColor: "#ff0000", imageUri: "file:///photos/logo.jpg" })),
        ...overrides,
    };
}

async function rowImage(db: Database, id: string) {
    const [row] = await db
        .select({ imageColor: transactions.imageColor, imageUri: transactions.imageUri })
        .from(transactions)
        .where(eq(transactions.id, id));
    return row;
}

describe("attachMissingLogos", () => {
    let db: Database;

    beforeEach(() => {
        db = makeDb();
        clearEnrichmentCache();
    });

    it("leaves a row that arrived by sync to the device that made it", async () => {
        await db.insert(transactions).values({
            amount: 10,
            currency: "EUR",
            date: NOW,
            day: NOW,
            id: "synced",
            income: false,
            month: NOW,
            note: "Intermarche",
            updatedAt: NOW,
        });
        const deps = makeDeps();

        await expect(Effect.runPromise(attachMissingLogos(db, deps))).resolves.toBe(0);
        expect(deps.enrichCalls).toStrictEqual([]);
    });

    it("stops sending names the moment consent is withdrawn", async () => {
        await seedRow(db, "a", "Lescot", { date: NOW });
        await seedRow(db, "b", "Monoprix", { date: new Date(NOW.getTime() - 1000) });
        let calls = 0;
        const enrich = vi.fn<NonNullable<LogoBackfillDeps<Cause.UnknownError>["enrich"]>>(() =>
            Effect.tryPromise(async () => {
                calls += 1;
                return calls === 1 ? null : { groundedLookup: true, result: REMOTE };
            })
        );

        await expect(Effect.runPromise(attachMissingLogos(db, makeDeps({ enrich })))).resolves.toBe(0);

        expect(enrich).toHaveBeenCalledOnce();
    });

    it("leaves a row a peer has edited since this device wrote it bare", async () => {
        await seedRow(db, "a", "Intermarche");
        await db
            .update(transactions)
            .set({ updatedAt: new Date(NOW.getTime() + 1) })
            .where(eq(transactions.id, "a"));
        const deps = makeDeps();

        await expect(Effect.runPromise(attachMissingLogos(db, deps))).resolves.toBe(0);
        expect(deps.enrichCalls).toStrictEqual([]);
    });

    it("leaves a row that already has an identity alone", async () => {
        await seedRow(db, "icon", "Intermarche", { icon: "cart" });
        await seedRow(db, "emoji", "Intermarche", { emoji: "🛒" });
        await seedRow(db, "tinted", "Intermarche", { customColor: "#123456" });
        await seedRow(db, "photo", "Intermarche", { imageUri: "file:///photos/mine.jpg" });
        await seedRow(db, "synced", "Intermarche", { imageKey: "r2/key" });
        await seedRow(db, "gone", "Intermarche", { deletedAt: NOW });
        await seedRow(db, "blank", "");
        await seedRow(db, "old", "Intermarche", { date: new Date("2026-08-01T00:00:00Z") });
        const deps = makeDeps();

        await expect(Effect.runPromise(attachMissingLogos(db, deps))).resolves.toBe(0);
        expect(deps.enrichCalls).toStrictEqual([]);
    });

    it("leaves a row whose logo the user removed alone, even when that happens mid-pass", async () => {
        await seedRow(db, "before", "Intermarche");
        await seedRow(db, "during", "Intermarche");
        await seedRow(db, "still", "Intermarche");
        await Effect.runPromise(rememberLogoDismissal(db, "before"));
        const deps = makeDeps({
            persist: () =>
                Effect.tryPromise(async () => {
                    await Effect.runPromise(rememberLogoDismissal(db, "during"));
                    return { imageColor: null, imageUri: "file:///photos/logo.jpg" };
                }),
        });

        await expect(Effect.runPromise(attachMissingLogos(db, deps))).resolves.toBe(1);

        await expect(rowImage(db, "before")).resolves.toMatchObject({ imageUri: null });
        await expect(rowImage(db, "during")).resolves.toMatchObject({ imageUri: null });
        await expect(rowImage(db, "still")).resolves.toMatchObject({ imageUri: "file:///photos/logo.jpg" });
    });

    it("spends at most three model calls per pass and leaves the rest for the next one", async () => {
        for (const name of ["Lescot", "Monoprix", "Franprix", "Amorino", "Picard"]) {
            await seedRow(db, name, name);
        }
        const deps = makeDeps();

        await Effect.runPromise(attachMissingLogos(db, deps));
        expect(deps.enrichCalls).toHaveLength(3);

        await Effect.runPromise(attachMissingLogos(db, deps));
        expect(deps.enrichCalls).toHaveLength(5);
    });

    it("does not paint a row the user changed while the lookup was out", async () => {
        await seedRow(db, "photo", "Intermarche");
        await seedRow(db, "renamed", "Intermarche");
        await seedRow(db, "recurrencied", "Intermarche");
        await seedRow(db, "still", "Intermarche");
        const deps = makeDeps({
            persist: () =>
                Effect.tryPromise(async () => {
                    await db
                        .update(transactions)
                        .set({ imageUri: "file:///photos/mine.jpg" })
                        .where(eq(transactions.id, "photo"));
                    await db.update(transactions).set({ note: "Carrefour" }).where(eq(transactions.id, "renamed"));
                    await db.update(transactions).set({ currency: "VES" }).where(eq(transactions.id, "recurrencied"));
                    return { imageColor: "#ff0000", imageUri: "file:///photos/logo.jpg" };
                }),
        });

        await expect(Effect.runPromise(attachMissingLogos(db, deps))).resolves.toBe(1);

        await expect(rowImage(db, "photo")).resolves.toMatchObject({ imageUri: "file:///photos/mine.jpg" });
        await expect(rowImage(db, "renamed")).resolves.toMatchObject({ imageUri: null });
        await expect(rowImage(db, "recurrencied")).resolves.toMatchObject({ imageUri: null });
        await expect(rowImage(db, "still")).resolves.toMatchObject({ imageUri: "file:///photos/logo.jpg" });
    });

    it("keeps every lookup on-device when the cloud is off, and asks as soon as it is on", async () => {
        await seedRow(db, "a", "Intermarche");
        await seedRow(db, "b", "Uber Eats");
        const off = makeDeps({ enrich: null });

        await expect(Effect.runPromise(attachMissingLogos(db, off))).resolves.toBe(1);
        expect(off.fetched).toStrictEqual(["ubereats.com"]);

        const on = makeDeps();
        await expect(Effect.runPromise(attachMissingLogos(db, on))).resolves.toBe(1);
        expect(on.enrichCalls).toStrictEqual(["Intermarche"]);
    });

    it("does not paint a row a peer's edit reached while the lookup was out", async () => {
        await seedRow(db, "a", "Intermarche");
        const deps = makeDeps({
            persist: () =>
                Effect.tryPromise(async () => {
                    await db.update(transactions).set({ updatedAt: JUST_AFTER_NOW }).where(eq(transactions.id, "a"));
                    return { imageColor: null, imageUri: "file:///photos/logo.jpg" };
                }),
        });

        await expect(Effect.runPromise(attachMissingLogos(db, deps))).resolves.toBe(0);
        await expect(rowImage(db, "a")).resolves.toMatchObject({ imageUri: null });
    });
});

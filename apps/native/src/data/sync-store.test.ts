import * as Effect from "effect/Effect";
import { expect, test, vi } from "vite-plus/test";

vi.mock("@/lib/active-profile", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/active-profile")>()),
    activeProfileId: () => undefined,
}));

import type { Database } from "@/db/client";
import { transactions } from "@/db/schema";
import { migratedDatabase } from "@/db/test-database";
import { asCloudCall } from "@/lib/fake-cloud";

import { Meta } from "./app-meta-core";
import { outboxPendingCount, setSyncEnabled } from "./sync-outbox-core";
import * as SyncStore from "./sync-store";

const AT = new Date(1000);

async function addTransaction(db: Database, id: string): Promise<void> {
    await db.insert(transactions).values({
        amount: 10,
        date: AT,
        day: AT,
        id,
        income: false,
        month: AT,
        note: id,
        updatedAt: AT,
    });
}

const inbox = (onCall: () => void) => ({
    ack: asCloudCall(async () => {
        onCall();
        return null;
    }),
    inbox: asCloudCall(async () => {
        onCall();
        return [];
    }),
});

test("fails a pass that throws as a SyncError, so the engine logs it and keeps listening", async () => {
    const db = migratedDatabase({ foreignKeys: false });
    await Effect.runPromise(Meta.set(db, "syncEnabled", true));
    const malformedPage = asCloudCall(
        async () => JSON.parse("{}") as { cursor: number; hasMore: boolean; rows: never[] }
    );
    const error = await Effect.runPromise(
        SyncStore.make.pipe(
            Effect.flatMap((store) => store.sync(db)),
            Effect.provideService(SyncStore.SyncTransport, {
                pull: malformedPage,
                push: asCloudCall(async () => ({ accepted: 0, nextSeq: 1, skipped: 0 })),
            }),
            Effect.flip
        )
    );
    expect(error).toMatchObject({ _tag: "SyncError", stage: "pass" });
    expect(error.cause).toBeInstanceOf(TypeError);
});

test("a signed-out pass sets the flag, keeps the queue, skips the inbox, and a clean stamp clears it", async () => {
    const db = migratedDatabase({ foreignKeys: false });
    await Effect.runPromise(setSyncEnabled(db, true));
    await addTransaction(db, "t1");
    let inboxCalls = 0;

    const error = await Effect.runPromise(
        SyncStore.make.pipe(
            Effect.flatMap((store) => store.sync(db)),
            Effect.provideService(SyncStore.SyncTransport, {
                pull: asCloudCall(async () => null),
                push: asCloudCall(async () => null),
            }),
            Effect.provideService(
                SyncStore.InboxTransport,
                inbox(() => {
                    inboxCalls += 1;
                })
            ),
            Effect.flip
        )
    );

    expect(error).toMatchObject({ _tag: "SyncError", stage: "signedOut" });
    await expect(Effect.runPromise(Meta.get(db, "syncSignedOut"))).resolves.toBe(true);
    await expect(Effect.runPromise(outboxPendingCount(db))).resolves.toBe(1);
    expect(inboxCalls).toBe(0);

    const store = await Effect.runPromise(
        SyncStore.make.pipe(
            Effect.provideService(SyncStore.SyncTransport, {
                pull: asCloudCall(async ({ cursor }: { cursor: number }) => ({ cursor, hasMore: false, rows: [] })),
                push: asCloudCall(async () => ({ accepted: 1, nextSeq: 2, skipped: 0 })),
            })
        )
    );

    await Effect.runPromise(
        store.sync(db).pipe(
            Effect.provideService(
                SyncStore.InboxTransport,
                inbox(() => {
                    inboxCalls += 1;
                })
            )
        )
    );
    expect(inboxCalls).toBe(1);
    await expect(Effect.runPromise(Meta.get(db, "syncSignedOut"))).resolves.toBe(true);

    await Effect.runPromise(store.stamp(db));
    await expect(Effect.runPromise(Meta.get(db, "syncSignedOut"))).resolves.toBe(false);
    await expect(Effect.runPromise(Meta.get(db, "syncedAt"))).resolves.not.toBeNull();
});

/// <reference types="vite/client" />

import { storageComponent } from "@outlayr/storage/test";
import revenuecatTest from "convex-revenuecat/test";
import { convexTest } from "convex-test";
import type { TestConvex } from "convex-test";
import type { FunctionArgs } from "convex/server";
import { ConvexError } from "convex/values";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { api, internal } from "../convex/_generated/api";
import schema from "../convex/schema";
import { photoKeyFor } from "./lib/photoKeys";
import { MAX_PHOTO_BYTES, PHOTO_QUOTA_BYTES, PHOTO_QUOTA_FREE_BYTES, PHOTO_URL_BATCH_LIMIT } from "./photos";
import { authenticatedAs, seedAuthUser, seedProUser } from "./test.helpers";
import type { SeededIdentity } from "./test.helpers";

function harness() {
    const t = convexTest(schema, modules);
    revenuecatTest.register(t);
    t.registerComponent("storage", storageComponent.schema, storageComponent.modules);
    return t;
}

afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

const modules = import.meta.glob("../convex/**/*.ts");

type TestClient = TestConvex<typeof schema>;
type PushRows = FunctionArgs<typeof api.sync.push>["rows"];

const DEVICE = "device-aaaa";
const PHOTO = "k7q2x9f1.jpg";
const PROFILE_WORK = "0b8f3c3e-6a51-4c4e-9f3b-2a7d5e1c9a10";

function transactionRow(
    localId: string,
    options: { imageKey?: string | null; deletedAt?: number | null } = {}
): PushRows[number] {
    return {
        deletedAt: options.deletedAt ?? null,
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
            imageKey: options.imageKey ?? null,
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

function accountRow(localId: string, options: { imageKey?: string | null } = {}): PushRows[number] {
    return {
        deletedAt: null,
        fields: {
            currency: "USD",
            customColor: null,
            dateCreated: 1_700_000_000_000,
            emoji: null,
            icon: null,
            imageColor: null,
            imageKey: options.imageKey ?? null,
            initialBalance: 0,
            initialBalanceDate: 1_700_000_000_000,
            initialBalanceUsd: 0,
            name: "Checking",
            sortOrder: 0,
        },
        localId,
        table: "accounts",
        updatedAt: 100,
    };
}

function transactionPhotoRow(localId: string, options: { imageKey?: string | null } = {}): PushRows[number] {
    return {
        deletedAt: null,
        fields: {
            imageColor: null,
            imageKey: options.imageKey ?? null,
            sortOrder: 0,
            transactionId: "t1",
        },
        localId,
        table: "transactionPhotos",
        updatedAt: 100,
    };
}

function push(t: TestClient, who: SeededIdentity, rows: PushRows) {
    return authenticatedAs(t, who).mutation(api.sync.push, {
        deviceId: DEVICE,
        rows,
    });
}

async function storeSize(t: TestClient, key: string, bytes: number) {
    await t.mutation(internal.photos.recordPhotoSize, { bytes, key });
}

async function totalStored(t: TestClient, userId: string): Promise<number> {
    return await t.run(async (ctx) => {
        const rows = await ctx.db
            .query("photoSizes")
            .withIndex("by_user", (q) => q.eq("userId", userId))
            .collect();
        return rows.reduce((total, row) => total + row.bytes, 0);
    });
}

// Points the storage component at a bucket that answers HEAD with one size and accepts DELETE, so no bytes leave
// the test.
function useBucket(objectBytes: number | null) {
    vi.stubEnv("S3_ACCESS_KEY_ID", "test-access-key");
    vi.stubEnv("S3_BUCKET", "photos");
    vi.stubEnv("S3_ENDPOINT", "https://bucket.test");
    vi.stubEnv("S3_REGION", "us-east-1");
    vi.stubEnv("S3_SECRET_ACCESS_KEY", "test-secret-key");
    vi.stubEnv("STORAGE_PROVIDER", "s3");
    const methods: string[] = [];
    vi.stubGlobal(
        "fetch",
        vi.fn(async (request: Request) => {
            methods.push(request.method);
            if (request.method === "DELETE") {
                return new Response(null, { status: 204 });
            }
            if (objectBytes === null) {
                return new Response(null, { status: 404 });
            }
            return new Response(null, {
                headers: { "content-length": String(objectBytes), etag: '"etag"' },
                status: 200,
            });
        })
    );
    return methods;
}

describe("requestUpload", () => {
    it("refuses a caller with no session", async () => {
        const t = harness();

        await expect(t.mutation(api.photos.requestUpload, { name: PHOTO })).rejects.toThrow(ConvexError);
    });

    it("refuses once the account is at its storage ceiling", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        await storeSize(t, photoKeyFor(owner.userId, "big.jpg"), PHOTO_QUOTA_BYTES);

        await expect(
            authenticatedAs(t, owner).mutation(api.photos.requestUpload, {
                name: PHOTO,
            })
        ).rejects.toThrow(ConvexError);
    });

    it("refuses bytes above the photo cap before minting a url", async () => {
        const t = harness();
        const owner = await seedProUser(t);

        await expect(
            authenticatedAs(t, owner).mutation(api.photos.requestUpload, {
                bytes: MAX_PHOTO_BYTES + 1,
                name: PHOTO,
            })
        ).rejects.toMatchObject({ data: { code: "PHOTO_TOO_LARGE", limit: MAX_PHOTO_BYTES } });
        await expect(t.run((ctx) => ctx.db.query("photoSizes").collect())).resolves.toHaveLength(0);
    });

    it("refuses bytes that would cross the account's ceiling", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        await storeSize(t, photoKeyFor(owner.userId, "big.jpg"), PHOTO_QUOTA_BYTES - 10);

        await expect(
            authenticatedAs(t, owner).mutation(api.photos.requestUpload, {
                bytes: 11,
                name: PHOTO,
            })
        ).rejects.toMatchObject({ data: { code: "PHOTO_QUOTA_EXCEEDED", limit: PHOTO_QUOTA_BYTES } });
    });

    it("refuses a negative size from an account at its ceiling", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        await storeSize(t, photoKeyFor(owner.userId, "big.jpg"), PHOTO_QUOTA_BYTES);
        const request = (bytes: number) =>
            authenticatedAs(t, owner).mutation(api.photos.requestUpload, { bytes, name: PHOTO });

        await expect(request(-1e12)).rejects.toMatchObject({ data: { code: "PHOTO_SIZE_INVALID" } });
        await expect(request(0)).rejects.toMatchObject({ data: { code: "PHOTO_QUOTA_EXCEEDED" } });
    });

    it("mints a url while the account is still under the ceiling", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        await storeSize(t, photoKeyFor(owner.userId, "big.jpg"), PHOTO_QUOTA_BYTES - 1);

        const { key } = await authenticatedAs(t, owner).mutation(api.photos.requestUpload, { name: PHOTO });
        expect(key).toBe(photoKeyFor(owner.userId, PHOTO));
    });

    it("rejects an unusable name without weighing the account first", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        await storeSize(t, photoKeyFor(owner.userId, "big.jpg"), PHOTO_QUOTA_BYTES);

        await expect(
            authenticatedAs(t, owner).mutation(api.photos.requestUpload, { name: "../other/a.jpg" })
        ).rejects.toThrow("Not a photo file name");
    });

    it("weighs only the caller's own photos", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const stranger = await seedProUser(t);
        await storeSize(t, photoKeyFor(stranger.userId, "big.jpg"), PHOTO_QUOTA_BYTES);

        const { key } = await authenticatedAs(t, owner).mutation(api.photos.requestUpload, { name: PHOTO });
        expect(key).toBe(photoKeyFor(owner.userId, PHOTO));
    });

    it("refuses a half-set bucket instead of storing somewhere else", async () => {
        vi.stubEnv("R2_BUCKET", "photos");
        const t = harness();
        const owner = await seedProUser(t);

        await expect(
            authenticatedAs(t, owner).mutation(api.photos.requestUpload, { name: PHOTO })
        ).rejects.toMatchObject({ data: { code: "STORAGE_UNCONFIGURED" } });
    });
});

describe("accounting for what an account stores", () => {
    it("replaces a re-uploaded name's size instead of adding to it", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const key = photoKeyFor(owner.userId, PHOTO);

        await storeSize(t, key, 100);
        await storeSize(t, key, 200);

        await expect(totalStored(t, owner.userId)).resolves.toBe(200);
    });
});

describe("confirmUpload", () => {
    it("refuses a key belonging to another account", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const stranger = await seedProUser(t);

        await expect(
            authenticatedAs(t, owner).action(api.photos.confirmUpload, {
                key: photoKeyFor(stranger.userId, PHOTO),
            })
        ).rejects.toThrow(ConvexError);
    });

    it("records an object the component cannot find as zero bytes instead of failing", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const key = photoKeyFor(owner.userId, PHOTO);

        await expect(authenticatedAs(t, owner).action(api.photos.confirmUpload, { key })).resolves.toBeNull();

        await expect(totalStored(t, owner.userId)).resolves.toBe(0);
    });

    it("refuses an object over the cap and drops it with its reservation", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const key = photoKeyFor(owner.userId, PHOTO);
        await storeSize(t, key, 0);
        const methods = useBucket(MAX_PHOTO_BYTES + 1);
        vi.useFakeTimers();

        await expect(authenticatedAs(t, owner).action(api.photos.confirmUpload, { key })).rejects.toMatchObject({
            data: { code: "PHOTO_TOO_LARGE", limit: MAX_PHOTO_BYTES },
        });
        await t.finishAllScheduledFunctions(vi.runAllTimers);
        vi.useRealTimers();

        await expect(t.run((ctx) => ctx.db.query("photoSizes").collect())).resolves.toHaveLength(0);
        expect(methods).toContain("DELETE");
    });
});

describe("weighing unconfirmed uploads", () => {
    it("drops a reservation whose upload never arrived", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const methods = useBucket(null);
        vi.useFakeTimers();

        await authenticatedAs(t, owner).mutation(api.photos.requestUpload, { name: PHOTO });
        await t.finishAllScheduledFunctions(vi.runAllTimers);
        vi.useRealTimers();

        await expect(t.run((ctx) => ctx.db.query("photoSizes").collect())).resolves.toHaveLength(0);
        expect(methods).toContain("HEAD");
    });

    it("weighs bytes sent with a retry's url after the first look dropped the reservation", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        useBucket(null);
        vi.useFakeTimers();
        const upload = () => authenticatedAs(t, owner).mutation(api.photos.requestUpload, { name: PHOTO });

        await upload();
        vi.advanceTimersByTime(800_000);
        await upload();
        vi.advanceTimersByTime(200_000);
        await t.finishInProgressScheduledFunctions();
        await expect(t.run((ctx) => ctx.db.query("photoSizes").collect())).resolves.toHaveLength(0);

        useBucket(1234);
        await t.finishAllScheduledFunctions(vi.runAllTimers);
        vi.useRealTimers();

        await expect(totalStored(t, owner.userId)).resolves.toBe(1234);
    });

    it("drops an oversize object written through a reused url after its confirm", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const key = photoKeyFor(owner.userId, PHOTO);
        useBucket(1234);
        vi.useFakeTimers();

        await authenticatedAs(t, owner).mutation(api.photos.requestUpload, { name: PHOTO });
        await authenticatedAs(t, owner).action(api.photos.confirmUpload, { key });
        const methods = useBucket(MAX_PHOTO_BYTES + 1);
        await t.finishAllScheduledFunctions(vi.runAllTimers);
        vi.useRealTimers();

        await expect(t.run((ctx) => ctx.db.query("photoSizes").collect())).resolves.toHaveLength(0);
        expect(methods).toContain("DELETE");
    });

    it("records the size of an object whose confirm never ran", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        useBucket(1234);
        vi.useFakeTimers();

        await authenticatedAs(t, owner).mutation(api.photos.requestUpload, { name: PHOTO });
        await t.finishAllScheduledFunctions(vi.runAllTimers);
        vi.useRealTimers();

        await expect(totalStored(t, owner.userId)).resolves.toBe(1234);
    });

    it("deletes an object the sweep finds over the cap", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const methods = useBucket(MAX_PHOTO_BYTES + 1);
        vi.useFakeTimers();

        await authenticatedAs(t, owner).mutation(api.photos.requestUpload, { name: PHOTO });
        await t.finishAllScheduledFunctions(vi.runAllTimers);
        vi.useRealTimers();

        await expect(t.run((ctx) => ctx.db.query("photoSizes").collect())).resolves.toHaveLength(0);
        expect(methods).toContain("DELETE");
    });
});

describe("readUrls", () => {
    it("refuses a caller with no session", async () => {
        const t = harness();

        await expect(t.mutation(api.photos.readUrls, { keys: [] })).rejects.toThrow(ConvexError);
    });

    it("refuses a batch bigger than the limit", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const keys = Array.from({ length: PHOTO_URL_BATCH_LIMIT + 1 }, (_, i) =>
            photoKeyFor(owner.userId, `p${i}.jpg`)
        );

        await expect(authenticatedAs(t, owner).mutation(api.photos.readUrls, { keys })).rejects.toThrow(ConvexError);
    });

    it("drops a key belonging to another account rather than minting for it", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const stranger = await seedProUser(t);

        await expect(
            authenticatedAs(t, owner).mutation(api.photos.readUrls, {
                keys: [photoKeyFor(stranger.userId, PHOTO)],
            })
        ).resolves.toStrictEqual([]);
    });
});

describe("minted uploads", () => {
    it("records the key before handing out the url, so an unconfirmed one is still findable", async () => {
        const t = harness();
        const owner = await seedProUser(t);

        const { key } = await authenticatedAs(t, owner).mutation(api.photos.requestUpload, { name: PHOTO });

        await expect(t.run((ctx) => ctx.db.query("photoSizes").collect())).resolves.toMatchObject([
            { bytes: 0, key, userId: owner.userId },
        ]);
    });

    it("refuses once too many minted keys are still unweighed", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const caller = authenticatedAs(t, owner);
        for (let index = 0; index < 50; index += 1) {
            await caller.mutation(api.photos.requestUpload, { name: `photo-${index}.jpg` });
        }

        await expect(caller.mutation(api.photos.requestUpload, { name: "one-too-many.jpg" })).rejects.toThrow(
            ConvexError
        );
    });

    it("a retry of the same name takes no new slot", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const caller = authenticatedAs(t, owner);

        await caller.mutation(api.photos.requestUpload, { name: PHOTO });
        await caller.mutation(api.photos.requestUpload, { name: PHOTO });

        await expect(t.run((ctx) => ctx.db.query("photoSizes").collect())).resolves.toHaveLength(1);
    });
});

describe("releaseUnreferenced", () => {
    it("keeps an object a live row still names", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const key = photoKeyFor(owner.userId, PHOTO);
        await push(t, owner, [transactionRow("t1", { imageKey: key })]);

        await expect(
            authenticatedAs(t, owner).mutation(api.photos.releaseUnreferenced, {
                key,
            })
        ).resolves.toStrictEqual({ released: false });
    });

    it("keeps an object only a tombstoned row names", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const key = photoKeyFor(owner.userId, PHOTO);
        await push(t, owner, [transactionRow("t1", { deletedAt: 200, imageKey: key })]);

        await expect(
            authenticatedAs(t, owner).mutation(api.photos.releaseUnreferenced, {
                key,
            })
        ).resolves.toStrictEqual({ released: false });
    });

    it("keeps an object only an account logo names", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const key = photoKeyFor(owner.userId, PHOTO);
        await push(t, owner, [accountRow("a1", { imageKey: key })]);

        await expect(
            authenticatedAs(t, owner).mutation(api.photos.releaseUnreferenced, {
                key,
            })
        ).resolves.toStrictEqual({ released: false });
    });

    it("keeps an object only an attached photo row names", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const key = photoKeyFor(owner.userId, PHOTO);
        await push(t, owner, [transactionPhotoRow("p1", { imageKey: key })]);

        await expect(
            authenticatedAs(t, owner).mutation(api.photos.releaseUnreferenced, {
                key,
            })
        ).resolves.toStrictEqual({ released: false });
    });

    it("keeps an object only an attachment row names", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const key = photoKeyFor(owner.userId, "invoice.pdf");
        await push(t, owner, [
            {
                deletedAt: null,
                fields: { imageKey: key, name: "invoice.pdf", sortOrder: 0, transactionId: "t1" },
                localId: "att-1",
                table: "transactionAttachments",
                updatedAt: 100,
            },
        ]);

        await expect(
            authenticatedAs(t, owner).mutation(api.photos.releaseUnreferenced, {
                key,
            })
        ).resolves.toStrictEqual({ released: false });
    });

    it("keeps an object a profile's row names when released from that profile", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const key = photoKeyFor(owner.userId, PHOTO);
        await authenticatedAs(t, owner).mutation(api.sync.push, {
            deviceId: DEVICE,
            profileId: PROFILE_WORK,
            rows: [transactionRow("t1", { imageKey: key })],
        });

        await expect(
            authenticatedAs(t, owner).mutation(api.photos.releaseUnreferenced, {
                key,
                profileId: PROFILE_WORK,
            })
        ).resolves.toStrictEqual({ released: false });
    });

    it("keeps an object another profile still names when released from Personal", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const key = photoKeyFor(owner.userId, PHOTO);
        await push(t, owner, [
            {
                deletedAt: null,
                fields: {
                    customColor: null,
                    dateCreated: 100,
                    emoji: null,
                    icon: null,
                    imageColor: null,
                    imageKey: null,
                    name: "Work",
                    sortOrder: 0,
                },
                localId: PROFILE_WORK,
                table: "profiles",
                updatedAt: 100,
            },
        ]);
        await authenticatedAs(t, owner).mutation(api.sync.push, {
            deviceId: DEVICE,
            profileId: PROFILE_WORK,
            rows: [transactionRow("t1", { imageKey: key })],
        });

        await expect(
            authenticatedAs(t, owner).mutation(api.photos.releaseUnreferenced, { key })
        ).resolves.toStrictEqual({ released: false });
    });

    it("does not see another account's row as a reference", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const stranger = await seedProUser(t);
        const key = photoKeyFor(owner.userId, PHOTO);
        await push(t, stranger, [transactionRow("t1", { imageKey: key })]);
        const storageId = await t.run(async (ctx) => await ctx.storage.store(new Blob(["bytes"])));
        await authenticatedAs(t, owner).action(api.photos.confirmUpload, { key, storageId });

        const released = await authenticatedAs(t, owner).mutation(api.photos.releaseUnreferenced, { key });

        expect(released).toStrictEqual({ released: true });
    });

    it("refuses a key the caller does not own, and says so", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const stranger = await seedProUser(t);

        await expect(
            authenticatedAs(t, stranger).mutation(api.photos.releaseUnreferenced, {
                key: photoKeyFor(owner.userId, PHOTO),
            })
        ).rejects.toThrow("does not belong to this account");
    });
});

// Nothing writes `photoObjects` any more; these rows model what a deployment stored before the component.
describe("legacy photoObjects rows", () => {
    async function seedLegacy(t: TestClient, key: string) {
        const storageId = await t.run(async (ctx) => await ctx.storage.store(new Blob(["bytes"])));
        await t.run(async (ctx) => {
            await ctx.db.insert("photoObjects", { key, storageId });
        });
        return storageId;
    }

    it("mints a read url for a key that carries an app storage id", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const key = photoKeyFor(owner.userId, PHOTO);
        await seedLegacy(t, key);

        const urls = await authenticatedAs(t, owner).mutation(api.photos.readUrls, { keys: [key] });

        expect(urls).toHaveLength(1);
        expect(urls[0]?.key).toBe(key);
    });

    it("releasing an unreferenced key drops the mapping and the bytes", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const key = photoKeyFor(owner.userId, PHOTO);
        const storageId = await seedLegacy(t, key);

        const released = await authenticatedAs(t, owner).mutation(api.photos.releaseUnreferenced, { key });

        expect(released).toStrictEqual({ released: true });
        await expect(t.run(async (ctx) => await ctx.db.query("photoObjects").collect())).resolves.toHaveLength(0);
        await expect(t.run(async (ctx) => await ctx.storage.getUrl(storageId))).resolves.toBeNull();
    });
});

describe("the plan's upload quota", () => {
    it("mints a url for a free personal ledger under the free ceiling", async () => {
        const t = harness();
        const free = await seedAuthUser(t);
        await storeSize(t, photoKeyFor(free.userId, "big.jpg"), PHOTO_QUOTA_FREE_BYTES - 1);

        const { key } = await authenticatedAs(t, free).mutation(api.photos.requestUpload, { name: "receipt.jpg" });
        expect(key).toBe(photoKeyFor(free.userId, "receipt.jpg"));
    });

    it("refuses a free personal ledger at the free ceiling", async () => {
        const t = harness();
        const free = await seedAuthUser(t);
        await storeSize(t, photoKeyFor(free.userId, "big.jpg"), PHOTO_QUOTA_FREE_BYTES);

        await expect(
            authenticatedAs(t, free).mutation(api.photos.requestUpload, { name: "receipt.jpg" })
        ).rejects.toMatchObject({ data: { code: "PHOTO_QUOTA_EXCEEDED", limit: PHOTO_QUOTA_FREE_BYTES } });
    });

    it("still refuses a profile upload without Pro", async () => {
        const t = harness();
        const free = await seedAuthUser(t);

        await expect(
            authenticatedAs(t, free).mutation(api.photos.requestUpload, {
                name: "receipt.jpg",
                profileId: PROFILE_WORK,
            })
        ).rejects.toThrow("Pro");
    });
});

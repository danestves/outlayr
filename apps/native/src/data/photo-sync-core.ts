import { ConvexError } from "convex/values";
import { and, eq, isNotNull, isNull } from "drizzle-orm";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import { CloudError } from "@/lib/cloud-error";

import type { SpendDb } from "./budget-spent";
import { isMerchantKey, merchantKeyOfFile, PHOTO_TABLES, photoFileName, photoUriFor } from "./photo-store-core";
import type { PhotoFiles } from "./photo-store-core";
import type { PhotoTable } from "./sync-tables";

export type PhotoUploadMethod = "POST" | "PUT";

// Bytes land BEFORE the key is recorded: a key naming an object never uploaded fails on every device forever,
// while bytes with no key are reused next pass. The key lands BEFORE the local path, which is device-local and
// derived from it.
export interface PhotoTransport {
    /** `storageId` is what Convex file storage's upload answers with; a bucket addresses by key and returns none. */
    confirmUpload: (key: string, storageId: string | null) => Effect.Effect<void, CloudError>;
    /** Null for a missing object: a 404 is a delete racing this fetch, not a failure. */
    get: (url: string) => Effect.Effect<Uint8Array | null, CloudError>;
    put: (url: string, bytes: Uint8Array, method: PhotoUploadMethod) => Effect.Effect<string | null, CloudError>;
    /** A key the account cannot read is left out, or its url answers `get` with null. */
    readUrls: (keys: readonly string[]) => Effect.Effect<{ key: string; url: string }[], CloudError>;
    release: (key: string) => Effect.Effect<void, CloudError>;
    requestUpload: (
        name: string,
        bytes: number
    ) => Effect.Effect<{ key: string; method?: PhotoUploadMethod; url: string }, CloudError>;
}

const PhotoTransferOperation = Schema.Literals(["download", "release", "rows", "upload"]);

export class PhotoTransferError extends Schema.TaggedError<PhotoTransferError>()("PhotoTransferError", {
    cause: Schema.Defect(),
    operation: PhotoTransferOperation,
}) {
    override get message(): string {
        return `Photo ${this.operation} failed`;
    }
}

const transfer = <A>(operation: typeof PhotoTransferOperation.Type, run: () => PromiseLike<A>) =>
    Effect.tryPromise({ catch: (cause) => new PhotoTransferError({ cause, operation }), try: run });

const remote = <A>(operation: typeof PhotoTransferOperation.Type, effect: Effect.Effect<A, CloudError>) =>
    Effect.mapError(effect, (cause) => new PhotoTransferError({ cause, operation }));

const files = <A>(operation: typeof PhotoTransferOperation.Type, run: () => A) =>
    Effect.try({ catch: (cause) => new PhotoTransferError({ cause, operation }), try: run });

// At or under the server's `PHOTO_URL_BATCH_LIMIT`, and small because a pass runs on the foreground app.
export const PHOTO_SYNC_BATCH = 25;

export interface PhotoSyncResult {
    downloaded: number;
    released: number;
    uploaded: number;
}

export function photoNameFromKey(key: string): string | null {
    const segments = key.split("/");
    const name = segments.at(-1);
    return segments.length >= 2 && name ? name : null;
}

// The key's last segment IS the device file name, so a retried upload lands on the same key instead of orphaning bytes.
function keyMatchesPhoto(imageKey: string | null, imageUri: string): boolean {
    return imageKey !== null && photoNameFromKey(imageKey) === photoFileName(imageUri);
}

// A key that already names these bytes, or a merchant logo whose key is set, has nothing left to send.
function needsUpload(imageUri: string, imageKey: string | null): boolean {
    if (keyMatchesPhoto(imageKey, imageUri)) {
        return false;
    }
    const merchantKey = merchantKeyOfFile(photoFileName(imageUri));
    return merchantKey === null || imageKey !== merchantKey;
}

const decodeCode = Schema.decodeUnknownOption(Schema.Struct({ code: Schema.String }));

// The server refuses a photo over its cap before minting a url and would refuse it on every pass too.
const oversize = (error: PhotoTransferError) =>
    error.cause instanceof CloudError &&
    error.cause.cause instanceof ConvexError &&
    Option.exists(decodeCode(error.cause.cause.data), ({ code }) => code === "PHOTO_TOO_LARGE");

interface PhotoRow {
    id: string;
    imageKey: string | null;
    imageUri: string | null;
}

const photoRows = Effect.fn("PhotoSync.photoRows")(function* photoRows(
    db: SpendDb,
    photoTable: PhotoTable,
    live: "uploadable" | "downloadable"
) {
    // SAFETY: a runtime table choice erases the generated row type; the selected columns are common to every table.
    return (yield* transfer("rows", () =>
        db
            .select({
                id: photoTable.id,
                imageKey: photoTable.imageKey,
                imageUri: photoTable.imageUri,
            })
            .from(photoTable.table)
            .where(
                live === "uploadable"
                    ? isNotNull(photoTable.imageUri)
                    : and(isNotNull(photoTable.imageKey), isNull(photoTable.imageUri))
            )
    )) as PhotoRow[];
});

// Releasing the superseded key is best-effort: the server re-checks references, and a leaked object costs storage
// where a lost one costs a photo. `updatedAt` is bumped so the new key can't lose a merge to an older peer edit.
export const uploadPhotos = Effect.fn("PhotoSync.uploadPhotos")(function* uploadPhotos(
    db: SpendDb,
    photoFiles: PhotoFiles,
    transport: PhotoTransport,
    now: Date
) {
    let uploaded = 0;
    let released = 0;
    const releaseKey = (key: string) =>
        remote("release", transport.release(key)).pipe(
            Effect.as(1),
            // Leaked, not lost. A later server-side sweep reclaims it.
            Effect.catchTags({ PhotoTransferError: () => Effect.succeed(0) })
        );

    for (const photoTable of PHOTO_TABLES) {
        // PHOTO_SYNC_BATCH caps the pass by counting uploads that have already finished, so each photo's
        // request/put/confirm handshake has to complete before the next row is considered; running them together would
        // send the whole ledger's photos in one pass.
        for (const row of yield* photoRows(db, photoTable, "uploadable")) {
            if (uploaded >= PHOTO_SYNC_BATCH) {
                return { released, uploaded };
            }
            const uri = row.imageUri;
            if (uri === null || !needsUpload(uri, row.imageKey)) {
                continue;
            }

            const name = photoFileName(uri);
            const merchantKey = merchantKeyOfFile(name);
            if (merchantKey !== null) {
                if (row.imageKey !== merchantKey) {
                    yield* transfer("upload", () =>
                        db
                            .update(photoTable.table)
                            .set({ imageKey: merchantKey, updatedAt: now })
                            .where(and(eq(photoTable.id, row.id), eq(photoTable.imageUri, uri)))
                    );
                    const superseded = row.imageKey;
                    if (superseded !== null && !isMerchantKey(superseded)) {
                        released += yield* releaseKey(superseded);
                    }
                }
                continue;
            }

            const bytes = yield* files("upload", () => photoFiles.read(name));
            if (name === "" || bytes === null) {
                // Launch reconciliation owns a missing file; re-pointing here would duplicate it against a stale read.
                continue;
            }

            const superseded = row.imageKey;
            const ticket = yield* remote("upload", transport.requestUpload(name, bytes.byteLength)).pipe(
                Effect.catchIf(oversize, () => Effect.succeed(null))
            );
            // The photo stays on this device; the refusal comes before any bytes move, so a retry costs one call.
            if (ticket === null) {
                continue;
            }
            const { key, url, method } = ticket;
            // Older servers minted PUT-only urls and sent no method.
            const storageId = yield* remote("upload", transport.put(url, bytes, method ?? "PUT"));
            yield* remote("upload", transport.confirmUpload(key, storageId));

            yield* transfer("upload", () =>
                db
                    .update(photoTable.table)
                    .set({ imageKey: key, updatedAt: now })
                    // A photo replaced while the bytes were in flight must not get the key of the one that went up.
                    .where(and(eq(photoTable.id, row.id), eq(photoTable.imageUri, uri)))
            );
            uploaded += 1;

            if (superseded !== null && superseded !== key && !isMerchantKey(superseded)) {
                released += yield* releaseKey(superseded);
            }
        }
    }

    return { released, uploaded };
});

export const pendingPhotoUploads = Effect.fn("PhotoSync.pendingPhotoUploads")(function* pendingPhotoUploads(
    db: SpendDb
) {
    let pending = 0;
    for (const photoTable of PHOTO_TABLES) {
        for (const row of yield* photoRows(db, photoTable, "uploadable")) {
            if (row.imageUri !== null && needsUpload(row.imageUri, row.imageKey)) {
                pending += 1;
            }
        }
    }
    return pending;
});

// A url that answers nothing is the delete race: the key stays and the next pass retries. Clearing it would turn a
// transient 404 into permanent loss when two devices disagree about a delete.
export const downloadPhotos = Effect.fn("PhotoSync.downloadPhotos")(function* downloadPhotos(
    db: SpendDb,
    photoFiles: PhotoFiles,
    transport: PhotoTransport
) {
    const wanted = new Map<string, { photoTable: PhotoTable; id: string; name: string }[]>();
    const onDisk = new Set((yield* files("download", () => photoFiles.list())).map((photo) => photo.name));
    let downloaded = 0;

    const repoint = (photoTable: PhotoTable, id: string, name: string) =>
        transfer("download", () =>
            db
                .update(photoTable.table)
                // No `updatedAt` bump: the path is device-local and does not replicate.
                .set({ imageUri: photoUriFor(photoFiles.directoryUri, name) })
                .where(eq(photoTable.id, id))
        );

    // Each table is read and repointed on the one SQLite connection the pass is still walking, so issuing the tables
    // together interleaves writes into the middle of a read.
    for (const photoTable of PHOTO_TABLES) {
        for (const row of yield* photoRows(db, photoTable, "downloadable")) {
            const key = row.imageKey;
            const name = key === null ? null : photoNameFromKey(key);
            if (key === null || name === null) {
                continue;
            }
            if (onDisk.has(name)) {
                yield* repoint(photoTable, row.id, name);
                continue;
            }
            const bucket = wanted.get(key) ?? [];
            bucket.push({ id: row.id, name, photoTable });
            wanted.set(key, bucket);
        }
    }

    const keys = [...wanted.keys()].slice(0, PHOTO_SYNC_BATCH);
    if (keys.length === 0) {
        return 0;
    }

    // `get` holds a whole photo's bytes in memory until they are written out, so fetching the batch together would
    // hold PHOTO_SYNC_BATCH photos at once on a handset.
    for (const { key, url } of yield* remote("download", transport.readUrls(keys))) {
        const bytes = yield* remote("download", transport.get(url));
        if (bytes === null) {
            continue;
        }
        // These updates share the one SQLite connection the loop keeps downloading against, so issuing them together
        // interleaves the writes with the next photo's fetch.
        for (const { photoTable, id, name } of wanted.get(key) ?? []) {
            yield* files("download", () => {
                photoFiles.write(name, bytes);
            });
            yield* repoint(photoTable, id, name);
            downloaded += 1;
        }
    }

    return downloaded;
});

export const downloadEveryPhoto = Effect.fn("PhotoSync.downloadEveryPhoto")(function* downloadEveryPhoto(
    db: SpendDb,
    photoFiles: PhotoFiles,
    transport: PhotoTransport
) {
    for (;;) {
        // A pass fetches one batch, and what the next pass still wants depends on what this one wrote.
        if ((yield* downloadPhotos(db, photoFiles, transport)) === 0) {
            return;
        }
    }
});

export const runPhotoSync = Effect.fn("PhotoSync.runPhotoSync")(function* runPhotoSync(
    db: SpendDb,
    photoFiles: PhotoFiles,
    transport: PhotoTransport,
    now: Date = new Date()
) {
    const { uploaded, released } = yield* uploadPhotos(db, photoFiles, transport, now);
    const downloaded = yield* downloadPhotos(db, photoFiles, transport);
    const result: PhotoSyncResult = { downloaded, released, uploaded };
    return result;
});

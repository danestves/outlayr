import type { Allocation } from "@outlayr/money/split";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { migrate } from "drizzle-orm/expo-sqlite/migrator";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import { Meta } from "@/data/app-meta-core";
import { findCategoryByName, getCategoryById } from "@/data/categories-core";
import { profileLedgerExists } from "@/data/profile-ledger-files";
import { drainOutbox } from "@/data/sync-engine-core";
import { SYNCED_SPECS } from "@/data/sync-tables";
import { transactionsRepo } from "@/data/transactions-core";
import { closeDatabase, openDatabase } from "@/db/client";
import type { Database } from "@/db/client";
import { ensureOutboxTriggers } from "@/db/outbox-triggers";
import { tags, transactionTags } from "@/db/schema";
import { databaseNameFor } from "@/domain/profiles";
import { pushTransportFor } from "@/lib/cloud-sync";
import { isCloudAccount } from "@/lib/convex";
import { activeLedgerIsJoined } from "@/lib/joined-profiles";

import migrationsBundle from "../../drizzle/migrations";
import { writeEntry } from "./entry-commit";
import type { EntryCommit } from "./entry-commit";

const MoveOperation = Schema.Literals(["read", "write"]);

export class MoveEntryError extends Schema.TaggedError<MoveEntryError>()("MoveEntryError", {
    cause: Schema.Defect(),
    operation: MoveOperation,
}) {
    override get message(): string {
        return `Entry move ${this.operation} failed`;
    }
}

const guard = <A>(operation: "read" | "write", run: () => A) =>
    Effect.try({ catch: (cause) => new MoveEntryError({ cause, operation }), try: run });

const migrateLedger = (db: Database) =>
    Effect.tryPromise({
        catch: (cause) => new MoveEntryError({ cause, operation: "read" }),
        try: () => migrate(db, migrationsBundle),
    });

const liveNames = (rows: readonly { name: string | null }[]) =>
    rows.flatMap((row) => (row.name == null || row.name.trim() === "" ? [] : [row.name]));

function storedTagNames(source: Database, entryId: string): string[] {
    return liveNames(
        source
            .select({ name: tags.name })
            .from(transactionTags)
            .innerJoin(tags, eq(tags.id, transactionTags.tagId))
            .where(
                and(
                    eq(transactionTags.transactionId, entryId),
                    isNull(transactionTags.deletedAt),
                    isNull(tags.deletedAt)
                )
            )
            .all()
    );
}

// Tag ids belong to the source ledger, so the target matches or creates each tag by name.
function tagNamesOf(source: Database, entryId: string, picked: EntryCommit["tags"]): string[] {
    if (picked === undefined) {
        return storedTagNames(source, entryId);
    }
    const named =
        picked.tagIds.length === 0
            ? []
            : liveNames(source.select({ name: tags.name }).from(tags).where(inArray(tags.id, picked.tagIds)).all());
    return [...new Set([...named, ...picked.pendingNames])];
}

function remapCategoryId(source: Database, target: Database, categoryId: string | null): string | null {
    const category = categoryId === null ? null : getCategoryById(source, categoryId);
    if (category == null) {
        return null;
    }
    const byPreset = category.preset === null ? null : findCategoryByName(target, category.preset, category.income);
    return byPreset ?? findCategoryByName(target, category.name ?? "", category.income);
}

/** Sync runs only for the open profile, so the moved row would otherwise wait in this ledger's outbox. */
const pushTargetLedger = Effect.fn("EntryMove.pushTargetLedger")(function* pushTargetLedger(
    profileId: string | undefined
) {
    const target = openDatabase(databaseNameFor(profileId));
    yield* drainOutbox(target, pushTransportFor(profileId)).pipe(
        Effect.ensuring(closeDatabase(target).pipe(Effect.ignore))
    );
});

export interface MoveEntryInput {
    readonly accountId: string;
    /** What a normal save of the open editor would write; its `db` is the source ledger. */
    readonly commit: Omit<EntryCommit, "carry" | "initial" | "installments">;
    readonly entryId: string;
    readonly profileId: string | undefined;
}

/** Writes a new copy in the target ledger first, so a failure anywhere leaves a duplicate instead of a loss. */
export const moveEntryToProfile = Effect.fn("EntryMove.moveEntryToProfile")(function* moveEntryToProfile(
    input: MoveEntryInput
) {
    const { commit, entryId } = input;
    const source = commit.db;
    if (input.profileId !== undefined && !profileLedgerExists(input.profileId)) {
        return yield* new MoveEntryError({ cause: new Error("Its ledger is gone"), operation: "read" });
    }
    const target = yield* guard("read", () => openDatabase(databaseNameFor(input.profileId)));
    const movedId = yield* Effect.gen(function* moveInTarget() {
        yield* migrateLedger(target);
        yield* guard("read", () => ensureOutboxTriggers(target, SYNCED_SPECS));
        const targetSyncEnabled = yield* guard("read", () => Meta.getSync(target, "syncEnabled"));
        const joinedSource = activeLedgerIsJoined();
        const splits = commit.splits && {
            allocations: commit.splits.allocations.map((allocation): Allocation => ({
                amount: allocation.amount,
                categoryId: remapCategoryId(source, target, allocation.categoryId),
            })),
            decimals: commit.splits.decimals,
        };
        const retargeted: EntryCommit = {
            attachments: commit.attachments?.map((draft) => ({
                ...draft,
                id: null,
                // A joined source's photo key belongs to another account, and the server drops foreign keys on push.
                imageKey: joinedSource && draft.imageUri !== null ? null : draft.imageKey,
            })),
            db: target,
            draft: {
                ...commit.draft,
                accountId: input.accountId,
                categoryId: remapCategoryId(source, target, commit.draft.categoryId),
                // A null currency means the ledger's own, which the target may not share.
                currency: commit.draft.currency ?? Meta.getSync(source, "currency"),
                fee: () => null,
                schedule: null,
            },
            pendingCategory: commit.pendingCategory,
            source: commit.source,
            splits,
            tags: { pendingNames: tagNamesOf(source, entryId, commit.tags), tagIds: [] },
        };
        const written = yield* writeEntry(retargeted);
        return { id: written, targetSyncEnabled };
    }).pipe(Effect.ensuring(closeDatabase(target).pipe(Effect.ignore)));
    yield* transactionsRepo
        .remove(source, entryId, yield* DateTime.nowAsDate)
        .pipe(Effect.catchCause((cause) => Effect.logWarning("Moved entry but could not delete the original", cause)));
    if (movedId.targetSyncEnabled && isCloudAccount()) {
        yield* Effect.forkDetach(
            pushTargetLedger(input.profileId).pipe(
                Effect.catchCause((cause) => Effect.logWarning("Failed to push the moved entry", cause))
            )
        );
    }
    return movedId.id;
});

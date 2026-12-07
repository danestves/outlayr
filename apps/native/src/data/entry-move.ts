import { isPerson } from "@outlayr/money/account-kind";
import { and, eq, isNull } from "drizzle-orm";
import { migrate } from "drizzle-orm/expo-sqlite/migrator";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import type { Account } from "@/data/accounts-core";
import type { Category } from "@/data/categories-core";
import { SYNCED_SPECS } from "@/data/sync-tables";
import { closeDatabase, openDatabase } from "@/db/client";
import type { Database } from "@/db/client";
import { ensureOutboxTriggers } from "@/db/outbox-triggers";
import { accounts, categories, installmentPlans, transactions, transfers } from "@/db/schema";
import { pickerOrder } from "@/domain/account-order";
import { databaseNameFor } from "@/domain/profiles";

import migrationsBundle from "../../drizzle/migrations";
import { Meta } from "./app-meta-core";
import { profileLedgerExists } from "./profile-ledger-files";

const MoveOperation = Schema.Literals(["read"]);

export class EntryMoveReadError extends Schema.TaggedError<EntryMoveReadError>()("EntryMoveReadError", {
    cause: Schema.Defect(),
    operation: MoveOperation,
}) {
    override get message(): string {
        return `Entry move ${this.operation} failed`;
    }
}

const read = <A>(run: () => A) =>
    Effect.try({ catch: (cause) => new EntryMoveReadError({ cause, operation: "read" }), try: run });

const migrateLedger = (db: Database) =>
    Effect.tryPromise({
        catch: (cause) => new EntryMoveReadError({ cause, operation: "read" }),
        try: () => migrate(db, migrationsBundle),
    });

export interface MoveTargetDescriptor {
    readonly name: string;
    readonly profileId: string | undefined;
    readonly shared: boolean;
}

export interface MoveTargetProfile extends MoveTargetDescriptor {
    readonly accounts: readonly Account[];
    readonly categories: readonly Category[];
    readonly currency: string;
    readonly syncEnabled: boolean;
}

export interface MoveEntryFlags {
    readonly feeChildren: boolean;
    readonly installmentPurchase: boolean;
    readonly loans: boolean;
}

export interface MoveContext {
    readonly flags: MoveEntryFlags;
    readonly targets: readonly MoveTargetProfile[];
}

const accountsOf = (db: Database): Account[] => {
    const rows = db
        .select()
        .from(accounts)
        .where(and(isNull(accounts.deletedAt), isNull(accounts.archivedAt)))
        .orderBy(accounts.sortOrder)
        .all()
        .filter((account) => !isPerson(account));
    const byHand = Meta.getSync(db, "accountsByHand");
    return pickerOrder(rows, byHand);
};

const categoriesOf = (db: Database): Category[] =>
    db.select().from(categories).where(isNull(categories.deletedAt)).orderBy(categories.sortOrder).all();

function readTarget(descriptor: MoveTargetDescriptor): Effect.Effect<MoveTargetProfile | null, EntryMoveReadError> {
    if (descriptor.profileId !== undefined && !profileLedgerExists(descriptor.profileId)) {
        return Effect.succeed(null);
    }
    return Effect.gen(function* readLedger() {
        const db = yield* read(() => openDatabase(databaseNameFor(descriptor.profileId)));
        return yield* Effect.gen(function* readPrepared() {
            yield* migrateLedger(db);
            yield* read(() => ensureOutboxTriggers(db, SYNCED_SPECS));
            const [accountRows, categoryRows, syncEnabled, currency] = yield* read(
                () =>
                    [
                        accountsOf(db),
                        categoriesOf(db),
                        Meta.getSync(db, "syncEnabled"),
                        Meta.getSync(db, "currency"),
                    ] as const
            );
            return { ...descriptor, accounts: accountRows, categories: categoryRows, currency, syncEnabled };
        }).pipe(Effect.ensuring(closeDatabase(db).pipe(Effect.ignore)));
    });
}

/** Reads every candidate ledger once, skipping one that vanished or cannot be read. */
export const readMoveContext = Effect.fn("EntryMove.readContext")(function* readMoveContext(
    source: Database,
    entryId: string,
    descriptors: readonly MoveTargetDescriptor[]
) {
    const [feeRows, planRows, loanRows] = yield* Effect.all([
        read(() =>
            source
                .select({ id: transactions.id })
                .from(transactions)
                .where(and(eq(transactions.feeForId, entryId), isNull(transactions.deletedAt)))
                .limit(1)
                .all()
        ),
        read(() =>
            source
                .select({ id: installmentPlans.id })
                .from(installmentPlans)
                .where(and(eq(installmentPlans.transactionId, entryId), isNull(installmentPlans.deletedAt)))
                .limit(1)
                .all()
        ),
        read(() =>
            source
                .select({ id: transfers.id })
                .from(transfers)
                .where(and(eq(transfers.splitForId, entryId), isNull(transfers.deletedAt)))
                .limit(1)
                .all()
        ),
    ]);
    const flags = {
        feeChildren: feeRows.length > 0,
        installmentPurchase: planRows.length > 0,
        loans: loanRows.length > 0,
    };
    const targets: (MoveTargetProfile | null)[] = [];
    for (const descriptor of descriptors) {
        targets.push(
            yield* readTarget(descriptor).pipe(
                Effect.catchTags({
                    EntryMoveReadError: (error) =>
                        Effect.logWarning("Failed to read a move target", error).pipe(Effect.as(null)),
                })
            )
        );
    }
    return { flags, targets: targets.filter((target): target is MoveTargetProfile => target !== null) };
});

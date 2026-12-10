import { api } from "@outlayr/backend/convex/_generated/api";
import type { Doc } from "@outlayr/backend/convex/_generated/dataModel";
import { useMirror } from "@outlayr/shared/lifecycle";
import { convexCollectionOptions } from "@tanstack/convex-db-collection";
import { collectionOptions, useDbClient } from "@tanstack/react-db";
import type {
    Collection,
    CollectionConfig,
    CollectionOptions,
    DbClient,
    DehydratedDbState,
    NonSingleResult,
    SyncConfig,
    UtilsRecord,
} from "@tanstack/react-db";
import { ConvexError } from "convex/values";
import { useMemo, useSyncExternalStore } from "react";

import { convexClient } from "./convex";
import { CONVEX, SERVER } from "./db";
import type { LedgerConvex } from "./db";
import type { LedgerBooks, RateRow } from "./ledger-books";
import { createLedgerSync, isSavedCursor } from "./ledger-sync";
import type { LedgerSync, PulledRow, Seeded as SeedMeta } from "./ledger-sync";
import { profileOf, pushRows } from "./ledger-write";
import { noteLedgerLanding } from "./page-load-timing";
import type { LedgerLanding } from "./page-load-timing";
import { browserRatesPublic } from "./profile";
import { noteProfileLost, profileLossCode } from "./profile-loss";
import { removeProfileAndSwitch } from "./profile-switch";
import { keepRateRow, publicRateRow, quotedCurrencies, rateCursors, rateWindowAt } from "./public-rates";

const convexOf = (db: DbClient) => db.requireDependency<LedgerConvex>(CONVEX);
const onServer = (db: DbClient) => db.getDependency<boolean>(SERVER) === true;

type TagTable = "tags" | "transactionTags";

type RecordTable = "transactionAttachments" | "transactionSplits";

type Stored = { [Table in Exclude<keyof LedgerBooks, "appMeta" | "exchangeRates">]: LedgerBooks[Table][number] } & {
    [Table in RecordTable | TagTable]: Doc<Table>;
};

type DocTable = keyof Stored;
type SyncedTable = DocTable | "appMeta";

// oxlint-disable-next-line typescript/consistent-type-definitions -- hydration chunks take string-keyed records, which an interface is not.
export type MetaRow = {
    key: string;
    updatedAt: number;
    value: string | null;
};

const metaOf = (row: PulledRow): MetaRow => ({
    key: row.localId,
    updatedAt: row.updatedAt,
    // oxlint-disable-next-line anti-slop/no-runtime-typeof -- pullSince types every table's fields loosely; this is the boundary.
    value: typeof row.fields.value === "string" ? row.fields.value : null,
});

const docOf = <Table extends DocTable>(row: PulledRow) =>
    // SAFETY: push checks a row's fields against the schema of the table it names,
    // so a pulled row is that table's document.
    ({
        ...row.fields,
        _creationTime: row.updatedAt,
        _id: row.localId,
        deletedAt: row.deletedAt,
        deviceId: row.deviceId,
        localId: row.localId,
        restoredAt: row.restoredAt,
        seq: row.seq,
        updatedAt: row.updatedAt,
        userId: "",
    }) as Stored[Table];

type Loadable = Pick<Collection, "preload" | "reload" | "status">;

const start = (collection: Loadable) => (collection.status === "error" ? collection.reload() : collection.preload());

const RETRY_WAITS_MS = [500, 1500, 4000, 8000];

// A busy server can time this query out at Convex's 1 s limit, and one failure must not sink the page.
// A ConvexError is a refusal (no Pro, signed out), which would only say the same thing again.
const load = async (collection: Loadable) => {
    for (const wait of RETRY_WAITS_MS) {
        try {
            // oxlint-disable-next-line no-await-in-loop -- each try waits on the one before it.
            return await start(collection);
        } catch (error) {
            if (error instanceof ConvexError) {
                throw error;
            }
            // oxlint-disable-next-line no-await-in-loop -- the wait is the point.
            await new Promise((resolve) => {
                setTimeout(resolve, wait);
            });
        }
    }
    return start(collection);
};

const syncedTables: SyncedTable[] = [];
const openers: ((db: DbClient) => Loadable)[] = [];

// A restored seed carries plain strings; only a table this client syncs has a name the pull knows.
const syncedSeededTables = (tables: readonly string[]) =>
    tables.filter((table): table is SyncedTable => syncedTables.some((known) => known === table));

const ledgerTable = <Row extends object, Key extends string | number, Utils extends UtilsRecord>(
    options: CollectionOptions<Row, Key, never, Utils> & NonSingleResult
) => {
    openers.push((db) => db.collection(options));
    return options;
};

const engines = new WeakMap<DbClient, LedgerSync<SyncedTable>>();

export function ledgerSync(db: DbClient) {
    const running = engines.get(db);
    if (running) {
        return running;
    }
    const convex = convexOf(db);
    const profileId = profileOf(db);
    const scope = profileId === null ? {} : { profileId };
    const engine = createLedgerSync({
        onStale: () => window.location.reload(),
        onStopped: (error) => {
            if (profileId !== null && profileLossCode(error) !== null) {
                noteProfileLost();
                void removeProfileAndSwitch(profileId);
            }
        },
        source: {
            head: () => convex.watchQuery(api.sync.currentSeq, scope),
            pull: (cursor, seeded) =>
                convex.watchQuery(api.sync.pullSinceV2, {
                    cursor,
                    ...(seeded && { seeded: { ...seeded, tables: syncedSeededTables(seeded.tables) } }),
                    tables: syncedTables,
                    ...scope,
                }),
        },
        tables: syncedTables,
    });
    engines.set(db, engine);
    noteLedgerLanding(landingOf(engine));
    return engine;
}

async function landingOf(engine: LedgerSync<SyncedTable>): Promise<LedgerLanding | null> {
    try {
        await engine.landed();
        return { ...engine.stats(), landedMs: Math.round(performance.now()) };
    } catch {
        return null;
    }
}

const nothingSynced = () => 0;
const noChanges = () => () => undefined;

/** The seq the ledger tables show, so a bank comparison waits for the rows a pull filed. */
export function useSyncedThrough(): number {
    const db = useDbClient();
    // The server's DbClient has no Convex client to sync with, so it renders as nothing synced yet.
    const sync = onServer(db) ? null : ledgerSync(db);
    return useSyncExternalStore(sync?.subscribe ?? noChanges, sync?.syncedThrough ?? nothingSynced, nothingSynced);
}

interface Storing<Row> {
    getKey: (row: Row) => string;
    keepsDeleted: boolean;
    rowOf: (pulled: PulledRow) => Row;
}

type Seeded = DehydratedDbState["collections"][number]["rows"][number];

const seeders = new Map<SyncedTable, (rows: readonly PulledRow[]) => Seeded[]>();

// A row changed while the server paged through the pull comes back again on a later page, so the last copy wins.
const seederOf =
    <Row extends object>(storing: Storing<Row>) =>
    (rows: readonly PulledRow[]) => {
        const latest = new Map(
            rows.map((row) => {
                const value = storing.rowOf(row);
                return [storing.getKey(value), { deleted: row.deletedAt !== null, value }] as const;
            })
        );
        return [...latest].flatMap(([key, { deleted, value }]) =>
            deleted && !storing.keepsDeleted ? [] : [{ key, value }]
        );
    };

// The server pulls the whole ledger before it renders, so its tables are seeded through hydration and never subscribe.
// The cursor is held only to hand it on to the browser's tables.
const serverSync = <Row extends object>(): SyncConfig<Row, string> => {
    let meta: unknown;
    return {
        exportSyncMeta: () => meta,
        importSyncMeta: (seeded) => {
            meta = seeded;
        },
        sync: ({ markReady }) => {
            markReady();
        },
    };
};

const syncedConfig = <Row extends object>(db: DbClient, table: SyncedTable, storing: Storing<Row>) => {
    if (onServer(db)) {
        return { gcTime: 0, getKey: storing.getKey, id: `ledger.${table}`, sync: serverSync<Row>() };
    }
    const sync: SyncConfig<Row, string> = {
        exportSyncMeta: () => ledgerSync(db).saved(),
        importSyncMeta: (meta) => {
            if (isSavedCursor(meta)) {
                ledgerSync(db).restore(table, meta);
            }
        },
        rowUpdateMode: "full",
        sync: ({ begin, commit, fail, markReady, write }) =>
            ledgerSync(db).attach(table, {
                apply: (rows) => {
                    begin();
                    for (const row of rows) {
                        if (row.deletedAt === null || storing.keepsDeleted) {
                            write({ type: "update", value: storing.rowOf(row) });
                        } else {
                            write({ key: row.localId, type: "delete" });
                        }
                    }
                    return commit();
                },
                fail,
                ready: markReady,
            }),
    };
    return { gcTime: 0, getKey: storing.getKey, id: `ledger.${table}`, sync };
};

const docs = <Table extends DocTable>(table: Table, keepsDeleted = true) => {
    syncedTables.push(table);
    const storing: Storing<Stored[Table]> = { getKey: (row) => row.localId, keepsDeleted, rowOf: docOf<Table> };
    seeders.set(table, seederOf(storing));
    return collectionOptions(`ledger.${table}`, (db) => syncedConfig(db, table, storing));
};

export const saveMeta = async (db: DbClient, mutations: readonly { modified: MetaRow }[]) => {
    const seq = await pushRows(
        db,
        mutations.map(({ modified }) => ({
            deletedAt: null,
            fields: { value: modified.value },
            localId: modified.key,
            table: "appMeta",
            updatedAt: modified.updatedAt,
        }))
    );
    await ledgerSync(db).reached(seq);
};

const settings = () => {
    syncedTables.push("appMeta");
    const storing: Storing<MetaRow> = { getKey: (row) => row.key, keepsDeleted: true, rowOf: metaOf };
    seeders.set("appMeta", seederOf(storing));
    return collectionOptions("ledger.appMeta", (db): CollectionConfig<MetaRow, string> => ({
        ...syncedConfig(db, "appMeta", storing),
        onInsert: ({ transaction }) => saveMeta(db, transaction.mutations),
        onUpdate: ({ transaction }) => saveMeta(db, transaction.mutations),
    }));
};

export const ledgerCollections = {
    accounts: ledgerTable(docs("accounts")),
    appMeta: ledgerTable(settings()),
    budgetPlans: ledgerTable(docs("budgetPlans")),
    budgets: ledgerTable(docs("budgets")),
    categories: ledgerTable(docs("categories")),
    exchangeRates: collectionOptions("ledger.exchangeRates", (db) =>
        onServer(db) || browserRatesPublic()
            ? {
                  getKey: (row: ExchangeRate) => row._id,
                  id: "ledger.exchangeRates",
                  sync: serverSync<ExchangeRate>(),
              }
            : convexCollectionOptions<typeof api.ledger.exchangeRates, RateRow>({
                  client: convexOf(db),
                  getKey: (row) => row._id,
                  queryArgs: {},
                  id: "ledger.exchangeRates",
                  query: api.ledger.exchangeRates,
              })
    ),
    installmentAllocations: ledgerTable(docs("installmentAllocations")),
    installmentPlans: ledgerTable(docs("installmentPlans")),
    installments: ledgerTable(docs("installments")),
    mainBudget: ledgerTable(docs("mainBudget")),
    outsideMoves: ledgerTable(docs("outsideMoves")),
    outsidePayments: ledgerTable(docs("outsidePayments")),
    savingsGoals: ledgerTable(docs("savingsGoals")),
    tags: ledgerTable(docs("tags")),
    transactionAttachments: ledgerTable(docs("transactionAttachments")),
    transactionSplits: ledgerTable(docs("transactionSplits")),
    transactionTags: ledgerTable(docs("transactionTags")),
    transactions: ledgerTable(docs("transactions", false)),
    transfers: ledgerTable(docs("transfers", false)),
} satisfies Record<keyof LedgerBooks | RecordTable | TagTable, { id: string }>;

export type ExchangeRate = LedgerBooks["exchangeRates"][number];

export function useMissingRates(books: LedgerBooks) {
    const db = useDbClient();
    const quoteKey = useMemo(() => quotedCurrencies(books).join("|"), [books]);
    useMirror([db, quoteKey], () => {
        if (!browserRatesPublic()) {
            return;
        }
        const wanted = new Set(quoteKey === "" ? [] : quoteKey.split("|"));
        const at = rateWindowAt();
        const stops = rateCursors(wanted).map((cursor) => {
            const watch = convexClient().watchQuery(api.exchangeRates.pullRates, { at, cursor });
            const apply = () => {
                let page: ReturnType<typeof watch.localQueryResult>;
                try {
                    page = watch.localQueryResult();
                } catch {
                    return;
                }
                if (page === undefined) {
                    return;
                }
                const rows = page.rows
                    .filter((row) => keepRateRow(row, wanted))
                    .map((row) => {
                        const rate = publicRateRow(row);
                        return { key: rate._id, value: rate };
                    });
                if (rows.length > 0) {
                    db.applyCollectionChunk({ collectionId: ledgerCollections.exchangeRates.id, rows });
                }
            };
            const stop = watch.onUpdate(apply);
            apply();
            return stop;
        });
        return () => {
            for (const stop of stops) {
                stop();
            }
        };
    });
}

export const syncedTableNames = (): readonly SyncedTable[] => syncedTables;

export function pulledBooks(rows: readonly PulledRow[], exchangeRates: readonly ExchangeRate[]): LedgerBooks {
    const byTable = Map.groupBy(rows, (row) => row.table);
    const docsIn = <Table extends DocTable>(table: Table) => (byTable.get(table) ?? []).map(docOf<Table>);
    return {
        accounts: docsIn("accounts"),
        appMeta: (byTable.get("appMeta") ?? []).map(metaOf),
        budgetPlans: docsIn("budgetPlans"),
        budgets: docsIn("budgets"),
        categories: docsIn("categories"),
        exchangeRates,
        installmentAllocations: docsIn("installmentAllocations"),
        installmentPlans: docsIn("installmentPlans"),
        installments: docsIn("installments"),
        mainBudget: docsIn("mainBudget"),
        outsideMoves: docsIn("outsideMoves"),
        outsidePayments: docsIn("outsidePayments"),
        savingsGoals: docsIn("savingsGoals"),
        transactionSplits: docsIn("transactionSplits"),
        transactions: docsIn("transactions"),
        transfers: docsIn("transfers"),
    };
}

// The same chunks a client sync would have written, with the cursor their rows reach.
export function ledgerSeed(
    rows: readonly PulledRow[],
    cursor: number,
    rates: readonly ExchangeRate[],
    seeded?: SeedMeta
): DehydratedDbState["collections"] {
    const byTable = Map.groupBy(rows, (row) => row.table);
    const synced = syncedTables.map((table) => ({
        collectionId: `ledger.${table}`,
        rows: seeders.get(table)?.(byTable.get(table) ?? []) ?? [],
        syncMeta: { cursor, ...(seeded && { seeded }) },
    }));
    return [
        ...synced,
        {
            collectionId: ledgerCollections.exchangeRates.id,
            rows: rates.map((rate) => ({ key: rate._id, value: rate })),
        },
    ];
}

const landedClients = new WeakSet<DbClient>();
const landingListeners = new Set<() => void>();

export function markLanded(db: DbClient) {
    landedClients.add(db);
    for (const listener of landingListeners) {
        listener();
    }
}

const watchLanding = (changed: () => void) => {
    landingListeners.add(changed);
    return () => {
        landingListeners.delete(changed);
    };
};

const notLanded = () => false;

export function useLanded() {
    const db = useDbClient();
    return useSyncExternalStore(watchLanding, () => landedClients.has(db), notLanded);
}

export const preloadLedger = (db: DbClient) =>
    Promise.all([load(db.collection(ledgerCollections.exchangeRates)), ...openers.map((open) => start(open(db)))]);

const rowsOf = <Row extends object, Key extends string | number, Utils extends UtilsRecord>(
    db: DbClient,
    options: CollectionOptions<Row, Key, never, Utils> & NonSingleResult
) => db.collection(options).toArray;

interface Watched<Rows extends readonly unknown[]> {
    readonly toArray: Rows;
    subscribeChanges: (listener: () => void, options: { includeInitialState: false }) => { unsubscribe: () => void };
}

const sameRows = (left: readonly unknown[], right: readonly unknown[]) =>
    left.length === right.length && left.every((row, index) => row === right[index]);

// Not useLiveQuery: the router streams every live query's rows into the page beside the
// hydrated tables, so each row went twice.
export function rowStore<Rows extends readonly unknown[]>(collection: Watched<Rows>) {
    let rows = collection.toArray;
    return {
        read: () => rows,
        subscribe: (changed: () => void) => {
            // Without this, a subscription hides deletes of rows it never delivered, which is every row read at load.
            const subscription = collection.subscribeChanges(
                () => {
                    rows = collection.toArray;
                    changed();
                },
                { includeInitialState: false }
            );
            // A sync write can land between the render and this subscription.
            const now = collection.toArray;
            if (!sameRows(now, rows)) {
                rows = now;
                changed();
            }
            return () => subscription.unsubscribe();
        },
    };
}

export function useRows<Row extends object, Key extends string | number, Utils extends UtilsRecord>(
    options: CollectionOptions<Row, Key, never, Utils> & NonSingleResult
) {
    const collection = useDbClient().collection(options);
    const store = useMemo(() => rowStore(collection), [collection]);
    return useSyncExternalStore(store.subscribe, store.read, store.read);
}

export const ledgerBooks = (db: DbClient): LedgerBooks => ({
    accounts: rowsOf(db, ledgerCollections.accounts),
    appMeta: rowsOf(db, ledgerCollections.appMeta),
    budgetPlans: rowsOf(db, ledgerCollections.budgetPlans),
    budgets: rowsOf(db, ledgerCollections.budgets),
    categories: rowsOf(db, ledgerCollections.categories),
    exchangeRates: rowsOf(db, ledgerCollections.exchangeRates),
    installmentAllocations: rowsOf(db, ledgerCollections.installmentAllocations),
    installmentPlans: rowsOf(db, ledgerCollections.installmentPlans),
    installments: rowsOf(db, ledgerCollections.installments),
    mainBudget: rowsOf(db, ledgerCollections.mainBudget),
    outsideMoves: rowsOf(db, ledgerCollections.outsideMoves),
    outsidePayments: rowsOf(db, ledgerCollections.outsidePayments),
    savingsGoals: rowsOf(db, ledgerCollections.savingsGoals),
    transactionSplits: rowsOf(db, ledgerCollections.transactionSplits),
    transactions: rowsOf(db, ledgerCollections.transactions),
    transfers: rowsOf(db, ledgerCollections.transfers),
});

export function useLedgerBooks(): LedgerBooks {
    const accounts = useRows(ledgerCollections.accounts);
    const appMeta = useRows(ledgerCollections.appMeta);
    const budgetPlans = useRows(ledgerCollections.budgetPlans);
    const budgets = useRows(ledgerCollections.budgets);
    const categories = useRows(ledgerCollections.categories);
    const exchangeRates = useRows(ledgerCollections.exchangeRates);
    const installmentAllocations = useRows(ledgerCollections.installmentAllocations);
    const installmentPlans = useRows(ledgerCollections.installmentPlans);
    const installments = useRows(ledgerCollections.installments);
    const mainBudget = useRows(ledgerCollections.mainBudget);
    const outsideMoves = useRows(ledgerCollections.outsideMoves);
    const outsidePayments = useRows(ledgerCollections.outsidePayments);
    const savingsGoals = useRows(ledgerCollections.savingsGoals);
    const transactionSplits = useRows(ledgerCollections.transactionSplits);
    const transactions = useRows(ledgerCollections.transactions);
    const transfers = useRows(ledgerCollections.transfers);
    return useMemo(
        () => ({
            accounts,
            appMeta,
            budgetPlans,
            budgets,
            categories,
            exchangeRates,
            installmentAllocations,
            installmentPlans,
            installments,
            mainBudget,
            outsideMoves,
            outsidePayments,
            savingsGoals,
            transactionSplits,
            transactions,
            transfers,
        }),
        [
            accounts,
            appMeta,
            budgetPlans,
            budgets,
            categories,
            exchangeRates,
            installmentAllocations,
            installmentPlans,
            installments,
            mainBudget,
            outsideMoves,
            outsidePayments,
            savingsGoals,
            transactionSplits,
            transactions,
            transfers,
        ]
    );
}

export type Tag = Stored["tags"];
export type TagLink = Stored["transactionTags"];

export interface TagBooks {
    links: readonly TagLink[];
    tags: readonly Tag[];
}

export const tagBooks = (db: DbClient): TagBooks => ({
    links: rowsOf(db, ledgerCollections.transactionTags),
    tags: rowsOf(db, ledgerCollections.tags),
});

export function useTagBooks(): TagBooks {
    const links = useRows(ledgerCollections.transactionTags);
    const tags = useRows(ledgerCollections.tags);
    return useMemo(() => ({ links, tags }), [links, tags]);
}

export type Attachment = Stored["transactionAttachments"];
export type SplitPart = Stored["transactionSplits"];

export interface RecordBooks {
    attachments: readonly Attachment[];
    splits: readonly SplitPart[];
}

export const recordBooks = (db: DbClient): RecordBooks => ({
    attachments: rowsOf(db, ledgerCollections.transactionAttachments),
    splits: rowsOf(db, ledgerCollections.transactionSplits),
});

export function useRecordBooks(): RecordBooks {
    const attachments = useRows(ledgerCollections.transactionAttachments);
    const splits = useRows(ledgerCollections.transactionSplits);
    return useMemo(() => ({ attachments, splits }), [attachments, splits]);
}

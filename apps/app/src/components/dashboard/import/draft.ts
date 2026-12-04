import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { useCallback, useSyncExternalStore } from "react";

import { FIELDS } from "@/lib/import-file";
import { scopedStorageKey } from "@/lib/profile";

import { decodePending } from "./pending";
import type { Pending } from "./pending";

export const DraftSource = Schema.Literals(["csv", "pdf", "notion"]);
export type DraftSource = typeof DraftSource.Type;

export const CategoryChoice = Schema.Union([
    Schema.Struct({ id: Schema.String, kind: Schema.Literal("existing") }),
    Schema.Struct({ kind: Schema.Literal("new"), name: Schema.String }),
    Schema.Struct({ kind: Schema.Literal("none") }),
]);
export type CategoryChoice = typeof CategoryChoice.Type;

export const AccountChoice = Schema.Union([
    Schema.Struct({ id: Schema.String, kind: Schema.Literal("existing") }),
    Schema.Struct({ kind: Schema.Literal("new"), type: Schema.Literals(["account", "card"]) }),
    Schema.Struct({ kind: Schema.Literal("skip") }),
]);
export type AccountChoice = typeof AccountChoice.Type;

const Suggestion = Schema.Struct({
    categoryName: Schema.String,
    domain: Schema.NullOr(Schema.String),
    label: Schema.String,
});

export const DraftStep = Schema.Literals(["match", "resolve", "review"]);
export type DraftStep = typeof DraftStep.Type;

const Draft = Schema.Struct({
    accounts: Schema.Record(Schema.String, AccountChoice),
    categories: Schema.Record(Schema.String, CategoryChoice),
    dateFormat: Schema.NullOr(Schema.String),
    /** Duplicates the user chose to bring in after all. */
    forced: Schema.Array(Schema.Number),
    header: Schema.Array(Schema.String),
    id: Schema.String,
    intoAccountId: Schema.NullOr(Schema.String),
    leftForLater: Schema.Boolean,
    name: Schema.String,
    readMs: Schema.NullOr(Schema.Number),
    rowCategories: Schema.Record(Schema.String, CategoryChoice),
    rows: Schema.Array(Schema.Array(Schema.String)),
    size: Schema.Number,
    source: DraftSource,
    step: DraftStep,
    suggestions: Schema.NullOr(Schema.Array(Suggestion)),
    targets: Schema.Array(Schema.Literals([...FIELDS, "skip"])),
    /** New rows the user unticked. */
    unticked: Schema.Array(Schema.Number),
    /** Statement pages with almost no text to read, likely scans, so the import may be missing rows. */
    unreadPages: Schema.Array(Schema.Number).pipe(Schema.withDecodingDefaultKey(Effect.succeed([]))),
});
export type Draft = typeof Draft.Type;

const KEY = "outlayr.importDraft.v1";
const PENDING_KEY = "outlayr.importPending.v1";
const STARTED_KEY = "outlayr.importCommitStarted.v1";
const decodeDraft = Schema.decodeUnknownOption(Schema.fromJsonString(Draft));

interface Held {
    draft: Draft | null;
    /** Whether the draft reached storage, so after a reload its plan can still be found by the draft id. */
    durable: boolean;
    /** Read back from storage rather than started in this tab: the review shows it picked up where it left off. */
    restored: boolean;
}

interface HeldChange {
    draft: Draft | null;
    restored: boolean;
}

const EMPTY: Held = { draft: null, durable: false, restored: false };

function storeFor(userId: string) {
    const key = scopedStorageKey(`${KEY}:${userId}`);
    const pendingKey = scopedStorageKey(`${PENDING_KEY}:${userId}`);
    const startedKey = scopedStorageKey(`${STARTED_KEY}:${userId}`);
    const listeners = new Set<() => void>();
    let held: Held | null = null;
    let heldPending: Pending | null = null;
    const forgetPending = () => {
        heldPending = null;
        try {
            globalThis.localStorage?.removeItem(pendingKey);
            globalThis.localStorage?.removeItem(startedKey);
        } catch {
            // Nothing stored is the same as cleared.
        }
    };
    const snapshot = (): Held => {
        if (held === null) {
            let raw: string | null = null;
            try {
                raw = globalThis.localStorage?.getItem(key) ?? null;
            } catch {
                raw = null;
            }
            const draft = raw === null ? null : Option.getOrNull(decodeDraft(raw));
            // A draft read back from storage is durable by definition.
            held = { draft, durable: draft !== null, restored: draft !== null };
        }
        return held;
    };
    const set = (next: HeldChange) => {
        let durable = false;
        try {
            const storage: Storage | undefined = globalThis.localStorage;
            if (next.draft === null) {
                storage?.removeItem(key);
                forgetPending();
            } else {
                storage?.setItem(key, JSON.stringify(next.draft));
            }
            durable = storage !== undefined;
        } catch {
            // The draft stays in this tab; holdPending refuses a commit it could not recover after a reload.
        }
        held = { ...next, durable };
        for (const listener of listeners) {
            listener();
        }
    };
    return {
        change: (change: Partial<Draft>) => {
            const { draft, restored } = snapshot();
            if (draft) {
                set({ draft: { ...draft, ...change }, restored });
            }
        },
        clear: () => set(EMPTY),
        snapshot,
        start: (draft: Draft) => {
            forgetPending();
            set({ draft, restored: false });
        },
        subscribe: (listener: () => void) => {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
        /** The resume notice is shown once; moving on from it settles the draft as this tab's. */
        settle: () => {
            const current = snapshot();
            if (current.restored) {
                held = { ...current, restored: false };
                for (const listener of listeners) {
                    listener();
                }
            }
        },
        /** The write a commit started but never settled, so a reload can replay its exact ids. */
        pending: (draftId: string): Pending | null => {
            if (heldPending?.draftId === draftId) {
                return heldPending;
            }
            try {
                const raw = globalThis.localStorage?.getItem(pendingKey) ?? null;
                const pending = raw === null ? null : decodePending(raw);
                return pending?.draftId === draftId ? pending : null;
            } catch {
                return null;
            }
        },
        holdPending: (pending: Pending) => {
            // Recovery finds the plan through the draft id, so a draft that never reached storage cannot replay it.
            if (!snapshot().durable) {
                return false;
            }
            try {
                // A few bytes, so a blocked store fails here rather than on the plan alone.
                globalThis.localStorage?.setItem(startedKey, "1");
            } catch {
                // A reload then knows a commit began only if the plan survives below.
            }
            try {
                globalThis.localStorage?.setItem(pendingKey, JSON.stringify(pending));
            } catch {
                // A marker alone cannot replay the commit, so Retry must go back through this write.
                if (heldPending?.draftId === pending.draftId) {
                    heldPending = null;
                }
                return false;
            }
            heldPending = pending;
            return true;
        },
        /** A commit began for this draft but its plan never reached storage, so a reload cannot replay it. */
        pendingLost: (draftId: string): boolean => {
            if (heldPending?.draftId === draftId) {
                return false;
            }
            try {
                if (globalThis.localStorage?.getItem(startedKey) === null) {
                    return false;
                }
                const raw = globalThis.localStorage?.getItem(pendingKey) ?? null;
                return (raw === null ? null : decodePending(raw))?.draftId !== draftId;
            } catch {
                return false;
            }
        },
        forgetPending,
    };
}

export type DraftStore = ReturnType<typeof storeFor>;

const stores = new Map<string, DraftStore>();

export function draftStore(userId: string): DraftStore {
    const store = stores.get(userId) ?? storeFor(userId);
    stores.set(userId, store);
    return store;
}

const serverSnapshot = () => EMPTY;

export function useDraft(store: DraftStore | null) {
    const subscribe = useCallback((listener: () => void) => store?.subscribe(listener) ?? (() => undefined), [store]);
    return useSyncExternalStore(subscribe, store?.snapshot ?? serverSnapshot, serverSnapshot);
}

/** A new destination makes the duplicate approvals for the old one meaningless. */
export function changeIntoAccount(store: DraftStore, draft: Draft, value: string | null) {
    if (value === draft.intoAccountId) {
        return;
    }
    store.change({ forced: [], intoAccountId: value });
}

export function newDraft(
    fields: Pick<Draft, "dateFormat" | "header" | "name" | "rows" | "size" | "source" | "step" | "targets"> &
        Partial<Pick<Draft, "intoAccountId" | "readMs" | "suggestions" | "unreadPages">>
): Draft {
    return {
        accounts: {},
        categories: {},
        forced: [],
        id: crypto.randomUUID(),
        intoAccountId: null,
        leftForLater: false,
        readMs: null,
        rowCategories: {},
        suggestions: null,
        unticked: [],
        unreadPages: [],
        ...fields,
    };
}

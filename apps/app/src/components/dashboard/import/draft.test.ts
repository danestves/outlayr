import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { planOf } from "@/lib/import-plan";

import type { Draft } from "./draft";
import { pendingOf } from "./pending";

const PENDING_KEY = "outlayr.importPending.v1:user-1";
const STARTED_KEY = "outlayr.importCommitStarted.v1:user-1";
const DRAFT_KEY = "outlayr.importDraft.v1:user-1";

const draft: Draft = {
    accounts: {},
    categories: {},
    dateFormat: null,
    forced: [],
    header: [],
    id: "draft-1",
    intoAccountId: null,
    leftForLater: false,
    name: "statement.csv",
    readMs: null,
    rowCategories: {},
    rows: [],
    size: 0,
    source: "csv",
    step: "review",
    suggestions: null,
    targets: [],
    unticked: [],
    unreadPages: [],
};

/** The plan is the one write too big for storage, as a full browser would refuse it. */
function fakeStorage() {
    const items = new Map<string, string>();
    return {
        clear: () => items.clear(),
        getItem: (key: string) => items.get(key) ?? null,
        key: (index: number) => [...items.keys()][index] ?? null,
        get length() {
            return items.size;
        },
        removeItem: (key: string) => {
            items.delete(key);
        },
        setItem: (key: string, value: string) => {
            if (key === PENDING_KEY) {
                throw new DOMException("Quota exceeded", "QuotaExceededError");
            }
            items.set(key, value);
        },
    };
}

/** A browser that refuses the listed keys, as one with storage blocked would. */
function blockedStorage(keys: readonly string[]) {
    const items = new Map<string, string>();
    return {
        clear: () => items.clear(),
        getItem: (key: string) => items.get(key) ?? null,
        key: (index: number) => [...items.keys()][index] ?? null,
        get length() {
            return items.size;
        },
        removeItem: (key: string) => {
            items.delete(key);
        },
        setItem: (key: string, value: string) => {
            if (keys.includes(key)) {
                throw new DOMException("Blocked", "SecurityError");
            }
            items.set(key, value);
        },
    };
}

const pendingOfDraft = () => {
    const { entryOf, plan } = planOf({
        accounts: new Map(),
        intoAccountId: null,
        newId: () => "entry-1",
        rows: [
            {
                amount: 3,
                at: Date.UTC(2026, 6, 29),
                category: { kind: "none" },
                currency: "USD",
                fileAccount: null,
                income: false,
                index: 0,
                label: "Coffee",
                name: "Coffee",
            },
        ],
    });
    return pendingOf({
        accountOf: new Map(),
        at: 123,
        balanceCheck: true,
        categoryOf: new Map(),
        draftId: draft.id,
        duplicates: 0,
        entryOf,
        plan,
    });
};

afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
});

describe("commit started marker", () => {
    it("refuses a marker-only commit that cannot be replayed", async () => {
        vi.stubGlobal("localStorage", fakeStorage());
        vi.resetModules();
        const first = await import("./draft");
        const store = first.draftStore("user-1");
        store.start(draft);
        expect(store.holdPending(pendingOfDraft())).toBe(false);
        // Nothing in memory to replay either, so Retry has to go back through the plan write.
        expect(store.pending(draft.id)).toBeNull();
        expect(store.pendingLost(draft.id)).toBe(true);

        vi.resetModules();
        const second = await import("./draft");
        const reloaded = second.draftStore("user-1");
        expect(reloaded.pending(draft.id)).toBeNull();
        expect(reloaded.pendingLost(draft.id)).toBe(true);
    });
});

describe("commit recovery state", () => {
    it("refuses a commit when the draft itself never reached storage", async () => {
        vi.stubGlobal("localStorage", blockedStorage([DRAFT_KEY]));
        vi.resetModules();
        const first = await import("./draft");
        const store = first.draftStore("user-1");
        store.start(draft);
        // Recovery finds the plan through the draft id, so a draft storage refused cannot lead back to it.
        expect(store.holdPending(pendingOfDraft())).toBe(false);
        expect(store.pending(draft.id)).toBeNull();
    });

    it("refuses a commit when neither the marker nor the plan reached storage", async () => {
        vi.stubGlobal("localStorage", blockedStorage([STARTED_KEY, PENDING_KEY]));
        vi.resetModules();
        const first = await import("./draft");
        const store = first.draftStore("user-1");
        expect(store.holdPending(pendingOfDraft())).toBe(false);
    });

    it("still stores the plan when only the marker write fails", async () => {
        vi.stubGlobal("localStorage", blockedStorage([STARTED_KEY]));
        vi.resetModules();
        const first = await import("./draft");
        const store = first.draftStore("user-1");
        store.start(draft);
        expect(store.holdPending(pendingOfDraft())).toBe(true);

        vi.resetModules();
        const second = await import("./draft");
        expect(second.draftStore("user-1").pending(draft.id)).not.toBeNull();
    });
});

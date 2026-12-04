import { describe, expect, it } from "vite-plus/test";

import { undoable } from "./store";
import type { ImportRecord } from "./store";

const record = (id: string, patch: Partial<ImportRecord> = {}): ImportRecord => ({
    accountIds: ["checking"],
    at: 1,
    createdAccountIds: [],
    createdCategoryIds: [],
    currency: "USD",
    duplicates: 0,
    entryIds: [`${id}-entry`],
    id,
    in: 0,
    inCount: 0,
    name: `${id}.csv`,
    out: 3,
    outCount: 1,
    repairPending: false,
    source: "csv",
    statement: null,
    transferIds: [],
    undoPending: false,
    undoneAt: null,
    ...patch,
});

describe("undoable", () => {
    it("hides a repair the server may have accepted without the browser seeing it", () => {
        expect(undoable([record("repair", { repairPending: true }), record("done")])).toBeNull();
    });

    it("hides every import while an undo is still being pushed", () => {
        expect(undoable([record("newest", { undoneAt: 1, undoPending: true }), record("older")])).toBeNull();
    });

    it("still offers the newest import that stands", () => {
        expect(undoable([record("newest"), record("done")])?.id).toBe("newest");
    });
});

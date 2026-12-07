import BetterSqlite3 from "better-sqlite3";
import { describe, expect, it } from "vite-plus/test";

import { applyMigrations } from "@/db/test-database";

const SPLIT_FOR_ID = "0055_split_for_id";

function reread(sqlite: BetterSqlite3.Database): string | undefined {
    const row = sqlite.prepare("SELECT value FROM appMeta WHERE key = 'syncReread'").get() as
        | { value: string }
        | undefined;
    return row?.value;
}

describe("the migration that adds split loans", () => {
    it("re-reads transfers once on a device that already synced", () => {
        const sqlite = new BetterSqlite3(":memory:");
        applyMigrations(sqlite, (file) => file < SPLIT_FOR_ID);
        sqlite.exec("DELETE FROM appMeta WHERE key = 'syncReread'");
        sqlite.exec("INSERT INTO appMeta (key, value) VALUES ('syncCursor', '42')");

        applyMigrations(sqlite, (file) => file >= SPLIT_FOR_ID);

        expect(reread(sqlite)).toBe("transfers");
    });

    it("queues nothing for a device that never synced", () => {
        const sqlite = new BetterSqlite3(":memory:");
        applyMigrations(sqlite);

        expect(reread(sqlite)).toBeUndefined();
    });
});

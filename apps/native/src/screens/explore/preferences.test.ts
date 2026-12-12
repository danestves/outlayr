import * as AtomRegistry from "effect/reactivity/AtomRegistry";
import { expect, test } from "vite-plus/test";

import { Meta } from "@/data/app-meta-core";
import { outbox } from "@/db/schema";
import { migratedDatabase } from "@/db/test-database";
import { unwrapAtomCommand } from "@/state/atom-command";

import { personalize, recordVisit, setPins, rememberSelection } from "./preferences";

test("does not record a visit without permission and clears the local history on opt-out without losing pins", async () => {
    const db = migratedDatabase();
    const registry = AtomRegistry.make();
    try {
        unwrapAtomCommand(await setPins.run(registry, { db, pins: ["year"] }));
        unwrapAtomCommand(await recordVisit.run(registry, { db, id: "accounts" }));
        expect(Meta.hasSync(db, "exploreVisits")).toBe(false);
        unwrapAtomCommand(await personalize.run(registry, { db, enabled: true }));
        unwrapAtomCommand(await recordVisit.run(registry, { db, id: "accounts" }));
        expect(Meta.getSync(db, "exploreVisits")?.accounts).toBeGreaterThan(0);
        unwrapAtomCommand(await rememberSelection.run(registry, { db, selection: { at: 1, ids: ["year"] } }));
        unwrapAtomCommand(await personalize.run(registry, { db, enabled: false }));
        unwrapAtomCommand(await rememberSelection.run(registry, { db, selection: { at: 2, ids: ["budgets"] } }));
        expect(Meta.hasSync(db, "exploreVisits")).toBe(false);
        expect(Meta.hasSync(db, "exploreSelection")).toBe(false);
        expect(Meta.getSync(db, "explorePins")).toStrictEqual(["year"]);
        expect(db.select().from(outbox).all()).toStrictEqual([]);
    } finally {
        registry.dispose();
    }
});

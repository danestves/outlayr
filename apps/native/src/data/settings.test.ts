import * as Effect from "effect/Effect";
import { beforeEach, describe, expect, it } from "vite-plus/test";

import type { Database } from "@/db/client";
import { migratedDatabase } from "@/db/test-database";

import { Meta } from "./app-meta-core";
import type { BoolSettingKey } from "./app-meta-registry";
import { mirrorTimeZone, remoteEnrichmentOn, seedClockPreference } from "./settings-core";

const makeDb = migratedDatabase;

describe("the 12/24-hour clock", () => {
    let db: Database;
    beforeEach(() => {
        db = makeDb();
    });

    it("never overrules a stored choice, not even a stored false", async () => {
        await Effect.runPromise(Meta.set(db, "use24HourClock", false));
        await Effect.runPromise(seedClockPreference(db, true));
        await expect(Effect.runPromise(Meta.get(db, "use24HourClock"))).resolves.toBe(false);
    });
});

describe("the mirrored time zone", () => {
    it("rewrites on a change of this device's zone, never over another device's pulled zone", async () => {
        const db = makeDb();
        const stored = () => Effect.runPromise(Meta.get(db, "timeZone"));
        await Effect.runPromise(mirrorTimeZone(db, "America/Caracas"));
        await Effect.runPromise(Meta.set(db, "timeZone", "Pacific/Niue"));

        await Effect.runPromise(mirrorTimeZone(db, "America/Caracas"));
        await expect(stored()).resolves.toBe("Pacific/Niue");

        await Effect.runPromise(mirrorTimeZone(db, "Europe/Madrid"));
        await expect(stored()).resolves.toBe("Europe/Madrid");
    });
});

describe("remoteEnrichmentOn", () => {
    it.each([
        [["aiEnrichment"], false],
        [["aiConsentV2"], false],
        [["aiConsentV2", "aiEnrichment"], true],
    ] as const)("with %j on, sends merchant names to an AI provider: %p", (keys, allowed) => {
        const on = new Set<BoolSettingKey>(keys);
        expect(remoteEnrichmentOn((key) => on.has(key))).toBe(allowed);
    });
});

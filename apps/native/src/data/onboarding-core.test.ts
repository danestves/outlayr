import * as Effect from "effect/Effect";
import { beforeEach, describe, expect, it } from "vite-plus/test";

import type { Database } from "@/db/client";
import { migratedDatabase } from "@/db/test-database";

import { Meta } from "./app-meta-core";
import { settleLegacyOnboarding } from "./onboarding-core";

const makeDb = migratedDatabase;

describe("settleLegacyOnboarding", () => {
    let db: Database;
    beforeEach(() => {
        db = makeDb();
    });

    it("backfills onboardingComplete for a pre-flow ledger and stamps the marker", async () => {
        await Effect.runPromise(Meta.set(db, "currencyChosen", true));

        await Effect.runPromise(settleLegacyOnboarding(db));

        await expect(Effect.runPromise(Meta.get(db, "onboardingComplete"))).resolves.toBe(true);
        await expect(Effect.runPromise(Meta.get(db, "onboardingGateMigrated"))).resolves.toBe(true);
    });
});

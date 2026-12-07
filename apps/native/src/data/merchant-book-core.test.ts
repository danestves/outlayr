import * as Effect from "effect/Effect";
import { describe, expect, it } from "vite-plus/test";

import { migratedDatabase } from "@/db/test-database";

import { recallMerchant, rememberMerchant } from "./merchant-book-core";
import type { RememberedAnswer } from "./merchant-book-core";

const NOW = Date.UTC(2026, 8, 19);

const AIRBNB: RememberedAnswer = {
    categoryName: "Travel",
    domain: "airbnb.com",
    emoji: null,
    isNewCategory: false,
    merchantName: "Airbnb",
    parentCategoryName: null,
    tags: ["lodging"],
};

describe("the merchant book", () => {
    it("answers another descriptor, and the clean name, for a merchant it has seen", async () => {
        const db = await migratedDatabase();
        await Effect.runPromise(rememberMerchant(db, "AIRBNB * HMASFW2JP2", "EUR", AIRBNB, NOW));

        await expect(Effect.runPromise(recallMerchant(db, "AIRBNB * ZX81KQ7", "EUR", NOW))).resolves.toMatchObject({
            domain: "airbnb.com",
        });
        await expect(Effect.runPromise(recallMerchant(db, "Airbnb", "EUR", NOW))).resolves.toMatchObject({
            categoryName: "Travel",
        });
        await expect(Effect.runPromise(recallMerchant(db, "Airbnb", "USD", NOW))).resolves.toBeNull();
    });
});

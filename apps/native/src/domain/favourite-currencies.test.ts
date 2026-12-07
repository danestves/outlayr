import { describe, expect, it } from "vite-plus/test";

import { seedFavourites } from "./favourite-currencies";

describe("the cluster a new ledger starts with", () => {
    it("prices a redenominated code under the name the catalogue carries", () => {
        expect(seedFavourites("VED")).toStrictEqual(["USD", "EUR", "VES"]);
    });
});

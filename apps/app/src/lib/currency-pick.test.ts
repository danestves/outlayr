import { describe, expect, it } from "vite-plus/test";

import { currencyOptionsFor } from "./currency-pick";

describe("currencyOptionsFor", () => {
    it("falls back to the catalog name for a code Intl rejects", () => {
        const options = currencyOptionsFor(["USDT", "usdt", "US"], "en");
        expect(options.map((option) => option.label)).toStrictEqual(["Tether", "usdt", "US"]);
    });
});

import { describe, expect, it } from "vite-plus/test";

import { currencyOptionsFor } from "./currency-pick";

describe("currencyOptionsFor", () => {
    it("labels codes Intl.DisplayNames rejects", () => {
        const options = currencyOptionsFor(["USDT", "usdt", "US"], "en");
        expect(options.map((option) => option.label)).toStrictEqual(["USDT", "usdt", "US"]);
    });
});

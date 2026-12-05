import { expect, test } from "vite-plus/test";

import { fillPrices } from "./price-text";

test("fillPrices rejects a price token that is not in the catalog", () => {
    expect(() => fillPrices("{price:US:pro_lifetime}")).toThrow(Error);
});

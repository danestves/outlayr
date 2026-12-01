import { offerPrice } from "@outlayr/money/pro-catalog";
import { expect, test } from "vite-plus/test";

import llms from "../public/llms.txt?raw";
import pricing from "../public/pricing.md?raw";

// These files are static, so a catalog price change would leave AI engines quoting the old one.
test("llms.txt and pricing.md quote the catalog's US Pro prices", () => {
    for (const offer of ["pro_monthly", "pro_annual", "pro_banking_monthly", "pro_banking_annual"] as const) {
        const price = `$${offerPrice(null, offer, "store").amount.toFixed(2)}`;
        expect(llms).toContain(price);
        expect(pricing).toContain(price);
    }
});

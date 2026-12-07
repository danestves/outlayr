import { describe, expect, it } from "vite-plus/test";

import { moneyFormatter } from "./money-format";

const currency = (code: string, options: Intl.NumberFormatOptions = {}) =>
    moneyFormatter("en-US", { currency: code, style: "currency", ...options });

describe("moneyFormatter", () => {
    it("keeps the sign in front of the figure", () => {
        expect(currency("USDT").format(-12.5)).toBe("USDT\u00A0-12.50");
        expect(currency("USDT", { signDisplay: "exceptZero" }).format(12.5)).toBe("USDT\u00A0+12.50");
    });

    it("keeps compact and whole-number options", () => {
        expect(currency("USDT", { maximumFractionDigits: 1, notation: "compact" }).format(12_500)).toBe(
            "USDT\u00A012.5K"
        );
        expect(currency("USDT", { maximumFractionDigits: 0 }).format(12.5)).toBe("USDT\u00A013");
    });
});

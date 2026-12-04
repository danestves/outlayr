import { describe, expect, it } from "vite-plus/test";

import { moneyFormatter } from "./money-format";

const currency = (code: string, options: Intl.NumberFormatOptions = {}) =>
    moneyFormatter("en-US", { currency: code, style: "currency", ...options });

describe("moneyFormatter", () => {
    it("writes a code Intl rejects as a plain prefix with the code's own decimals", () => {
        expect(currency("USDT").format(12.5)).toBe("USDT\u00A012.50");
        expect(currency("USDT").native).toBe(false);
    });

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

    it("leaves a code Intl knows untouched", () => {
        expect(currency("USD").format(12.5)).toBe("$12.50");
        expect(currency("USD").native).toBe(true);
    });

    it("splits the code from the figure where the layout wraps a group", () => {
        expect(
            currency("USDT")
                .formatToParts(1234.5)
                .map((part) => part.value)
        ).toStrictEqual(["USDT", "\u00A0", "1", ",", "234", ".", "50"]);
    });
});

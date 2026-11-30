import { describe, expect, it } from "vite-plus/test";

import { paymentSuggestionFor } from "./card-payments";
import type { CardPaymentSuggestionView } from "./card-payments";

const suggestion = (overrides: {
    inflowAccount?: string;
    inflowDate: number;
    outflowAccount?: string;
    outflowDate?: number;
}): CardPaymentSuggestionView => ({
    currency: "USD",
    inflow: {
        accountId: overrides.inflowAccount ?? "card",
        amount: 12.34,
        date: overrides.inflowDate,
        localId: `in-${overrides.inflowDate}`,
    },
    outflow: {
        accountId: overrides.outflowAccount ?? "checking",
        amount: 12.34,
        date: overrides.outflowDate ?? overrides.inflowDate - 2,
        localId: `out-${overrides.inflowDate}`,
    },
});

describe("the payment suggestion an account shows", () => {
    it("is none when no suggestion lands in the account", () => {
        expect(paymentSuggestionFor([suggestion({ inflowDate: 1000 })], "savings")).toBeNull();
    });

    it("ignores a suggestion where the account only pays", () => {
        expect(
            paymentSuggestionFor(
                [suggestion({ inflowAccount: "card", outflowAccount: "checking", inflowDate: 1000 })],
                "checking"
            )
        ).toBeNull();
    });

    it("takes the newest suggestion when several land in the account", () => {
        const older = suggestion({ inflowDate: 1000 });
        const newer = suggestion({ inflowDate: 2000 });
        expect(paymentSuggestionFor([older, newer], "card")).toBe(newer);
    });
});

import { describe, expect, it } from "vite-plus/test";

import { needsCardDetails } from "./card-details";

const CARD = {
    archivedAt: null,
    creditLimit: null,
    kind: "liability",
    name: "Chase Sapphire",
    paymentDay: null,
    statementDay: null,
};

describe("needsCardDetails", () => {
    it("asks a card that has no limit, statement day or payment day", () => {
        expect(needsCardDetails(CARD)).toBe(true);
    });

    it("stops asking once a limit or both cycle days are set", () => {
        expect(needsCardDetails({ ...CARD, creditLimit: 500_000 })).toBe(false);
        expect(needsCardDetails({ ...CARD, paymentDay: 20, statementDay: 25 })).toBe(false);
    });

    it("keeps asking while only one cycle day is set, since the card lines need both", () => {
        expect(needsCardDetails({ ...CARD, statementDay: 25 })).toBe(true);
    });

    it("never asks an installment app, an asset or an archived card", () => {
        expect(needsCardDetails({ ...CARD, name: "Affirm" })).toBe(false);
        expect(needsCardDetails({ ...CARD, kind: "asset" })).toBe(false);
        expect(needsCardDetails({ ...CARD, archivedAt: new Date(2026, 0, 1) })).toBe(false);
    });
});

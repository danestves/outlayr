import { describe, expect, it } from "vite-plus/test";

import { accountOfferDue } from "./account-offer";

const due = {
    arriving: false,
    held: true,
    onLog: true,
    onTabs: true,
    savedThisSession: true,
    signedOut: true,
    transactions: 1,
    updateDue: false,
};

describe("accountOfferDue", () => {
    it("never reaches a device that already answered the offer or signed in", () => {
        expect(accountOfferDue({ ...due, held: false })).toBe(false);
        expect(accountOfferDue({ ...due, signedOut: false })).toBe(false);
    });
});

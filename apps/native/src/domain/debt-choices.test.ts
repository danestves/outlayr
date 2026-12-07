import { describe, expect, it } from "vite-plus/test";

import { debtStanding } from "./debt-choices";

describe("debt choices", () => {
    it("reads a float residue as settled", () => {
        expect(debtStanding(0.1 + 0.2 - 0.3, "USD")).toBe("settled");
        expect(debtStanding(-0.004, "USD")).toBe("settled");
        expect(debtStanding(-0.01, "USD")).toBe("youOwe");
        expect(debtStanding(1, "USD")).toBe("owesYou");
    });
});

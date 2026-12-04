import { describe, expect, it } from "vite-plus/test";

import { accountFor } from "./model";

const person = { kind: "person", localId: "alex-person", name: "Alex" };
const bank = { kind: "asset", localId: "alex-bank", name: "Alex" };

describe("accountFor", () => {
    it("skips a matching person account the picker cannot show", () => {
        expect(accountFor("Alex", [person])).toBeNull();
    });

    it("still matches an eligible account with the same name", () => {
        expect(accountFor("Alex", [person, bank])).toBe("alex-bank");
    });
});

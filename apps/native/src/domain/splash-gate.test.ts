import { describe, expect, it } from "vite-plus/test";

import { localShellReady, routeSettled } from "./splash-gate";

describe("local shell readiness", () => {
    it("holds on a database that failed to open", () => {
        expect(
            localShellReady({
                data: "error",
                fontsLoaded: true,
            })
        ).toBe(false);
    });
});

describe("route settlement", () => {
    it("holds while the account's ledger is being reconciled", () => {
        expect(routeSettled({ adoption: "resolving", gate: "signed-in" })).toBe(false);
    });
});

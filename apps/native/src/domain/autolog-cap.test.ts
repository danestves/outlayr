import { describe, expect, it } from "vite-plus/test";

import { autologAccessOf, autologMonthKey, dueAutologNudge, holdsAutolog, withAutologEntry } from "./autolog-cap";
import type { AutologNudge, AutologUsage } from "./meta-values";
import { FREE_FILLED_PER_MONTH } from "./pro-limits";

const OCT_31_LATE = new Date("2026-10-31T23:30:00-04:00").getTime();
const NOV_1_EARLY = new Date("2026-11-01T00:30:00-04:00").getTime();

function usedIn(at: number, used: number): AutologUsage {
    let usage: AutologUsage = {};
    for (let entry = 0; entry < used; entry += 1) {
        usage = withAutologEntry(usage, at, "applied");
    }
    return usage;
}

describe("holdsAutolog", () => {
    it("lets the entry that fills the month through and holds the next", () => {
        const underCap = usedIn(OCT_31_LATE, FREE_FILLED_PER_MONTH - 1);
        const atCap = usedIn(OCT_31_LATE, FREE_FILLED_PER_MONTH);

        expect(holdsAutolog(underCap, "free", "wallet", OCT_31_LATE)).toBe(false);
        expect(holdsAutolog(atCap, "free", "wallet", OCT_31_LATE)).toBe(true);
        expect(holdsAutolog(atCap, "free", "notification", OCT_31_LATE)).toBe(true);
    });

    it("never holds a Pro customer", () => {
        expect(holdsAutolog(usedIn(OCT_31_LATE, 99), "open", "wallet", OCT_31_LATE)).toBe(false);
    });

    it("holds a fresh install whose plan the store has not confirmed yet", () => {
        expect(holdsAutolog(usedIn(OCT_31_LATE, FREE_FILLED_PER_MONTH), "pending", "wallet", OCT_31_LATE)).toBe(true);
    });

    it("never holds an entry the user made on purpose", () => {
        const full = usedIn(OCT_31_LATE, 99);

        expect(holdsAutolog(full, "free", "shortcut", OCT_31_LATE)).toBe(false);
        expect(holdsAutolog(full, "free", "watch", OCT_31_LATE)).toBe(false);
    });

    it("starts a new quota at local midnight, not at UTC midnight", () => {
        const full = usedIn(OCT_31_LATE, FREE_FILLED_PER_MONTH);

        expect(holdsAutolog(full, "free", "wallet", OCT_31_LATE)).toBe(true);
        expect(holdsAutolog(full, "free", "wallet", NOV_1_EARLY)).toBe(false);
    });
});

describe("autologAccessOf", () => {
    it("caps only a customer the store has confirmed is free", () => {
        expect(autologAccessOf({ kind: "free", pending: false }, true)).toBe("free");
        expect(autologAccessOf({ kind: "unresolved", pending: true }, true)).toBe("pending");
        expect(autologAccessOf({ kind: "unresolved", pending: false }, true)).toBe("pending");
        expect(autologAccessOf({ kind: "pro", mirrored: false, pending: true }, true)).toBe("open");
        expect(autologAccessOf({ kind: "free", pending: false }, false)).toBe("open");
        expect(autologAccessOf({ kind: "unconfigured" }, true)).toBe("open");
    });
});

describe("dueAutologNudge", () => {
    const stageAt = (used: number, nudge: AutologNudge | null = null) =>
        dueAutologNudge(usedIn(OCT_31_LATE, used), "free", nudge, OCT_31_LATE)?.stage ?? null;

    it("stays quiet until five are left, then warns again at two, and hands over to the paused banner when full", () => {
        expect(stageAt(FREE_FILLED_PER_MONTH - 6)).toBeNull();
        expect(stageAt(FREE_FILLED_PER_MONTH - 5)).toBe(1);
        expect(stageAt(FREE_FILLED_PER_MONTH - 3)).toBe(1);
        expect(stageAt(FREE_FILLED_PER_MONTH - 2)).toBe(2);
        expect(stageAt(FREE_FILLED_PER_MONTH - 1)).toBe(2);
        expect(stageAt(FREE_FILLED_PER_MONTH)).toBeNull();
    });

    it("keeps a dismissal until the next stage, and forgets it when the month turns", () => {
        const dismissedFirst: AutologNudge = { dismissed: 1, month: autologMonthKey(OCT_31_LATE), shown: 1 };

        expect(stageAt(FREE_FILLED_PER_MONTH - 4, dismissedFirst)).toBeNull();
        expect(stageAt(FREE_FILLED_PER_MONTH - 2, dismissedFirst)).toBe(2);
        const november = usedIn(NOV_1_EARLY, FREE_FILLED_PER_MONTH - 5);
        expect(dueAutologNudge(november, "free", dismissedFirst, NOV_1_EARLY)?.stage).toBe(1);
    });

    it("never nudges Pro or an unresolved entitlement", () => {
        const near = usedIn(OCT_31_LATE, FREE_FILLED_PER_MONTH - 1);

        expect(dueAutologNudge(near, "open", null, OCT_31_LATE)).toBeNull();
        expect(dueAutologNudge(near, "pending", null, OCT_31_LATE)).toBeNull();
    });
});

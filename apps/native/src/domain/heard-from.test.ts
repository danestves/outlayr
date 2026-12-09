import { describe, expect, it } from "vite-plus/test";

import { heardFromLaunchDue } from "./heard-from";

const launched = {
    analytics: true,
    blocked: false,
    dueAtLaunch: true,
    onTabs: true,
    ready: true,
    yearSheetOpening: false,
};

describe("heardFromLaunchDue", () => {
    it("stays quiet in the session that finished onboarding", () => {
        expect(heardFromLaunchDue({ ...launched, dueAtLaunch: false })).toBe(false);
    });

    it("stays quiet when analytics were turned off", () => {
        expect(heardFromLaunchDue({ ...launched, analytics: false })).toBe(false);
    });

    it("opens on a later launch once the launch sheets are gone", () => {
        expect(heardFromLaunchDue(launched)).toBe(true);
        expect(heardFromLaunchDue({ ...launched, blocked: true })).toBe(false);
    });
});

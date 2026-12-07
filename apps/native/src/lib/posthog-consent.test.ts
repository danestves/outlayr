// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { useAnalyticsConsent } from "./posthog-consent";

const report = vi.hoisted(() => ({
    command: { label: "analytics:report-choice", run: vi.fn() },
    fire: vi.fn(),
}));

const mockState: { account: boolean; db: object | null; share: boolean } = {
    account: true,
    db: null,
    share: true,
};
const mockOptIn = vi.fn(async () => undefined);
const mockOptOut = vi.fn(async () => undefined);

vi.mock("@/contexts/local-data-context", () => ({ useLocalData: () => ({ db: mockState.db }) }));
vi.mock("@/data/app-meta", () => ({ useMeta: () => mockState.share }));
vi.mock("@/lib/active-profile", () => ({ activeProfileId: () => undefined, ledgerKey: () => "personal" }));
vi.mock("@/lib/convex", () => ({ useCloudAccount: () => mockState.account }));
vi.mock("@/lib/analytics-choice", () => ({ reportAnalyticsChoiceCommand: report.command }));
vi.mock("@/state/atom-registry", () => ({ appAtomRegistry: {} }));
vi.mock("@/state/use-atom-action", () => ({ fireAtomCommand: report.fire }));
vi.mock("@/lib/posthog", () => ({
    posthog: { optIn: () => mockOptIn(), optOut: () => mockOptOut() },
}));

beforeEach(() => {
    mockOptIn.mockClear();
    mockOptOut.mockClear();
    report.fire.mockClear();
    mockState.account = true;
    mockState.db = null;
    mockState.share = true;
});

describe("useAnalyticsConsent", () => {
    it("leaves the SDK's persisted choice alone until the database is open", async () => {
        await renderHook(useAnalyticsConsent);
        expect(mockOptIn).not.toHaveBeenCalled();
        expect(mockOptOut).not.toHaveBeenCalled();
        expect(report.fire).not.toHaveBeenCalled();
    });

    it("opts out once the stored setting is off", async () => {
        mockState.share = false;
        const { rerender } = await renderHook(useAnalyticsConsent);
        mockState.db = {};
        await rerender(undefined);
        expect(mockOptOut).toHaveBeenCalledOnce();
        expect(mockOptIn).not.toHaveBeenCalled();
    });

    it("opts back in when the setting turns on", async () => {
        mockState.db = {};
        mockState.share = false;
        const { rerender } = await renderHook(useAnalyticsConsent);
        mockState.share = true;
        await rerender(undefined);
        expect(mockOptIn).toHaveBeenCalledOnce();
    });

    it("reports the switch turning off", async () => {
        mockState.db = {};
        const { rerender } = await renderHook(useAnalyticsConsent);
        mockState.share = false;
        await rerender(undefined);
        expect(report.fire).toHaveBeenLastCalledWith(
            expect.anything(),
            report.command,
            { profileId: "personal", share: false },
            {},
            { reportDefect: false, reportFailure: false }
        );
    });

    it("reports nothing while signed out", async () => {
        mockState.account = false;
        mockState.db = {};
        mockState.share = false;
        const { rerender } = await renderHook(useAnalyticsConsent);
        mockState.share = true;
        await rerender(undefined);
        expect(report.fire).not.toHaveBeenCalled();
    });
});

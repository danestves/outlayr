// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { useAnalyticsConsent } from "./posthog-consent";

const report = vi.hoisted(() => ({
    command: { label: "analytics:report-choice", run: vi.fn() },
    fire: vi.fn(),
}));

const mockState: { account: boolean; crash: boolean; db: object | null; share: boolean } = {
    account: true,
    crash: true,
    db: null,
    share: true,
};
const mockOptIn = vi.fn(async () => undefined);
const mockOptOut = vi.fn(async () => undefined);
const mockCrashOptIn = vi.fn(async () => undefined);
const mockCrashOptOut = vi.fn(async () => undefined);

vi.mock("@/contexts/local-data-context", () => ({ useLocalData: () => ({ db: mockState.db }) }));
vi.mock("@/data/app-meta", () => ({
    useMeta: (_db: unknown, name: string) => (name === "shareAnalytics" ? mockState.share : mockState.crash),
}));
vi.mock("@/lib/active-profile", () => ({ activeProfileId: () => undefined, ledgerKey: () => "personal" }));
vi.mock("@/lib/convex", () => ({ useCloudAccount: () => mockState.account }));
vi.mock("@/lib/analytics-choice", () => ({ reportAnalyticsChoiceCommand: report.command }));
vi.mock("@/state/atom-registry", () => ({ appAtomRegistry: {} }));
vi.mock("@/state/use-atom-action", () => ({ fireAtomCommand: report.fire }));
vi.mock("@/lib/posthog", () => ({
    crashReporter: { optIn: () => mockCrashOptIn(), optOut: () => mockCrashOptOut() },
    posthog: { optIn: () => mockOptIn(), optOut: () => mockOptOut() },
}));

beforeEach(() => {
    mockOptIn.mockClear();
    mockOptOut.mockClear();
    mockCrashOptIn.mockClear();
    mockCrashOptOut.mockClear();
    report.fire.mockClear();
    mockState.account = true;
    mockState.crash = true;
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

    it("opts crash reports out without touching analytics", async () => {
        const { rerender } = await renderHook(useAnalyticsConsent);
        mockState.db = {};
        mockState.crash = false;
        await rerender(undefined);
        expect(mockCrashOptOut).toHaveBeenCalledOnce();
        expect(mockCrashOptIn).not.toHaveBeenCalled();
        expect(mockOptOut).not.toHaveBeenCalled();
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

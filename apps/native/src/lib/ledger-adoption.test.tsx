// @vitest-environment jsdom
import { RegistryContext } from "@effect/atom-react/RegistryContext";
import { act, render } from "@testing-library/react";
import * as mockEffect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as AtomRegistry from "effect/reactivity/AtomRegistry";
import type { ReactNode } from "react";
import { Text } from "react-native";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { unusedDatabase as mockUnusedDatabase } from "@/db/test-database";

const mockDatabase = mockUnusedDatabase();
let mockMeta: Record<string, unknown> = {};
let mockPro = { locked: false, pending: false };
let mockRegion: string | undefined = "US";
const META_DEFAULTS: Record<string, unknown> = { freeSyncOptIn: false, freeSyncSheetSeen: false, ledgerAdoption: null };

vi.mock("@/contexts/local-data-context", () => ({ useDatabase: () => mockDatabase }));
vi.mock("@/lib/auth-session", () => ({ useAuthSession: () => ({ accountId: "acct-1" }) }));
vi.mock("@/data/live-query", () => ({ useLiveValue: () => null }));
vi.mock("@/data/app-meta", () => ({
    useMeta: (_db: unknown, name: string) => (name in mockMeta ? mockMeta[name] : META_DEFAULTS[name]),
}));
vi.mock("@/hooks/use-pro-locked", () => ({
    useProLocked: () => mockPro.locked,
    useProPending: () => mockPro.pending,
}));
vi.mock("@/hooks/use-region-code", () => ({ useRegionCode: () => mockRegion }));
let mockRelease: () => void = () => undefined;
const mockReconcile = vi.fn(
    () =>
        new Promise<string>((resolve) => {
            mockRelease = () => resolve("settled");
        })
);
vi.mock("@/state/lifecycle-commands", () => ({
    completeAdoptionCommand: {},
    reconcileAdoption: () => mockEffect.promise(() => mockReconcile()),
}));

import { appRuntime } from "@/lib/runtime";

import { LedgerAdoptionProvider, useLedgerAdoption } from "./ledger-adoption";

const registry = AtomRegistry.make({ initialValues: [[appRuntime.layer, Layer.empty]] });

function Harness({ children }: { children: ReactNode }) {
    return <RegistryContext value={registry}>{children}</RegistryContext>;
}

function Status() {
    return <Text>{useLedgerAdoption().status}</Text>;
}

const adoption = () => (
    <Harness>
        <LedgerAdoptionProvider>
            <Status />
        </LedgerAdoptionProvider>
    </Harness>
);

describe("ledgerAdoptionProvider", () => {
    beforeEach(() => {
        mockMeta = {};
        mockPro = { locked: false, pending: false };
        mockRegion = "US";
        mockRelease = () => undefined;
        mockReconcile.mockClear();
    });

    it("runs one adoption per account and keeps it resolving until reconciliation reports", async () => {
        const { getByText, rerender } = await render(adoption());
        await act(async () => undefined);
        expect(mockReconcile).toHaveBeenCalledOnce();
        expect(getByText("resolving")).toBeTruthy();

        await rerender(adoption());
        await act(async () => undefined);

        expect(mockReconcile).toHaveBeenCalledOnce();
        expect(getByText("resolving")).toBeTruthy();

        await act(async () => {
            mockRelease();
        });
        expect(getByText("settled")).toBeTruthy();
    });

    it("leaves a free account in an opt-in region alone until freeSyncOptIn is set, then reconciles", async () => {
        mockPro = { locked: true, pending: false };
        mockRegion = "DE";
        const { getByText, rerender } = await render(adoption());
        await act(async () => undefined);

        expect(mockReconcile).not.toHaveBeenCalled();
        expect(getByText("settled")).toBeTruthy();

        mockMeta = { freeSyncOptIn: true };
        await rerender(adoption());
        await act(async () => undefined);

        expect(mockReconcile).toHaveBeenCalledOnce();
        expect(getByText("resolving")).toBeTruthy();

        await act(async () => {
            mockRelease();
        });
        expect(getByText("settled")).toBeTruthy();
    });

    it("reconciles a free account outside the opt-in regions without asking", async () => {
        mockPro = { locked: true, pending: false };
        mockRegion = "US";
        await render(adoption());
        await act(async () => undefined);

        expect(mockReconcile).toHaveBeenCalledOnce();
    });

    it("holds while the entitlement is still resolving on an opt-in device", async () => {
        mockPro = { locked: false, pending: true };
        mockRegion = "GB";
        const { getByText } = await render(adoption());
        await act(async () => undefined);

        expect(mockReconcile).not.toHaveBeenCalled();
        expect(getByText("resolving")).toBeTruthy();
    });
});

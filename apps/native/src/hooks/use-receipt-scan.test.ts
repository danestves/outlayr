// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import * as Effect from "effect/Effect";
import { describe, expect, it, vi } from "vite-plus/test";

import { useImageScan } from "./use-receipt-scan";

vi.mock("@expo/ui/jetpack-compose", () => ({ isDynamicColorAvailable: () => false }));
vi.mock("@react-native-async-storage/async-storage", () => {
    const storage = new Map<string, string>();
    return {
        default: {
            getItem: async (key: string) => storage.get(key) ?? null,
            removeItem: async (key: string) => {
                storage.delete(key);
            },
            setItem: async (key: string, value: string) => {
                storage.set(key, value);
            },
        },
    };
});
vi.mock<Partial<typeof import("expo-image-picker")>>(import("expo-image-picker"), async (importOriginal) => ({
    ...(await importOriginal<typeof import("expo-image-picker")>()),
    launchImageLibraryAsync: async () => ({
        assets: [{ height: 4000, uri: "file:///cache/picked.jpg", width: 3000 }],
        canceled: false,
    }),
}));
vi.mock<Partial<typeof import("@/state/entry-commands")>>(import("@/state/entry-commands"), async (importOriginal) => {
    const actual = await importOriginal<typeof import("@/state/entry-commands")>();
    return {
        ...actual,
        entryMedia: {
            ...actual.entryMedia,
            prepareReceiptImage: () => Effect.succeed({ bytes: new ArrayBuffer(8), height: 4000, width: 3000 }),
        },
    };
});

describe("useImageScan with askFirst", () => {
    it("holds a picked photo until consent, then scans it", async () => {
        const send = vi.fn(() => Effect.succeed({ ok: false as const, reason: "invalidResponse" as const }));
        const { result } = renderHook(() =>
            useImageScan<null, unknown>({ askFirst: true, context: null, owner: "receipt-scan", send })
        );

        act(() => {
            result.current.chooseFromLibrary();
        });
        await waitFor(() => {
            expect(result.current.phase.kind).toBe("asking");
        });
        expect(send).not.toHaveBeenCalled();

        act(() => {
            result.current.allow();
        });
        await waitFor(() => {
            expect(result.current.phase.kind).toBe("failed");
        });
    });
});

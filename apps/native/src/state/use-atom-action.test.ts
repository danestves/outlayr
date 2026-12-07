import * as Effect from "effect/Effect";
import * as AtomRegistry from "effect/reactivity/AtomRegistry";
import { describe, expect, it, vi } from "vite-plus/test";

import { createCommand, SILENT } from "./atom-command";
import { fireAtomCommand } from "./use-atom-action";

const settle = () =>
    new Promise<void>((resolve) => {
        setTimeout(resolve, 0);
    });

describe("fireAtomCommand", () => {
    it("still settles when a callback throws", async () => {
        const registry = AtomRegistry.make();
        const onSettled = vi.fn();
        const command = createCommand({ execute: () => Effect.succeed(1), label: "test:throwing-callback" });
        const quiet = vi.spyOn(console, "error").mockImplementation(() => {});

        fireAtomCommand(
            registry,
            command,
            undefined,
            {
                onSettled,
                onSuccess: () => {
                    throw new Error("navigate failed");
                },
            },
            SILENT
        );
        await settle();

        expect(onSettled).toHaveBeenCalledOnce();
        quiet.mockRestore();
        registry.dispose();
    });
});

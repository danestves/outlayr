import * as Cause from "effect/Cause";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Atom from "effect/reactivity/Atom";
import * as AtomRegistry from "effect/reactivity/AtomRegistry";
import { describe, expect, it } from "vite-plus/test";

import { createRuntimeCommand } from "./atom-command";

const runtime = Atom.runtime(Layer.empty);

describe("atom command", () => {
    it("gives overlapping runs their own result", async () => {
        const registry = AtomRegistry.make();
        const release: Record<string, () => void> = {};
        const gates = Object.fromEntries(
            ["first", "second"].map((name) => [
                name,
                new Promise<void>((resolve) => {
                    release[name] = resolve;
                }),
            ])
        );
        const command = createRuntimeCommand(runtime, {
            execute: (name: string) => Effect.promise(() => gates[name] ?? Promise.resolve()).pipe(Effect.as(name)),
            label: "test:echo",
        });

        const first = command.run(registry, "first");
        const second = command.run(registry, "second");
        release.second?.();
        release.first?.();

        await expect(first).resolves.toMatchObject({ _tag: "Success", value: "first" });
        await expect(second).resolves.toMatchObject({ _tag: "Success", value: "second" });
        registry.dispose();
    });

    it("settles a throw as a defect instead of rejecting", async () => {
        const registry = AtomRegistry.make();
        const command = createRuntimeCommand(runtime, {
            execute: (): Effect.Effect<never> => {
                throw new Error("boom");
            },
            label: "test:throws",
        });

        const result = await command.run(registry, undefined);

        expect(AsyncResult.isFailure(result) && Cause.hasDies(result.cause)).toBe(true);
        registry.dispose();
    });
});

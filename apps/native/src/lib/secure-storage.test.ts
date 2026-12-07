import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Result from "effect/Result";
import { describe, expect, it } from "vite-plus/test";

import { layer as secureStorageLayer, SecureStorage, SecureStorageError, SecureStoreDriver } from "./secure-storage";

const unavailable = () => Promise.reject(new Error("keychain locked: token=hunter2"));

const failing = secureStorageLayer.pipe(
    Layer.provide(
        Layer.succeed(SecureStoreDriver, { deleteItem: unavailable, getItem: unavailable, setItem: unavailable })
    )
);

describe("secure storage", () => {
    it("names the operation and key of a failure without leaking the driver's message", async () => {
        const outcomes = await Effect.runPromise(
            SecureStorage.pipe(
                Effect.flatMap((storage) =>
                    Effect.all(
                        [storage.get("a"), storage.set("b", "secret"), storage.remove("c")].map((effect) =>
                            Effect.result(effect)
                        )
                    )
                ),
                Effect.provide(failing)
            )
        );

        const errors = outcomes.map((outcome) => (Result.isFailure(outcome) ? outcome.failure : null));
        expect(errors.every((error) => error instanceof SecureStorageError)).toBe(true);
        expect(errors.map((error) => [error?.operation, error?.key])).toStrictEqual([
            ["read", "a"],
            ["write", "b"],
            ["delete", "c"],
        ]);
        expect(errors[0]?.message).toBe("Secure storage read failed for key a");
    });
});

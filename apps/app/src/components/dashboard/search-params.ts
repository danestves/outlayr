import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

export const Param = Schema.UndefinedOr(Schema.String).pipe(
    Schema.catchDecoding(() => Effect.succeed(Option.some(undefined)))
);

export const searchPatcher =
    <Base, Patch extends Record<string, string | null | undefined>>() =>
    <Current extends Base>(search: Current, patch: Patch) => ({
        ...search,
        ...Object.fromEntries(
            Object.entries(patch).map(([key, value]) => [key, value === null || value === "" ? undefined : value])
        ),
    });

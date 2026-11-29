import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

const Param = Schema.UndefinedOr(Schema.String).pipe(
    Schema.catchDecoding(() => Effect.succeed(Option.some(undefined)))
);

const Search = Schema.Struct({
    finding: Schema.optional(Param),
});

export const overviewSearch = Schema.toStandardSchemaV1(Search);

export type OverviewSearch = typeof Search.Type;

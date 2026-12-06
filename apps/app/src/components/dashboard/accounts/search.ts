import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

const Tab = Schema.Literals(["all", "archived", "cards", "cash"]);

export type AccountsTab = typeof Tab.Type;

const Param = Schema.UndefinedOr(Schema.String).pipe(
    Schema.catchDecoding(() => Effect.succeed(Option.some(undefined)))
);

const Search = Schema.Struct({
    account: Schema.optional(Param),
    tab: Schema.optional(
        Schema.UndefinedOr(Tab).pipe(Schema.catchDecoding(() => Effect.succeed(Option.some(undefined))))
    ),
});

/** `?tab=&account=`: Back restores both together, and anything malformed falls back to the first row. */
export const accountsSearch = Schema.toStandardSchemaV1(Search);

export type AccountsSearch = typeof Search.Type;

import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

const Param = Schema.UndefinedOr(Schema.String).pipe(
    Schema.catchDecoding(() => Effect.succeed(Option.some(undefined)))
);

const Search = Schema.Struct({
    offer: Schema.optional(Param),
});

export const recapSearch = Schema.toStandardSchemaV1(Search);

export type RecapSearch = typeof Search.Type;

/** The row opens the recap with the offer footer; any value in the address means it was asked for. */
export const offerAsked = (search: RecapSearch) => search.offer !== undefined;

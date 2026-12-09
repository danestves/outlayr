import type { DataModel, QueryInitializer } from "@confect/server";
import type * as DatabaseSchema from "@confect/server/DatabaseSchema";
import type { DatabaseWriterTableAccessor } from "@confect/server/DatabaseWriter";
import * as Effect from "effect/Effect";

import type { Docs } from "../_generated/docs";
import type schema from "../_generated/schema";
import { DatabaseReader, DatabaseWriter } from "../_generated/services";

type AppTable = DatabaseSchema.Tables<typeof schema>;

type Name<Handle extends AppTable> = DataModel.TableNames<DataModel.FromTables<Handle>> & keyof Docs;

type UnionReader<Handle extends AppTable> = QueryInitializer.QueryInitializer<
    DataModel.FromTables<Handle>,
    Name<Handle>,
    Docs[Name<Handle>]
>;

type UnionWriter<Handle extends AppTable> = DatabaseWriterTableAccessor<
    DataModel.FromTables<Handle>,
    Name<Handle>,
    Docs[Name<Handle>]
>;

// Confect types a handle that may name several tables as a full-scan reader. Callers here only read
// indexes every candidate table declares with the same fields, so type it over all of them instead.
export const readUnion = Effect.fnUntraced(function* readUnion<Handle extends AppTable>(handle: Handle) {
    const reader = yield* DatabaseReader;
    // SAFETY: table() builds the same QueryInitializer for any handle; only its static type narrows.
    // oxlint-disable-next-line anti-slop/no-chained-type-assertions -- Confect's union reader type is not convertible.
    return reader.table(handle) as unknown as UnionReader<Handle>;
});

export const writeUnion = Effect.fnUntraced(function* writeUnion<Handle extends AppTable>(handle: Handle) {
    const writer = yield* DatabaseWriter;
    // SAFETY: table() builds the same accessor for any handle; only its static type narrows.
    // oxlint-disable-next-line anti-slop/no-chained-type-assertions -- Confect's union writer type is not convertible.
    return writer.table(handle) as unknown as UnionWriter<Handle>;
});

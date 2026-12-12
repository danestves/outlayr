import * as Schema from "effect/Schema";

const sqliteCell = Schema.Union([Schema.String, Schema.Number, Schema.BigInt, Schema.Null]);
export const decodeRow = Schema.decodeUnknownOption(Schema.Record(Schema.String, sqliteCell));
export const isNumber = Schema.is(Schema.Number);
const isBigint = Schema.is(Schema.BigInt);
export const isString = Schema.is(Schema.String);

export type SqliteCell = typeof sqliteCell.Type | undefined;

export const text = (value: SqliteCell): string => (value == null ? "" : String(value));

export function numberOrNull(value: SqliteCell): number | null {
    if (value == null) {
        return null;
    }
    if (isNumber(value)) {
        return Number.isFinite(value) ? value : null;
    }
    if (isBigint(value)) {
        return Number(value);
    }
    const trimmed = value.trim();
    if (trimmed === "") {
        return null;
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
}

export function code(value: SqliteCell, fallback: string): string {
    const trimmed = text(value).trim().toUpperCase();
    return trimmed === "" ? fallback : trimmed;
}

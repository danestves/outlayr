import { differs, oracleProperty, pass } from "@tanstack/oracles";
/**
 * Owns what a Tu Caja export becomes: every data row is an entry or a counted unread row, amounts and days read as
 * written, and accounts and directions follow the sheet. Limits are on each property.
 */
import * as fc from "fast-check";
import { strToU8, zipSync } from "fflate";
import { describe } from "vite-plus/test";

import { readTuCajaExport } from "./tu-caja";

type DayKind = "iso" | "dmy" | "serial" | "compact" | "badCal";

interface RowSpec {
    state: number;
    tipo: number;
    whole: number;
    frac: number;
    dayKind: DayKind;
    year: number;
    month: number;
    day: number;
    account: number;
}

interface Spec {
    rows: RowSpec[];
}

type Cell = string | number;

const NAMESPACES =
    'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const HEADER = ["Nombre", "Monto", "Fecha", "Categoría", "Tipo", "Cuenta", "Estado"] as const;
const ACCOUNTS = ["Banesco", "Payoneer", "Ahorros ñandú", "Efectivo"] as const;
const DAYS_BEFORE_UNIX_EPOCH = Date.UTC(1899, 11, 30);
const DAY_MS = 86_400_000;
const COMPACT_DATE_WORD = 20_261_203;

function columnName(index: number): string {
    return String.fromCodePoint(65 + index);
}

function escapeXml(text: string): string {
    return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function cellXml(reference: string, value: Cell): string {
    if (typeof value === "number") {
        return `<c r="${reference}"><v>${value}</v></c>`;
    }
    return `<c r="${reference}" t="inlineStr"><is><t>${escapeXml(value)}</t></is></c>`;
}

function xlsx(rows: readonly (readonly Cell[])[]): Uint8Array {
    const sheetData = rows
        .map((cells, index) => {
            const body = cells.map((value, column) => cellXml(`${columnName(column)}${index + 1}`, value)).join("");
            return `<row r="${index + 1}">${body}</row>`;
        })
        .join("");
    return zipSync({
        "xl/_rels/workbook.xml.rels": strToU8(
            `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`
        ),
        "xl/workbook.xml": strToU8(
            `<?xml version="1.0" encoding="UTF-8"?><workbook ${NAMESPACES}><sheets><sheet name="T" sheetId="1" r:id="rId1"/></sheets></workbook>`
        ),
        "xl/worksheets/sheet1.xml": strToU8(
            `<?xml version="1.0" encoding="UTF-8"?><worksheet ${NAMESPACES}><sheetData>${sheetData}</sheetData></worksheet>`
        ),
    });
}

const ANCHOR: RowSpec = {
    account: 0,
    day: 3,
    dayKind: "iso",
    frac: 50,
    month: 12,
    state: 1,
    tipo: 1,
    whole: 0,
    year: 2026,
};

function pad(value: number): string {
    return String(value).padStart(2, "0");
}

function validDay(year: number, month: number, day: number): string | null {
    const date = new Date(Date.UTC(year, month - 1, day));
    const sameDate = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
    return sameDate ? `${year}-${pad(month)}-${pad(day)}` : null;
}

function groupedText(row: RowSpec): string {
    const whole = String(row.whole).replaceAll(/\B(?=(\d{3})+(?!\d))/g, ".");
    return row.frac === 0 ? whole : `${whole},${pad(row.frac)}`;
}

function dayCell(row: RowSpec): Cell {
    if (row.dayKind === "iso") {
        return `${row.year}-${pad(row.month)}-${pad(row.day)}`;
    }
    if (row.dayKind === "dmy") {
        return `${row.day}/${row.month}/${row.year}`;
    }
    if (row.dayKind === "compact") {
        return COMPACT_DATE_WORD;
    }
    if (row.dayKind === "badCal") {
        return `${row.year}-02-30`;
    }
    return Math.round((Date.parse(`${serialTarget(row)}T00:00:00Z`) - DAYS_BEFORE_UNIX_EPOCH) / DAY_MS);
}

function serialTarget(row: RowSpec): string {
    return validDay(row.year, row.month, row.day) ?? `${row.year}-02-28`;
}

function expectedDay(row: RowSpec): string | null {
    if (row.dayKind === "iso" || row.dayKind === "dmy") {
        return validDay(row.year, row.month, row.day);
    }
    return row.dayKind === "serial" ? serialTarget(row) : null;
}

function tipoWord(row: RowSpec): string {
    if (row.tipo === 0) {
        return "Otro";
    }
    return row.tipo % 2 === 1 ? "Gasto" : "Ingreso";
}

function sheetOf(spec: Spec): Uint8Array {
    const rows: (readonly Cell[])[] = [HEADER];
    for (const row of [ANCHOR, ...spec.rows]) {
        const title = ACCOUNTS[row.account] ?? "Efectivo";
        rows.push([
            "nota",
            groupedText(row),
            dayCell(row),
            "Varios",
            tipoWord(row),
            title,
            row.state === 0 ? "pendiente" : "completed",
        ]);
    }
    return xlsx(rows);
}

interface ModelRow {
    cents: number;
    day: string | null;
    income: boolean;
    readable: boolean;
    row: number;
    title: string;
}

function modelOf(spec: Spec): ModelRow[] {
    return [ANCHOR, ...spec.rows].map((row, index) => {
        const cents = row.whole * 100 + row.frac;
        const day = expectedDay(row);
        return {
            cents,
            day,
            income: row.tipo !== 0 && row.tipo % 2 === 0,
            readable: row.state !== 0 && row.tipo !== 0 && cents !== 0 && day != null,
            row: index,
            title: ACCOUNTS[row.account] ?? "Efectivo",
        };
    });
}

interface ReadEntry {
    cents: number;
    day: string;
    income: boolean;
    row: number;
    title: string | null;
}

interface Reading {
    entries: ReadEntry[];
    unread: number;
}

function readingOf(observations: readonly { checkpoint: string; value: unknown }[]): Reading | null {
    const found = observations.find((entry) => entry.checkpoint === "reading")?.value;
    return found == null ? null : (found as Reading);
}

const rowSpec = fc.record({
    account: fc.integer({ min: 0, max: ACCOUNTS.length - 1 }),
    day: fc.integer({ min: 1, max: 31 }),
    dayKind: fc.constantFrom<DayKind>("iso", "dmy", "serial", "compact", "badCal"),
    frac: fc.constantFrom(0, 0, 25, 50, 99),
    month: fc.integer({ min: 1, max: 12 }),
    state: fc.integer({ min: 0, max: 9 }),
    tipo: fc.integer({ min: 0, max: 9 }),
    whole: fc.oneof(fc.constantFrom(0, 1, 12, 999, 1000, 1500, 2000, 12_500), fc.integer({ min: 0, max: 20_000 })),
    year: fc.integer({ min: 2020, max: 2030 }),
});

const specArbitrary = fc.record({ rows: fc.array(rowSpec, { maxLength: 8 }) });

const goodRow = (overrides: Partial<RowSpec> = {}): RowSpec => ({ ...ANCHOR, whole: 10, ...overrides });

const STATES = ["grouped amount", "compact day", "unread row", "serial day"] as const;

const CONSTRUCTED = [
    {
        build: (): Spec => ({ rows: [goodRow({ frac: 0, whole: 1500 })] }),
        enters: ["grouped amount"],
        name: "a grouped amount in a comma file",
    },
    {
        build: (): Spec => ({ rows: [goodRow({ dayKind: "compact" })] }),
        enters: ["compact day"],
        name: "a compact date word",
    },
    {
        build: (): Spec => ({
            rows: [goodRow({ dayKind: "serial", day: 15, month: 3, year: 2025 }), goodRow({ state: 0 })],
        }),
        enters: ["serial day", "unread row"],
        name: "a serial date and a pending row",
    },
] as const;

const histories = {
    arbitrary: specArbitrary,
    constructed: CONSTRUCTED,
    fixedSeeds: [1],
    runs: 80,
    states: STATES,
};

function drive(spec: Spec, observe: (checkpoint: string, value: unknown) => void): void {
    const result = readTuCajaExport(sheetOf(spec), "USD");
    if (!result.ok) {
        observe("reading", { entries: [], unread: -1 });
        return;
    }
    const { snapshot } = result.reading;
    const titles = new Map(snapshot.accounts.map((account) => [account.uid, account.title]));
    observe("reading", {
        entries: snapshot.entries.map((entry) => ({
            cents: Math.round(entry.amount * 100),
            day: entry.day,
            income: entry.income,
            row: Number(entry.uid.split(":").at(-1)),
            title: entry.accountUid == null ? null : (titles.get(entry.accountUid) ?? null),
        })),
        unread: snapshot.unreadRowCount,
    });
    if (spec.rows.some((row) => row.dayKind === "compact")) {
        observe("reach", "compact day");
    }
    if (spec.rows.some((row) => row.dayKind === "serial")) {
        observe("reach", "serial day");
    }
    if (spec.rows.some((row) => row.frac === 0 && row.whole >= 1000)) {
        observe("reach", "grouped amount");
    }
    if (snapshot.unreadRowCount > 0) {
        observe("reach", "unread row");
    }
}

const corruptReading =
    (change: (reading: Reading) => Reading) => (trace: readonly { checkpoint: string; value: unknown }[]) =>
        trace.map((observation) =>
            observation.checkpoint === "reading"
                ? { ...observation, value: change(observation.value as Reading) }
                : observation
        );

describe("tu caja export oracle", () => {
    oracleProperty({
        calibrations: [
            {
                corrupt: corruptReading((reading) => ({ ...reading, unread: reading.unread + 1 })),
                history: { constructed: "a serial date and a pending row" },
                law: "rows accounted",
                name: "one unread row too many",
            },
        ],
        check: (spec, observations) => {
            const reading = readingOf(observations);
            if (reading == null) {
                return pass;
            }
            const rows = reading.entries.map((entry) => entry.row);
            const inOrder = rows.every((row, index) => index === 0 || row > (rows[index - 1] ?? -1));
            const verdict = differs(
                "rows read plus unread, in sheet order",
                "rows accounted",
                [rows.length + reading.unread, inOrder],
                [spec.rows.length + 1, true]
            );
            return verdict ?? pass;
        },
        driver: (spec, observe) => {
            drive(spec, observe);
        },
        histories,
        id: "tu-caja-rows-accounted",
        law: {
            authority:
                "packages/importer/src/types.ts unreadRowCount 'Rows of a source export that could not be read'; packages/importer/src/sources/tu-caja.test.ts:136 (4 unread of 5 rows)",
            limits: "Which rows are readable is the model's own reading of the sheet: pending state, unknown type, a zero amount, an invalid or unreadable day. Blank rows, other sheets and non-Spanish headers are outside.",
            statement:
                "For every sheet, each data row is either an entry, kept in sheet order, or counted once in unreadRowCount, so entries plus unread rows equal the data rows.",
        },
        model: (spec) => spec.rows.length + 1,
        owns: ["src/sources/tu-caja.ts#readTuCajaExport"],
        resolve: (spec) => spec,
    });

    oracleProperty({
        calibrations: [
            {
                corrupt: corruptReading((reading) => ({
                    ...reading,
                    entries: reading.entries.map((entry) => ({ ...entry, cents: entry.cents + 1 })),
                })),
                history: { constructed: "a serial date and a pending row" },
                law: "amounts as written",
                name: "every amount one cent over",
            },
        ],
        check: (spec, observations) => {
            const reading = readingOf(observations);
            if (reading == null) {
                return pass;
            }
            const model = modelOf(spec);
            const judged = reading.entries.filter((entry) => model[entry.row]?.readable);
            const got = judged.map((entry) => [entry.row, entry.cents]);
            const want = judged.map((entry) => [entry.row, model[entry.row]?.cents]);
            return differs("amount of each read row in cents", "amounts as written", got, want) ?? pass;
        },
        driver: (spec, observe) => {
            drive(spec, observe);
        },
        histories,
        id: "tu-caja-amounts-as-written",
        law: {
            authority:
                "packages/importer/src/sources/tu-caja.test.ts:158 (a text amount '1.234,56' in a comma file reads as 1234.56); packages/money/src/csv-read.ts detectDecimalSeparator and parseCsvAmount (the file's decimal separator decides how an amount reads); Decision by Daniel (GitHub danestves), 2026-12-04, design answer Q2: a comma-locale text amount '1.500' reads as 1500, while a numeric cell keeps the dot decimal its XML stores",
            limits: "Amounts are text cells with '.' grouping and ',' decimals, and the first row always carries a decimal comma so the file's separator is detected. Numeric cells (whose XML dot decimal is the true value) and other locales are outside.",
            statement:
                "For every sheet whose text amounts are written with '.' grouping and ',' decimals, each row that is read carries the written amount, so '1.500' is fifteen hundred.",
        },
        model: (spec) => modelOf(spec).map((row) => row.cents),
        owns: ["src/sources/tu-caja.ts#readTuCajaExport"],
        resolve: (spec) => spec,
    });

    oracleProperty({
        calibrations: [
            {
                corrupt: corruptReading((reading) => ({
                    ...reading,
                    entries: reading.entries.map((entry) => ({ ...entry, day: "2000-01-01" })),
                })),
                history: { constructed: "a serial date and a pending row" },
                law: "days as written",
                name: "every day moved",
            },
        ],
        check: (spec, observations) => {
            const reading = readingOf(observations);
            if (reading == null) {
                return pass;
            }
            const model = modelOf(spec);
            const got = reading.entries.map((entry) => [entry.row, entry.day]);
            const want = reading.entries.map((entry) => [entry.row, model[entry.row]?.day]);
            return differs("day of each read row", "days as written", got, want) ?? pass;
        },
        driver: (spec, observe) => {
            drive(spec, observe);
        },
        histories,
        id: "tu-caja-days-as-written",
        law: {
            authority:
                "packages/importer/src/types.ts SourceEntry.day 'Local calendar day, YYYY-MM-DD' and unreadRowCount; packages/importer/src/sources/tu-caja.test.ts:158 (an Excel serial date reads as its calendar day)",
            limits: "ISO, d/m/yyyy and Excel serial dates between 2020 and 2030 are generated, plus an invalid calendar day and a compact 20261203 number. Date-times and month-first text are outside.",
            statement:
                "For every sheet, a row that is read carries the calendar day its date cell names, and a date cell that names no calendar day leaves the row unread instead of inventing a day.",
        },
        model: (spec) => modelOf(spec).map((row) => row.day),
        owns: ["src/sources/tu-caja.ts#readTuCajaExport"],
        resolve: (spec) => spec,
    });

    oracleProperty({
        calibrations: [
            {
                corrupt: corruptReading((reading) => ({
                    ...reading,
                    entries: reading.entries.map((entry) => ({ ...entry, income: !entry.income })),
                })),
                history: { constructed: "a serial date and a pending row" },
                law: "accounts and directions",
                name: "every direction flipped",
            },
        ],
        check: (spec, observations) => {
            const reading = readingOf(observations);
            if (reading == null) {
                return pass;
            }
            const model = modelOf(spec);
            const judged = reading.entries.filter((entry) => model[entry.row]?.readable);
            const got = judged.map((entry) => [entry.row, entry.income, entry.title]);
            const want = judged.map((entry) => [entry.row, model[entry.row]?.income, model[entry.row]?.title]);
            return differs("direction and account of each read row", "accounts and directions", got, want) ?? pass;
        },
        driver: (spec, observe) => {
            drive(spec, observe);
        },
        histories,
        id: "tu-caja-accounts-and-directions",
        law: {
            authority:
                "packages/importer/src/sources/tu-caja.test.ts:76-117 (accounts are the sheet's account titles and the type column sets income or expense)",
            limits: "Account titles are exact; case and spacing variants are outside.",
            statement:
                "For every sheet, each row that is read lands on the account its Cuenta cell names and is an income exactly when its Tipo cell says income.",
        },
        model: (spec) => modelOf(spec).map((row) => [row.income, row.title]),
        owns: ["src/sources/tu-caja.ts#readTuCajaExport"],
        resolve: (spec) => spec,
    });
});

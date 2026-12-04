// Oracle for the README's "CSV import and export": csv-read.ts and transaction-csv.ts.
// Driven like the importer: format and separator once per column, then each cell. Models never read production.
// Not generated: BOM-leading cells, empty rows, amounts under 1e-6, lone ambiguous tails, times before 04:00.
import { differs, oracleProperty, pass } from "@tanstack/oracles";
import type { Observation } from "@tanstack/oracles";
import * as fc from "fast-check";

import {
    deduceDateFormat,
    detectDecimalSeparator,
    parseCsv,
    parseCsvAmount,
    parseCsvDate,
    parseCsvType,
    stripFormulaGuard,
} from "./csv-read";
import { formatCsvRow, transactionsToCsv } from "./transaction-csv";

const CELL_UNITS = fc.constantFrom(
    "a",
    "Z",
    "7",
    " ",
    '"',
    ",",
    "\n",
    "\r",
    "=",
    "+",
    "-",
    "@",
    "\t",
    "é",
    "😀",
    "\uD800",
    "\uDC00",
    "\u0085",
    "\u2028",
    ";",
    "'",
    "\\"
);
const text = (maxLength: number, minLength = 0) => fc.string({ maxLength, minLength, unit: CELL_UNITS });

const observed = (observations: readonly Observation[], checkpoint: string): unknown =>
    observations.find((observation) => observation.checkpoint === checkpoint)?.value;

const corruptTo =
    (checkpoint: string, value: unknown) =>
    (trace: readonly Observation[]): readonly Observation[] =>
        trace.map((observation) => (observation.checkpoint === checkpoint ? { ...observation, value } : observation));

const FORMULA_LEAD = /^[=+\-@\t\r]/;

// Cells: parseCsv reads back the table formatCsvRow wrote.

interface CsvRow {
    after: string[];
    before: string[];
    core: string;
}
interface TableHistory {
    bom: boolean;
    eol: "\n" | "\r\n" | "\r";
    finalEol: boolean;
    rows: CsvRow[];
}

const csvRow = fc.record({
    after: fc.array(text(5), { maxLength: 2 }),
    before: fc.array(text(5), { maxLength: 2 }),
    core: fc.oneof(text(6, 1), fc.constantFrom('say "hi", twice\nthen\r\nleave', 'a"b,c\nd', "\uD800")),
});
const tableHistory = fc.record({
    bom: fc.boolean(),
    eol: fc.constantFrom("\n", "\r\n", "\r"),
    finalEol: fc.boolean(),
    rows: fc.array(csvRow, { maxLength: 4, minLength: 1 }),
});

const cellsOf = ({ after, before, core }: CsvRow) => [...before, core, ...after];
const NEEDS_QUOTES = /[",\r\n]/;
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

oracleProperty({
    calibrations: [
        {
            corrupt: corruptTo("rows", [["lost"]]),
            history: { fixed: "quoted comma, quote and newline" },
            law: "cells round trip",
            name: "a reader that loses the cells is rejected",
        },
    ],
    check: (_plan, observations, expected) =>
        differs("rows", "cells round trip", observed(observations, "rows"), expected) ?? pass,
    driver: (plan, observe) => {
        const lines = plan.rows.map((row) => formatCsvRow(cellsOf(row)));
        const body = lines.join(plan.eol) + (plan.finalEol ? plan.eol : "");
        observe("rows", parseCsv(plan.bom ? `﻿${body}` : body));
    },
    histories: {
        arbitrary: tableHistory,
        constructed: [
            {
                build: (generated): TableHistory => ({
                    ...generated,
                    rows: [
                        { after: [], before: [], core: 'say "hi", twice\nthen\r\nleave' },
                        ...generated.rows.slice(1),
                    ],
                }),
                enters: ["quoted cell"],
                name: "a cell with a quote, a comma and both line breaks",
            },
            {
                build: (generated): TableHistory => ({
                    ...generated,
                    rows: [{ after: ["😀"], before: [], core: "\uD800" }, ...generated.rows.slice(1)],
                }),
                enters: ["lone surrogate"],
                name: "a lone surrogate beside an astral character",
            },
            {
                build: (generated): TableHistory => ({ ...generated, bom: true, eol: "\r\n", finalEol: true }),
                enters: ["BOM and CRLF"],
                name: "a BOM with CRLF line endings and a final line break",
            },
        ],
        fixed: [
            {
                enters: ["quoted cell"],
                history: {
                    bom: false,
                    eol: "\n",
                    finalEol: false,
                    rows: [{ after: [], before: [], core: 'a"b,c\nd' }],
                },
                name: "quoted comma, quote and newline",
            },
        ],
        fixedSeeds: [1],
        runs: 100,
        states: ["quoted cell", "lone surrogate", "BOM and CRLF"],
    },
    id: "csv cells round trip",
    law: {
        authority:
            "csv-read.property.test.ts:34 'returns every cell it wrote, whatever the cell contains'; csv-read.ts:303 JSDoc 'RFC 4180 plus what spreadsheets emit: bare LF, a trailing newline and a leading BOM'",
        limits: "a first cell starting with U+FEFF loses it, and a row of only empty cells is dropped, as documented; neither is generated",
        statement:
            "For every table of cells with at least one non-empty cell per row, any line ending, a final line break or none and an optional BOM, parseCsv(rows written by formatCsvRow) returns the table.",
    },
    model: (plan) => plan.rows.map(cellsOf),
    owns: ["src/csv-read.ts#parseCsv", "src/transaction-csv.ts#formatCsvRow"],
    reached: (plan) => {
        const cells = plan.rows.flatMap(cellsOf);
        return [
            ...(cells.some((cell) => NEEDS_QUOTES.test(cell)) ? ["quoted cell"] : []),
            ...(cells.some((cell) => LONE_SURROGATE.test(cell)) ? ["lone surrogate"] : []),
            ...(plan.bom && plan.eol === "\r\n" ? ["BOM and CRLF"] : []),
        ];
    },
});

// Ledger: export, then the importer's column reads.

interface Figure {
    kind: "cents" | "double" | "thousandths";
    n: number;
}
interface LedgerRow {
    category: string | null;
    currency: "EUR" | "JPY" | "KWD" | "USD" | "VES" | null;
    figure: Figure;
    income: boolean;
    ms: number;
    note: string;
    rate: Figure | null;
    rateType: "custom" | "official" | "parallel" | null;
}
interface LedgerHistory {
    ledgerCurrency: "EUR" | "JPY" | "USD" | "VES";
    rows: LedgerRow[];
}

const FIRST_INSTANT = -62_135_596_800_000;
const LAST_INSTANT = 253_402_300_799_999;

const figure = fc.oneof(
    fc.record({ kind: fc.constant("cents" as const), n: fc.integer({ max: 100_000_000_000, min: -100_000_000_000 }) }),
    fc.record({
        kind: fc.constant("thousandths" as const),
        n: fc.integer({ max: 100_000_000_000, min: -100_000_000_000 }),
    }),
    fc.record({
        kind: fc.constant("double" as const),
        n: fc.double({ max: 1e12, min: 1e-6, noDefaultInfinity: true, noNaN: true }),
    })
);
const SCALE = { cents: 100, thousandths: 1000, double: 1 } as const;
const valueOf = ({ kind, n }: Figure) => n / SCALE[kind];

const ledgerRow = fc.record({
    category: fc.option(fc.oneof(text(6), fc.constant("Groceries")), { nil: null }),
    currency: fc.constantFrom("EUR", "JPY", "KWD", "USD", "VES", null),
    figure,
    income: fc.boolean(),
    ms: fc.integer({ max: LAST_INSTANT, min: FIRST_INSTANT }),
    note: fc.oneof(text(8), fc.constantFrom("Bakery", 'a "quoted", note')),
    rate: fc.option(figure, { nil: null }),
    rateType: fc.constantFrom("custom", "official", "parallel", null),
});
const ledgerHistory = fc.record({
    ledgerCurrency: fc.constantFrom("EUR", "JPY", "USD", "VES"),
    rows: fc.array(ledgerRow, { maxLength: 5 }),
});

const baseRow: LedgerRow = {
    category: "Groceries",
    currency: "EUR",
    figure: { kind: "cents", n: 1250 },
    income: false,
    ms: Date.UTC(2026, 6, 29, 10, 15),
    note: "Bakery",
    rate: { kind: "double", n: 55.5 },
    rateType: "custom",
};

oracleProperty({
    calibrations: [
        {
            corrupt: corruptTo("ledger", []),
            history: { fixed: "a euro lunch with a custom rate" },
            law: "ledger round trip",
            name: "a reader that loses every row is rejected",
        },
    ],
    check: (_plan, observations, expected) =>
        differs("ledger", "ledger round trip", observed(observations, "ledger"), expected) ?? pass,
    driver: (plan, observe) => {
        const csv = transactionsToCsv(
            plan.rows.map((row) => ({
                amount: valueOf(row.figure),
                categoryName: row.category,
                currency: row.currency,
                date: new Date(row.ms),
                exchangeRate: row.rate == null ? null : valueOf(row.rate),
                exchangeRateType: row.rateType,
                income: row.income,
                note: row.note,
            })),
            plan.ledgerCurrency
        );
        const [, ...body] = parseCsv(csv);
        const column = (index: number) => body.map((cells) => cells[index] ?? "");
        const dateFormat = deduceDateFormat(column(0)) ?? "";
        const decimal = detectDecimalSeparator(column(2));
        observe(
            "ledger",
            body.map((cells) => ({
                amount: parseCsvAmount(cells[2] ?? "", decimal),
                category: stripFormulaGuard(cells[4] ?? ""),
                currency: cells[3],
                income: parseCsvType(cells[5] ?? ""),
                ms: parseCsvDate(cells[0] ?? "", dateFormat)?.getTime() ?? null,
                note: stripFormulaGuard(cells[1] ?? ""),
                rate: parseCsvAmount(cells[7] ?? "", decimal),
                rateType: cells[6],
            }))
        );
    },
    histories: {
        arbitrary: ledgerHistory,
        constructed: [
            {
                build: (generated): LedgerHistory => ({ ...generated, rows: [baseRow, ...generated.rows.slice(1)] }),
                enters: ["foreign row with a rate"],
                name: "a euro row with a custom rate first",
            },
            {
                build: (generated): LedgerHistory => ({
                    ...generated,
                    rows: [
                        {
                            ...baseRow,
                            currency: "KWD",
                            figure: { kind: "thousandths", n: 1234 },
                            note: 'a "quoted", note',
                        },
                        ...generated.rows.slice(1),
                    ],
                }),
                enters: ["three-decimal currency", "note needing quotes"],
                name: "a dinar amount with a three-digit fraction and a quoted note",
            },
            {
                build: (generated): LedgerHistory => ({
                    ...generated,
                    rows: [
                        { ...baseRow, currency: "USD", figure: { kind: "cents", n: -999 }, rate: null, rateType: null },
                        ...generated.rows.slice(1),
                    ],
                }),
                enters: ["negative amount"],
                name: "a negative dollar amount",
            },
        ],
        fixed: [
            {
                enters: ["foreign row with a rate"],
                history: { ledgerCurrency: "USD", rows: [baseRow] },
                name: "a euro lunch with a custom rate",
            },
        ],
        fixedSeeds: [1],
        runs: 60,
        states: ["foreign row with a rate", "three-decimal currency", "note needing quotes", "negative amount"],
    },
    id: "csv ledger round trip",
    law: {
        authority:
            "csv-read.test.ts:253 'round-trips date, amount, currency and type exactly' and :268 'exports resolved custom and provider metadata exactly'; transaction-csv.ts:23 'the moment survives any zone', 'keeps a €12.50 lunch from coming back as $12.50'; csv-read.test.ts:27 'writes the magnitude, leaving the sign to the type column'",
        limits: "amounts between 1e-6 and 1e12 in magnitude; notes are compared before the importer's Notion-link cleaning and trimming; USD rows carry no rate",
        statement:
            "For every ledger of transactions, reading the columns of transactionsToCsv the way the importer does (format and decimal separator from the whole column) gives each row's instant, magnitude, currency (the ledger's when absent), type, category, note, rate type and rate (none for USD).",
    },
    model: (plan) =>
        plan.rows.map((row) => {
            const currency = row.currency ?? plan.ledgerCurrency;
            return {
                amount: Math.abs(valueOf(row.figure)),
                category: row.category ?? "",
                currency,
                income: row.income,
                ms: row.ms,
                note: row.note,
                rate: currency === "USD" || row.rate == null ? null : valueOf(row.rate),
                rateType: currency === "USD" ? "" : (row.rateType ?? ""),
            };
        }),
    owns: ["src/csv-read.ts", "src/transaction-csv.ts"],
    reached: (plan) => [
        ...(plan.rows.some((row) => row.rate != null && (row.currency ?? plan.ledgerCurrency) !== "USD")
            ? ["foreign row with a rate"]
            : []),
        ...(plan.rows.some((row) => row.currency === "KWD" && row.figure.kind === "thousandths")
            ? ["three-decimal currency"]
            : []),
        ...(plan.rows.some((row) => NEEDS_QUOTES.test(row.note)) ? ["note needing quotes"] : []),
        ...(plan.rows.some((row) => valueOf(row.figure) < 0) ? ["negative amount"] : []),
    ],
});

// Export: no text cell leaves as a spreadsheet formula, and the import guard gives the text back.

interface GuardCell {
    lead: "" | "=" | "+" | "-" | "@" | "\t" | "\r";
    quotes: number;
    text: string;
}
interface GuardRow {
    category: GuardCell;
    note: GuardCell;
}
interface GuardHistory {
    rows: GuardRow[];
}

const guardCell = fc.record({
    lead: fc.constantFrom("", "=", "+", "-", "@", "\t", "\r"),
    quotes: fc.integer({ max: 2, min: 0 }),
    text: text(6),
});
const guardHistory = fc.record({
    rows: fc.array(fc.record({ category: guardCell, note: guardCell }), { maxLength: 4, minLength: 1 }),
});

const guardText = ({ lead, quotes, text: body }: GuardCell) => `${"'".repeat(quotes)}${lead}${body}`;
const GUARDED_LEAD = /^'*[=+\-@\t\r]/;
const guardNeedsQuote = (cell: GuardCell) => GUARDED_LEAD.test(guardText(cell));
const guardedText = (cell: GuardCell) => (guardNeedsQuote(cell) ? `'${guardText(cell)}` : guardText(cell));

oracleProperty({
    calibrations: [
        {
            corrupt: corruptTo("text", [{ category: "=x", exported: ["=x", "x"], formula: false, note: "x" }]),
            history: { fixed: "a note and a category that start with leads" },
            law: "export formula guard",
            name: "an export that leaves a formula in a cell is rejected",
        },
    ],
    check: (_plan, observations, expected) =>
        differs("text", "export formula guard", observed(observations, "text"), expected) ?? pass,
    driver: (plan, observe) => {
        const csv = transactionsToCsv(
            plan.rows.map((row) => ({
                amount: 12.5,
                categoryName: guardText(row.category),
                currency: "EUR",
                date: new Date(Date.UTC(2026, 6, 29)),
                exchangeRate: null,
                exchangeRateType: null,
                income: false,
                note: guardText(row.note),
            })),
            "EUR"
        );
        const [, ...body] = parseCsv(csv);
        observe(
            "text",
            body.map((cells) => {
                const category = cells[4] ?? "";
                const note = cells[1] ?? "";
                return {
                    category: stripFormulaGuard(category),
                    exported: [category, note],
                    formula: FORMULA_LEAD.test(category) || FORMULA_LEAD.test(note),
                    note: stripFormulaGuard(note),
                };
            })
        );
    },
    histories: {
        arbitrary: guardHistory,
        constructed: [
            {
                build: (generated): GuardHistory => ({
                    ...generated,
                    rows: [
                        { category: { lead: "+", quotes: 0, text: "a" }, note: { lead: "=", quotes: 0, text: "Z" } },
                    ],
                }),
                enters: ["text needs a guard"],
                name: "a note and a category that start with leads",
            },
            {
                build: (generated): GuardHistory => ({
                    ...generated,
                    rows: [{ category: { lead: "", quotes: 1, text: "a" }, note: { lead: "=", quotes: 1, text: "Z" } }],
                }),
                enters: ["text needs a guard", "text opens with a quote"],
                name: "a plain leading quote and a quote before a lead",
            },
        ],
        fixed: [
            {
                enters: ["text needs a guard"],
                history: {
                    rows: [
                        { category: { lead: "=", quotes: 0, text: "a" }, note: { lead: "@", quotes: 0, text: "Z" } },
                    ],
                },
                name: "a note and a category that start with leads",
            },
        ],
        fixedSeeds: [1],
        runs: 100,
        states: ["text needs a guard", "text opens with a quote"],
    },
    id: "csv export formula guard",
    law: {
        authority: "Decision by Daniel (GitHub danestves), 2026-12-04: design answer Q6.",
        limits: "amounts export as a magnitude (the sign lives in the type column), so no amount cell is negative; account and tags are not columns of this export; the import-side strip runs in apps/app import-file.ts and apps/native transfer-core.ts, which this oracle does not own",
        statement:
            "For every transaction, every exported text cell that opens with =, +, -, @, tab or CR, behind any run of quotes, gains one leading quote and every other cell leaves unchanged, so no exported text cell opens with a formula lead, and stripping one quote from a cell that opens with quotes and then a lead returns the text the row carried.",
    },
    model: (plan) =>
        plan.rows.map((row) => ({
            category: guardText(row.category),
            exported: [guardedText(row.category), guardedText(row.note)],
            formula: false,
            note: guardText(row.note),
        })),
    owns: ["src/transaction-csv.ts#transactionsToCsv"],
    reached: (plan) => [
        ...(plan.rows.some((row) => guardNeedsQuote(row.category) || guardNeedsQuote(row.note))
            ? ["text needs a guard"]
            : []),
        ...(plan.rows.some((row) => guardText(row.category).startsWith("'") || guardText(row.note).startsWith("'"))
            ? ["text opens with a quote"]
            : []),
    ],
});

// Decimal separator: a column written in one locale is read with the separator it is detected as.

type Mark = "," | ".";
type Decor = "currency after" | "currency after spaced" | "currency before" | "iso after" | "minus" | "none" | "parens";
interface FigureCell {
    decor: Decor;
    fraction: number | null;
    whole: number;
}
interface ColumnHistory {
    cells: FigureCell[];
    mark: Mark;
    witness: FigureCell;
}

const group = (whole: number, mark: Mark) => {
    const grouping = mark === "," ? "." : ",";
    return String(whole).replaceAll(/\B(?=(\d{3})+(?!\d))/g, grouping);
};
const written = ({ decor, fraction, whole }: FigureCell, mark: Mark): string => {
    const number = `${group(whole, mark)}${fraction == null ? "" : `${mark}${String(fraction).padStart(2, "0")}`}`;
    switch (decor) {
        case "currency after": {
            return `${number}€`;
        }
        case "currency after spaced": {
            return `${number} €`;
        }
        case "currency before": {
            return `€${number}`;
        }
        case "iso after": {
            return `${number} EUR`;
        }
        case "minus": {
            return `-${number}`;
        }
        case "parens": {
            return `(${number})`;
        }
        case "none": {
            return number;
        }
        default: {
            throw new Error("unreachable decoration");
        }
    }
};
const meant = ({ decor, fraction, whole }: FigureCell): number => {
    const magnitude = Number(`${whole}.${fraction == null ? "0" : String(fraction).padStart(2, "0")}`);
    return decor === "minus" || decor === "parens" ? -magnitude : magnitude;
};

const DECORS = [
    "currency after",
    "currency after spaced",
    "currency before",
    "iso after",
    "minus",
    "none",
    "parens",
] as const satisfies readonly Decor[];

const whole = fc.integer({ max: 9_999_999_999, min: 0 });
const anyCell = fc.record({
    decor: fc.constantFrom(...DECORS),
    fraction: fc.option(fc.integer({ max: 99, min: 0 }), { nil: null }),
    whole,
});
const fractionWitness = fc.record({
    decor: fc.constantFrom(...DECORS),
    fraction: fc.integer({ max: 99, min: 0 }),
    whole,
});
const groupedWitness = fc.record({
    decor: fc.constant("none" as const),
    fraction: fc.constant(null),
    whole: fc.integer({ max: 9_999_999_999, min: 1_000_000 }),
});
const plainCell = fc.record({
    decor: fc.constant("none" as const),
    fraction: fc.option(fc.integer({ max: 99, min: 0 }), { nil: null }),
    whole,
});

const columnCheck = (law: string) => (_plan: ColumnHistory, observations: readonly Observation[], expected: unknown) =>
    differs("figures", law, observed(observations, "figures"), expected) ?? pass;
const columnDriver = (plan: ColumnHistory, observe: (checkpoint: string, value: unknown) => void) => {
    const column = [plan.witness, ...plan.cells].map((cell) => written(cell, plan.mark));
    const separator = detectDecimalSeparator(column);
    observe(
        "figures",
        column.map((cell) => parseCsvAmount(cell, separator))
    );
};
const columnModel = (plan: ColumnHistory) => [plan.witness, ...plan.cells].map(meant);

oracleProperty({
    calibrations: [
        {
            corrupt: corruptTo("figures", []),
            history: { fixed: "a European column with an ambiguous group" },
            law: "localised column",
            name: "a reader that loses the figures is rejected",
        },
    ],
    check: columnCheck("localised column"),
    driver: columnDriver,
    histories: {
        arbitrary: fc.record({
            cells: fc.array(plainCell, { maxLength: 4 }),
            mark: fc.constantFrom(",", "."),
            witness: fc.record({
                decor: fc.constant("none" as const),
                fraction: fc.integer({ max: 99, min: 0 }),
                whole,
            }),
        }),
        constructed: [
            {
                build: (generated): ColumnHistory => ({
                    ...generated,
                    cells: [{ decor: "none", fraction: null, whole: 1234 }, ...generated.cells.slice(1)],
                    mark: ",",
                }),
                enters: ["group beside a comma decimal"],
                name: "a comma column with a whole 1.234 beside a decimal cell",
            },
        ],
        fixed: [
            {
                enters: ["group beside a comma decimal"],
                history: {
                    cells: [{ decor: "none", fraction: null, whole: 1234 }],
                    mark: ",",
                    witness: { decor: "none", fraction: 5, whole: 7 },
                },
                name: "a European column with an ambiguous group",
            },
        ],
        fixedSeeds: [1],
        measured: ["point column"],
        runs: 200,
        states: ["group beside a comma decimal"],
    },
    id: "csv localised column",
    law: {
        authority:
            "csv-read.property.test.ts:68 'reads a localised column with the separator it detected'; csv-read.test.ts:71 'reads a European column when both separators appear', :79 'treats a lone three-digit tail as grouping', :83 'reads a lone two-digit comma tail as a decimal'",
        limits: "no currency sign, parentheses or minus; every column holds a cell with two fraction digits that settles the separator",
        statement:
            "For every column of plain figures in one locale (point or comma as the decimal, the other grouping thousands) with at least one cell that shows its two-digit fraction, parseCsvAmount with detectDecimalSeparator's answer reads every cell as the figure the digits spell.",
    },
    model: columnModel,
    owns: ["src/csv-read.ts#detectDecimalSeparator", "src/csv-read.ts#parseCsvAmount"],
    reached: (plan) =>
        plan.mark === "," &&
        plan.cells.some((cell) => cell.fraction == null && cell.whole >= 1000 && cell.whole < 1_000_000)
            ? ["group beside a comma decimal"]
            : ["point column"],
});

oracleProperty({
    calibrations: [
        {
            corrupt: corruptTo("figures", []),
            history: { fixed: "euro amounts with the sign glued to the figure" },
            law: "decorated column",
            name: "a reader that loses the figures is rejected",
        },
    ],
    check: columnCheck("decorated column"),
    driver: columnDriver,
    histories: {
        arbitrary: fc.record({
            cells: fc.array(anyCell, { maxLength: 4 }),
            mark: fc.constantFrom(",", "."),
            witness: fractionWitness,
        }),
        constructed: [
            {
                build: (generated): ColumnHistory => ({
                    ...generated,
                    cells: [{ decor: "currency after", fraction: 50, whole: 12 }, ...generated.cells.slice(1)],
                    mark: ",",
                    witness: { decor: "currency after", fraction: 90, whole: 9 },
                }),
                enters: ["comma column with a glued sign"],
                name: "European amounts ending in the euro sign",
            },
            {
                build: (generated): ColumnHistory => ({
                    ...generated,
                    mark: ",",
                    witness: { decor: "parens", fraction: 50, whole: 12 },
                }),
                enters: ["comma column in parentheses"],
                name: "European amounts in parentheses",
            },
        ],
        fixed: [
            {
                enters: ["comma column with a glued sign"],
                history: {
                    cells: [{ decor: "currency after", fraction: 50, whole: 12 }],
                    mark: ",",
                    witness: { decor: "currency after", fraction: 90, whole: 9 },
                },
                name: "euro amounts with the sign glued to the figure",
            },
        ],
        fixedSeeds: [1],
        measured: ["point column"],
        runs: 200,
        states: ["comma column with a glued sign", "comma column in parentheses"],
    },
    id: "csv decimal separator with decoration",
    law: {
        authority:
            "csv-read.test.ts:79 'treats a lone three-digit tail as grouping, not a decimal' (digits, not characters) and :83 'reads a lone two-digit comma tail as a decimal'; csv-read.test.ts:49 'reads a parenthesised figure as negative', :37 'strips a currency symbol'",
        limits: "a trailing minus is not generated; figures have zero or two fraction digits; every column holds a cell that shows its decimal separator",
        statement:
            "For every column in one locale with a currency sign, parentheses or a minus around the figures and at least one cell that shows its decimal separator, parseCsvAmount with detectDecimalSeparator's answer reads every cell as the figure the digits spell.",
    },
    model: columnModel,
    owns: ["src/csv-read.ts#detectDecimalSeparator", "src/csv-read.ts#parseCsvAmount"],
    reached: (plan) => [
        ...(plan.mark === "," &&
        [plan.witness, ...plan.cells].some(
            (cell) =>
                cell.decor.startsWith("currency after") && cell.fraction != null && cell.decor === "currency after"
        )
            ? ["comma column with a glued sign"]
            : []),
        ...(plan.mark === "," && [plan.witness, ...plan.cells].some((cell) => cell.decor === "parens")
            ? ["comma column in parentheses"]
            : []),
        ...(plan.mark === "." ? ["point column"] : []),
    ],
});

oracleProperty({
    calibrations: [
        {
            corrupt: corruptTo("figures", []),
            history: { fixed: "whole European amounts in millions" },
            law: "grouped column",
            name: "a reader that loses the figures is rejected",
        },
    ],
    check: columnCheck("grouped column"),
    driver: columnDriver,
    histories: {
        arbitrary: fc.record({
            cells: fc.array(plainCell, { maxLength: 4 }),
            mark: fc.constantFrom(",", "."),
            witness: groupedWitness,
        }),
        constructed: [
            {
                build: (generated): ColumnHistory => ({
                    ...generated,
                    mark: ",",
                    witness: { decor: "none", fraction: null, whole: 1_234_567 },
                }),
                enters: ["comma column grouped twice"],
                name: "a European whole amount of millions",
            },
        ],
        fixed: [
            {
                enters: ["comma column grouped twice"],
                history: {
                    cells: [{ decor: "none", fraction: null, whole: 999 }],
                    mark: ",",
                    witness: { decor: "none", fraction: null, whole: 1_234_567 },
                },
                name: "whole European amounts in millions",
            },
        ],
        fixedSeeds: [1],
        measured: ["point column"],
        runs: 100,
        states: ["comma column grouped twice"],
    },
    id: "csv decimal separator with repeated grouping",
    law: {
        authority:
            "csv-read.property.test.ts:68 'reads a localised column with the separator it detected'; csv-read.test.ts:61 'rejects a field with two decimal points' (so a repeated mark read as a decimal drops the row)",
        limits: "the settling cell is a whole number of a million or more; other cells are plain; a column of only three-digit-tail cells is ambiguous and not generated",
        statement:
            "For every column in one locale where one cell is a whole number grouped at least twice, parseCsvAmount with detectDecimalSeparator's answer reads every cell as the figure the digits spell.",
    },
    model: columnModel,
    owns: ["src/csv-read.ts#detectDecimalSeparator", "src/csv-read.ts#parseCsvAmount"],
    reached: (plan) => (plan.mark === "," ? ["comma column grouped twice"] : ["point column"]),
});

// Dates: a column in a supported format is read as the days it wrote.

const MONTHS = {
    de: {
        abbr: ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"],
        full: [
            "Januar",
            "Februar",
            "März",
            "April",
            "Mai",
            "Juni",
            "Juli",
            "August",
            "September",
            "Oktober",
            "November",
            "Dezember",
        ],
    },
    en: {
        abbr: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
        full: [
            "January",
            "February",
            "March",
            "April",
            "May",
            "June",
            "July",
            "August",
            "September",
            "October",
            "November",
            "December",
        ],
    },
    es: {
        abbr: ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"],
        full: [
            "enero",
            "febrero",
            "marzo",
            "abril",
            "mayo",
            "junio",
            "julio",
            "agosto",
            "septiembre",
            "octubre",
            "noviembre",
            "diciembre",
        ],
    },
    pt: {
        abbr: ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"],
        full: [
            "janeiro",
            "fevereiro",
            "março",
            "abril",
            "maio",
            "junho",
            "julho",
            "agosto",
            "setembro",
            "outubro",
            "novembro",
            "dezembro",
        ],
    },
} as const;
const LANGUAGES = ["de", "en", "es", "pt"] as const;

interface DateCell {
    abbr: boolean;
    ampm: boolean;
    clock: boolean;
    days: number;
    dot: boolean;
    hours: number;
    language: (typeof LANGUAGES)[number];
    minutes: number;
    particle: boolean;
    seconds: number;
}
interface DateColumn {
    anchorDay: number;
    anchorMonth: DateCell;
    cells: DateCell[];
    format: number;
}

const MS_PER_DAY = 86_400_000;
interface Calendar {
    d: number;
    m: number;
    y: number;
}
const two = (value: number) => String(value).padStart(2, "0");
const calendar = (days: number): Calendar => {
    const day = new Date(days * MS_PER_DAY);
    return { d: day.getUTCDate(), m: day.getUTCMonth() + 1, y: day.getUTCFullYear() };
};
const anchorOf = ({ anchorDay, anchorMonth }: DateColumn): DateCell => {
    const { m, y } = calendar(anchorMonth.days);
    return { ...anchorMonth, days: Date.UTC(y, m - 1, anchorDay) / MS_PER_DAY };
};

interface DateFormat {
    label: string;
    long: boolean;
    render: (cell: DateCell, parts?: Calendar) => string;
    timed: boolean;
}
const numeric = (
    label: string,
    order: (parts: { d: string; m: string; y: string }) => string,
    timed: boolean
): DateFormat => ({
    label,
    long: false,
    render: (cell, parts = calendar(cell.days)) => {
        const { d, m, y } = parts;
        const date = order({ d: two(d), m: two(m), y: String(y) });
        return timed ? `${date} ${two(cell.hours)}:${two(cell.minutes)}:${two(cell.seconds)}` : date;
    },
    timed,
});
const clockOf = (cell: DateCell) => {
    if (!cell.clock) {
        return "";
    }
    if (!cell.ampm) {
        return ` ${cell.hours}:${two(cell.minutes)}`;
    }
    return ` ${cell.hours % 12 === 0 ? 12 : cell.hours % 12}:${two(cell.minutes)} ${cell.hours < 12 ? "AM" : "PM"}`;
};
const monthWord = (cell: DateCell, month: number) => {
    const names = MONTHS[cell.language];
    return cell.abbr ? `${names.abbr[month - 1]}${cell.dot ? "." : ""}` : (names.full[month - 1] ?? "");
};
const FORMATS: readonly DateFormat[] = [
    numeric("yyyy-MM-dd", ({ d, m, y }) => `${y}-${m}-${d}`, false),
    numeric("dd/MM/yyyy", ({ d, m, y }) => `${d}/${m}/${y}`, false),
    numeric("MM/dd/yyyy", ({ d, m, y }) => `${m}/${d}/${y}`, false),
    numeric("dd-MM-yyyy", ({ d, m, y }) => `${d}-${m}-${y}`, false),
    numeric("MM-dd-yyyy", ({ d, m, y }) => `${m}-${d}-${y}`, false),
    numeric("dd.MM.yyyy", ({ d, m, y }) => `${d}.${m}.${y}`, false),
    numeric("yyyy/MM/dd", ({ d, m, y }) => `${y}/${m}/${d}`, false),
    numeric("yyyyMMdd", ({ d, m, y }) => `${y}${m}${d}`, false),
    numeric("ddMMyyyy", ({ d, m, y }) => `${d}${m}${y}`, false),
    numeric("MMddyyyy", ({ d, m, y }) => `${m}${d}${y}`, false),
    numeric("yyyy-MM-dd HH:mm:ss", ({ d, m, y }) => `${y}-${m}-${d}`, true),
    numeric("dd/MM/yyyy HH:mm:ss", ({ d, m, y }) => `${d}/${m}/${y}`, true),
    numeric("MM/dd/yyyy HH:mm:ss", ({ d, m, y }) => `${m}/${d}/${y}`, true),
    {
        label: "MMMM d, yyyy",
        long: true,
        render: (cell, parts = calendar(cell.days)) => {
            const { d, m, y } = parts;
            return `${monthWord(cell, m)} ${d}, ${y}${clockOf(cell)}`;
        },
        timed: false,
    },
    {
        label: "d MMMM yyyy",
        long: true,
        render: (cell, parts = calendar(cell.days)) => {
            const { d, m, y } = parts;
            const german = cell.language === "de";
            const joiner = cell.particle && !german ? " de " : " ";
            return `${d}${german ? "." : ""}${joiner}${monthWord(cell, m)}${joiner}${y}${clockOf(cell)}`;
        },
        timed: false,
    },
];

const FIRST_DAY = -25_567;
const LAST_DAY = 47_481;
const dateCell = fc.record({
    abbr: fc.boolean(),
    ampm: fc.boolean(),
    clock: fc.boolean(),
    days: fc.integer({ max: LAST_DAY, min: FIRST_DAY }),
    dot: fc.boolean(),
    hours: fc.integer({ max: 23, min: 4 }),
    language: fc.constantFrom(...LANGUAGES),
    minutes: fc.integer({ max: 59, min: 0 }),
    particle: fc.boolean(),
    seconds: fc.integer({ max: 59, min: 0 }),
});

const wallOf = (date: Date | null) =>
    date == null
        ? null
        : {
              d: date.getDate(),
              hours: date.getHours(),
              m: date.getMonth() + 1,
              minutes: date.getMinutes(),
              y: date.getFullYear(),
          };
const meantDate = (format: DateFormat | undefined, cell: DateCell) => {
    const { d, m, y } = calendar(cell.days);
    const hasClock = format?.timed === true || (format?.long === true && cell.clock);
    return { d, hours: hasClock ? cell.hours : 0, m, minutes: hasClock ? cell.minutes : 0, y };
};
const columnOf = (plan: DateColumn) => [...plan.cells, anchorOf(plan)];

oracleProperty({
    calibrations: [
        {
            corrupt: corruptTo("days", []),
            history: { constructed: "a day-first column settled by a day above twelve" },
            law: "date column",
            name: "a reader that loses the days is rejected",
        },
    ],
    check: (_plan, observations, expected) =>
        differs("days", "date column", observed(observations, "days"), expected) ?? pass,
    driver: (plan, observe) => {
        const format = FORMATS[plan.format];
        const column = columnOf(plan).map((cell) => format?.render(cell) ?? "");
        const deduced = deduceDateFormat(column) ?? "";
        observe(
            "days",
            column.map((value) => wallOf(parseCsvDate(value, deduced)))
        );
    },
    histories: {
        arbitrary: fc.record({
            anchorDay: fc.integer({ max: 28, min: 13 }),
            anchorMonth: dateCell,
            cells: fc.array(dateCell, { maxLength: 3 }),
            format: fc.integer({ max: FORMATS.length - 1, min: 0 }),
        }),
        constructed: [
            {
                build: (generated): DateColumn => ({ ...generated, format: 1 }),
                enters: ["day-first column"],
                name: "a day-first column settled by a day above twelve",
            },
            {
                build: (generated): DateColumn => ({ ...generated, format: 2 }),
                enters: ["month-first column"],
                name: "a month-first column settled by a day above twelve",
            },
            {
                build: (generated): DateColumn => ({
                    ...generated,
                    format: 14,
                    cells: [
                        { ...generated.anchorMonth, abbr: false, clock: true, language: "es", particle: true },
                        ...generated.cells.slice(1),
                    ],
                }),
                enters: ["month name"],
                name: "a Spanish long date with a time",
            },
        ],
        fixedSeeds: [1],
        runs: 150,
        states: ["day-first column", "month-first column", "month name"],
    },
    id: "csv date column",
    law: {
        authority:
            "csv-read.ts:157 '`dd/MM` versus `MM/dd` is settled by a component above twelve anywhere in the column'; csv-read.ts:140 'Date-only values land on local midnight, matching `startOfDay`'; csv-read.test.ts:97 'prefers day-first when a first component exceeds twelve'",
        limits: "times before 04:00 are not generated; years 1900 to 2100; a day-and-month column with no day above twelve is not generated",
        statement:
            "For every column of dates written in one supported format, with a day above twelve somewhere in it, parseCsvDate with deduceDateFormat's answer gives each cell the calendar day (and clock time, when written) the text spells.",
    },
    model: (plan) => columnOf(plan).map((cell) => meantDate(FORMATS[plan.format], cell)),
    owns: ["src/csv-read.ts", "src/transaction-csv.ts"],
    reached: (plan) => [
        ...(plan.format === 1 || plan.format === 11 ? ["day-first column"] : []),
        ...(plan.format === 2 || plan.format === 12 ? ["month-first column"] : []),
        ...(FORMATS[plan.format]?.long === true ? ["month name"] : []),
    ],
});

// A stated preference settles a day-and-month column only when its values fit both readings.

interface OrderPair {
    a: number;
    b: number;
    y: number;
}
interface PreferenceHistory {
    dayFirst: boolean;
    pairs: OrderPair[];
}

const orderPair = fc.record({
    a: fc.integer({ max: 12, min: 1 }),
    b: fc.integer({ max: 12, min: 1 }),
    y: fc.integer({ max: 2100, min: 1900 }),
});
const dayFirstPair = fc.record({
    a: fc.integer({ max: 28, min: 13 }),
    b: fc.integer({ max: 12, min: 1 }),
    y: fc.integer({ max: 2100, min: 1900 }),
});
const monthFirstPair = fc.record({
    a: fc.integer({ max: 12, min: 1 }),
    b: fc.integer({ max: 28, min: 13 }),
    y: fc.integer({ max: 2100, min: 1900 }),
});
const preferenceHistory = fc.oneof(
    fc.record({ dayFirst: fc.boolean(), pairs: fc.array(orderPair, { maxLength: 4, minLength: 1 }) }),
    fc.record({ dayFirst: fc.boolean(), pairs: fc.array(dayFirstPair, { maxLength: 4, minLength: 1 }) }),
    fc.record({ dayFirst: fc.boolean(), pairs: fc.array(monthFirstPair, { maxLength: 4, minLength: 1 }) })
);

const orderOf = (pairs: readonly OrderPair[]) => {
    if (pairs.some(({ a }) => a > 12)) {
        return "dd/MM/yyyy";
    }
    if (pairs.some(({ b }) => b > 12)) {
        return "MM/dd/yyyy";
    }
    return null;
};

oracleProperty({
    calibrations: [
        {
            corrupt: corruptTo("format", "MM/dd/yyyy"),
            history: { fixed: "an ambiguous column read day first" },
            law: "date order preference",
            name: "a reader that overrides the preference is rejected",
        },
    ],
    check: (_plan, observations, expected) =>
        differs("format", "date order preference", observed(observations, "format"), expected) ?? pass,
    driver: (plan, observe) => {
        const column = plan.pairs.map(({ a, b, y }) => `${two(a)}/${two(b)}/${y}`);
        observe("format", deduceDateFormat(column, { dayFirst: plan.dayFirst }));
    },
    histories: {
        arbitrary: preferenceHistory,
        constructed: [
            {
                build: (generated): PreferenceHistory => ({
                    ...generated,
                    dayFirst: true,
                    pairs: [{ a: 3, b: 4, y: 2026 }],
                }),
                enters: ["ambiguous day first"],
                name: "an ambiguous column read day first",
            },
            {
                build: (generated): PreferenceHistory => ({
                    ...generated,
                    dayFirst: false,
                    pairs: [{ a: 3, b: 4, y: 2026 }],
                }),
                enters: ["ambiguous month first"],
                name: "an ambiguous column read month first",
            },
            {
                build: (generated): PreferenceHistory => ({
                    ...generated,
                    dayFirst: false,
                    pairs: [{ a: 25, b: 4, y: 2026 }],
                }),
                enters: ["values day first"],
                name: "a day above twelve against a month-first preference",
            },
            {
                build: (generated): PreferenceHistory => ({
                    ...generated,
                    dayFirst: true,
                    pairs: [{ a: 4, b: 25, y: 2026 }],
                }),
                enters: ["values month first"],
                name: "a second component above twelve against a day-first preference",
            },
        ],
        fixed: [
            {
                enters: ["ambiguous day first"],
                history: { dayFirst: true, pairs: [{ a: 3, b: 4, y: 2026 }] },
                name: "an ambiguous column read day first",
            },
        ],
        fixedSeeds: [1],
        runs: 100,
        states: ["ambiguous day first", "ambiguous month first", "values day first", "values month first"],
    },
    id: "csv date order preference",
    law: {
        authority: "Decision by Daniel (GitHub danestves), 2026-12-04: design answer Q5.",
        limits: "slash-separated dates with a four-digit year and components at most 28; other formats are not generated, and a preference never overrides a component above twelve",
        statement:
            "For every date column whose values fit both day-first and month-first readings, the stated day-first preference decides; for every column whose values fit only one reading, the preference is ignored.",
    },
    model: (plan) => orderOf(plan.pairs) ?? (plan.dayFirst ? "dd/MM/yyyy" : "MM/dd/yyyy"),
    owns: ["src/csv-read.ts#deduceDateFormat"],
    reached: (plan) => {
        const order = orderOf(plan.pairs);
        if (order === "dd/MM/yyyy") {
            return ["values day first"];
        }
        if (order === "MM/dd/yyyy") {
            return ["values month first"];
        }
        return [plan.dayFirst ? "ambiguous day first" : "ambiguous month first"];
    },
});

// Types: the documented words read as their type whatever the case, padding or accents.

const TYPE_WORDS = [
    { accented: false, type: true, word: "income" },
    { accented: false, type: false, word: "expense" },
    { accented: false, type: true, word: "ingreso" },
    { accented: false, type: false, word: "gasto" },
    { accented: true, type: false, word: "saída" },
    { accented: true, type: null, word: "crédito" },
    { accented: false, type: null, word: "transfer" },
    { accented: false, type: null, word: "" },
] as const;
const PADDING = fc.constantFrom("", " ", "\t", "  ", " ");

oracleProperty({
    calibrations: [
        {
            corrupt: corruptTo("type", "wrong"),
            history: { fixed: "a padded upper-case Portuguese word" },
            law: "type words",
            name: "a reader that answers the wrong type is rejected",
        },
    ],
    check: (_plan, observations, expected) =>
        differs("type", "type words", observed(observations, "type"), expected) ?? pass,
    driver: (plan, observe) => {
        const entry = TYPE_WORDS[plan.word];
        const word = entry?.word ?? "";
        const base = plan.stripAccent ? word.normalize("NFD").replaceAll(/\p{M}/gu, "") : word;
        const casings = {
            lower: base,
            title: `${base.slice(0, 1).toUpperCase()}${base.slice(1)}`,
            upper: base.toUpperCase(),
        };
        const cased = casings[plan.casing];
        observe("type", parseCsvType(`${plan.left}${cased}${plan.right}`));
    },
    histories: {
        arbitrary: fc.record({
            casing: fc.constantFrom("lower", "title", "upper"),
            left: PADDING,
            right: PADDING,
            stripAccent: fc.boolean(),
            word: fc.integer({ max: TYPE_WORDS.length - 1, min: 0 }),
        }),
        constructed: [],
        fixed: [
            {
                history: { casing: "upper", left: " ", right: "\t", stripAccent: false, word: 4 },
                name: "a padded upper-case Portuguese word",
            },
        ],
        fixedSeeds: [1],
        runs: 100,
    },
    id: "csv type words",
    law: {
        authority:
            "csv-read.test.ts:201 'reads the exported words', 'ignores case and padding', 'reads Spanish and Portuguese words', 'leaves a card type alone, since Crédito names how it was paid', 'answers null for anything else'",
        limits: "only the words those tests name; the rest of the income and expense vocabulary in csv-read.ts has no written promise",
        statement:
            "For every documented type word, in any case, padded with whitespace and with or without its accents, parseCsvType answers its type, and null for a card type or any other word.",
    },
    model: (plan) => TYPE_WORDS[plan.word]?.type ?? null,
    owns: ["src/csv-read.ts#parseCsvType"],
});

// Unreadable text: an amount or a date that is not one reads as nothing, never as a guess.

interface RejectedAmount {
    kind: "blank" | "no digits" | "overflow" | "two marks";
    mark: Mark;
    parts: [number, number, number];
    symbols: string;
}
const amountText = (plan: RejectedAmount) => {
    switch (plan.kind) {
        case "blank": {
            return plan.symbols.replaceAll(/\S/g, " ");
        }
        case "no digits": {
            return plan.symbols;
        }
        case "overflow": {
            return "9".repeat(320);
        }
        case "two marks": {
            const [a, b, c] = plan.parts;
            return `${a}${plan.mark}${b}${plan.mark}${c}`;
        }
        default: {
            throw new Error("unreachable amount kind");
        }
    }
};

oracleProperty({
    calibrations: [
        {
            corrupt: corruptTo("amount", 1),
            history: { fixed: "two decimal points" },
            law: "rejected amounts",
            name: "a reader that guesses a figure is rejected",
        },
    ],
    check: (_plan, observations, expected) =>
        differs("amount", "rejected amounts", observed(observations, "amount"), expected) ?? pass,
    driver: (plan, observe) => {
        observe("amount", parseCsvAmount(amountText(plan), plan.mark));
    },
    histories: {
        arbitrary: fc.record({
            kind: fc.constantFrom("blank", "no digits", "overflow", "two marks"),
            mark: fc.constantFrom(",", "."),
            parts: fc.tuple(
                fc.integer({ max: 999, min: 0 }),
                fc.integer({ max: 999, min: 0 }),
                fc.integer({ max: 999, min: 0 })
            ),
            symbols: fc.string({
                maxLength: 6,
                unit: fc.constantFrom("x", "€", "?", "-", "+", "(", ")", " ", "n", "/", "a"),
            }),
        }),
        fixed: [
            {
                history: { kind: "two marks", mark: ".", parts: [1, 2, 3], symbols: "" },
                name: "two decimal points",
            },
        ],
        fixedSeeds: [1],
        runs: 100,
    },
    id: "csv rejected amounts",
    law: {
        authority:
            "csv-read.test.ts:57 'rejects a field with no digits', :61 'rejects a field with two decimal points'; csv-read.property.test.ts:48 'answers null or a finite number, never NaN'; review of the oracle fixes, 2026-12-04: a value like 1.234.567 groups even in a dot column",
        limits: "four kinds of unreadable text; a figure that is merely oddly decorated is covered by the column laws",
        statement:
            "For every text that is blank, has no digits, repeats the decimal mark between digit groups that are not thousands groups or spells a number too large for a double, parseCsvAmount answers null; a mark repeated between thousands groups (1.234.567) groups the figure in any column.",
    },
    model: (plan) => {
        const [a, b, c] = plan.parts;
        const thousands = plan.kind === "two marks" && a > 0 && b >= 100 && c >= 100;
        return thousands ? Number(`${a}${b}${c}`) : null;
    },
    owns: ["src/csv-read.ts#parseCsvAmount"],
});

type RejectedDate =
    | { cell: DateCell; format: number; kind: "calendar"; slot: number; year: number }
    | { cell: DateCell; format: number; kind: "clock"; late: number }
    | { format: number; kind: "words"; word: string };

const IMPOSSIBLE_DAYS = [
    { d: 31, m: 2 },
    { d: 30, m: 2 },
    { d: 31, m: 4 },
    { d: 0, m: 1 },
    { d: 1, m: 13 },
    { d: 32, m: 1 },
    { d: 29, m: 2 },
] as const;
const TIMED_FORMATS = FORMATS.flatMap((format, index) => (format.timed || format.long ? [index] : []));
const rejectedDateText = (plan: RejectedDate): string => {
    const format = FORMATS[plan.format];
    switch (plan.kind) {
        case "calendar": {
            const day = IMPOSSIBLE_DAYS[plan.slot % IMPOSSIBLE_DAYS.length] ?? IMPOSSIBLE_DAYS[0];
            const year = day.d === 29 && day.m === 2 ? 2023 : 2000 + (plan.year % 100);
            return format?.render(plan.cell, { d: day.d, m: day.m, y: year }) ?? "";
        }
        case "clock": {
            const cell = { ...plan.cell, ampm: false, clock: true };
            const late =
                plan.late % 2 === 0
                    ? { hours: 24 + (plan.late % 6), minutes: 0 }
                    : { hours: 12, minutes: 60 + (plan.late % 40) };
            return format?.render({ ...cell, ...late, seconds: 0 }) ?? "";
        }
        case "words": {
            return plan.word;
        }
        default: {
            throw new Error("unreachable date kind");
        }
    }
};

oracleProperty({
    calibrations: [
        {
            corrupt: corruptTo("date", { d: 1, hours: 0, m: 1, minutes: 0, y: 2026 }),
            history: { fixed: "the thirty-first of February" },
            law: "rejected dates",
            name: "a reader that rolls the date over is rejected",
        },
    ],
    check: (_plan, observations, expected) =>
        differs("date", "rejected dates", observed(observations, "date"), expected) ?? pass,
    driver: (plan, observe) => {
        observe("date", wallOf(parseCsvDate(rejectedDateText(plan), FORMATS[plan.format]?.label ?? "")));
    },
    histories: {
        arbitrary: fc.oneof(
            fc.record({
                cell: dateCell,
                format: fc.integer({ max: FORMATS.length - 1, min: 0 }),
                kind: fc.constant("calendar" as const),
                slot: fc.integer({ max: 6, min: 0 }),
                year: fc.integer({ max: 99, min: 0 }),
            }),
            fc.record({
                cell: dateCell,
                format: fc.constantFrom(...TIMED_FORMATS),
                kind: fc.constant("clock" as const),
                late: fc.integer({ max: 80, min: 0 }),
            }),
            fc.record({
                format: fc.integer({ max: FORMATS.length - 1, min: 0 }),
                kind: fc.constant("words" as const),
                word: fc.constantFrom("", "  ", "last tuesday", "n/a", "13/13/13", "2026"),
            })
        ),
        fixed: [
            {
                history: {
                    cell: {
                        abbr: false,
                        ampm: false,
                        clock: false,
                        days: 0,
                        dot: false,
                        hours: 10,
                        language: "en",
                        minutes: 0,
                        particle: false,
                        seconds: 0,
                    },
                    format: 0,
                    kind: "calendar",
                    slot: 0,
                    year: 26,
                },
                name: "the thirty-first of February",
            },
        ],
        fixedSeeds: [1],
        runs: 150,
    },
    id: "csv rejected dates",
    law: {
        authority:
            "csv-read.ts:140 '31 February answers null rather than rolling over'; csv-read.test.ts:155 'rejects a value the format does not match', :159 'rejects an impossible day rather than rolling it over', :170 'rejects a time that would roll over rather than shifting it', :192 'answers null for a day the month does not have'",
        limits: "dates one field away from valid, a late clock and plain words; the 12-hour clock's own range (0 and 13 with AM or PM) is not generated",
        statement:
            "For every text in a supported format that names a day the month lacks (including 29 February of a common year), a month above twelve, an hour above 23 or a minute above 59, or that is blank or words, parseCsvDate answers null.",
    },
    model: () => null,
    owns: ["src/csv-read.ts#parseCsvDate"],
});

interface NoisyColumn {
    anchorDay: number;
    anchorMonth: DateCell;
    blanks: number;
    cells: DateCell[];
    extra: number;
    format: number;
    majority: boolean;
}
const JUNK = ["last tuesday", "n/a", "99/99/2026", "soon", "??"] as const;
const noisyColumn = (plan: NoisyColumn) => {
    const valid = columnOf({ ...plan });
    const junkCount = plan.majority ? valid.length + 1 + plan.extra : plan.extra % valid.length;
    return {
        blanks: plan.blanks,
        junk: Array.from({ length: junkCount }, (_, i) => JUNK[i % JUNK.length] ?? ""),
        valid,
    };
};

oracleProperty({
    calibrations: [
        {
            corrupt: corruptTo("days", []),
            history: { constructed: "two dates against one junk cell" },
            law: "noisy date column",
            name: "a reader that loses the days is rejected",
        },
    ],
    check: (_plan, observations, expected) =>
        differs("days", "noisy date column", observed(observations, "days"), expected) ?? pass,
    driver: (plan, observe) => {
        const { blanks, junk, valid } = noisyColumn(plan);
        const format = FORMATS[plan.format];
        const column = [
            ...valid.map((cell) => format?.render(cell) ?? ""),
            ...junk,
            ...Array.from({ length: blanks }, () => " "),
        ];
        const deduced = deduceDateFormat(column) ?? "";
        observe(
            "days",
            column.map((value) => wallOf(parseCsvDate(value, deduced)))
        );
    },
    histories: {
        arbitrary: fc.record({
            anchorDay: fc.integer({ max: 28, min: 13 }),
            anchorMonth: dateCell,
            blanks: fc.integer({ max: 3, min: 0 }),
            cells: fc.array(dateCell, { maxLength: 3 }),
            extra: fc.integer({ max: 3, min: 0 }),
            format: fc.integer({ max: FORMATS.length - 1, min: 0 }),
            majority: fc.boolean(),
        }),
        constructed: [
            {
                build: (generated): NoisyColumn => ({
                    ...generated,
                    cells: generated.cells.slice(0, 1),
                    extra: 0,
                    format: 1,
                    majority: false,
                }),
                enters: ["junk minority"],
                name: "two dates against one junk cell",
            },
            {
                build: (generated): NoisyColumn => ({ ...generated, extra: 0, format: 1, majority: true }),
                enters: ["junk majority"],
                name: "dates outnumbered by junk",
            },
        ],
        fixedSeeds: [1],
        runs: 100,
        states: ["junk minority", "junk majority"],
    },
    id: "csv noisy date column",
    law: {
        authority:
            "csv-read.test.ts:109 'ignores blank values when deducing', :113 'survives a malformed value instead of failing the whole column', :117 'still answers null when malformed values are the majority story', :105 'answers null when nothing parses'",
        limits: "a column where exactly half the cells read is not generated: no text says whether half is enough",
        statement:
            "For every column of dates with blank cells and junk cells, where the readable dates strictly outnumber the junk, parseCsvDate with deduceDateFormat's answer reads each date and answers null for the rest; where the junk strictly outnumbers them, it answers null for every cell.",
    },
    model: (plan) => {
        const { blanks, junk, valid } = noisyColumn(plan);
        const dates = plan.majority
            ? valid.map(() => null)
            : valid.map((cell) => meantDate(FORMATS[plan.format], cell));
        return [...dates, ...junk.map(() => null), ...Array.from({ length: blanks }, () => null)];
    },
    owns: ["src/csv-read.ts#deduceDateFormat", "src/csv-read.ts#parseCsvDate"],
    reached: (plan) => [plan.majority ? "junk majority" : "junk minority"],
});

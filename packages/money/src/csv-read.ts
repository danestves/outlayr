export type DecimalSeparator = "." | ",";

const PARENTHESISED = /^\(.*\)$/;
const PLAIN_DECIMAL = /^[-+]?(\d+(\.\d*)?|\.\d+)$/;

function soleSeparator(lastDot: number, lastComma: number): DecimalSeparator | null {
    if (lastDot !== -1) {
        return ".";
    }
    if (lastComma !== -1) {
        return ",";
    }
    return null;
}

export function detectDecimalSeparator(values: readonly string[]): DecimalSeparator {
    let comma = 0;
    let dot = 0;
    let groupedComma = 0;
    let groupedDot = 0;

    for (const raw of values) {
        const value = raw.trim().replaceAll(/[^\d.,]/g, "");
        const lastDot = value.lastIndexOf(".");
        const lastComma = value.lastIndexOf(",");

        if (lastDot !== -1 && lastComma !== -1) {
            if (lastDot > lastComma) {
                dot += 1;
            } else {
                comma += 1;
            }
            continue;
        }

        const separator = soleSeparator(lastDot, lastComma);
        if (separator == null) {
            continue;
        }
        const index = Math.max(lastDot, lastComma);
        const occurrences = value.split(separator).length - 1;
        const tail = value.length - index - 1;
        if (occurrences > 1) {
            if (separator === ".") {
                groupedComma += 1;
            } else {
                groupedDot += 1;
            }
            continue;
        }
        if (tail === 3) {
            continue;
        }
        if (separator === ".") {
            dot += 1;
        } else {
            comma += 1;
        }
    }

    // A repeated mark only says which one groups, so it settles a column only when no value shows a decimal.
    if (comma !== dot) {
        return comma > dot ? "," : ".";
    }
    return groupedComma > groupedDot ? "," : ".";
}

const DOT_GROUPED = /^[1-9]\d{0,2}(?:\.\d{3}){2,}(?:,\d+)?$/;
const COMMA_GROUPED = /^[1-9]\d{0,2}(?:,\d{3}){2,}(?:\.\d+)?$/;

export function parseCsvAmount(text: string, separator: DecimalSeparator = "."): number | null {
    const trimmed = text.trim();
    if (trimmed === "") {
        return null;
    }

    const parenthesised = PARENTHESISED.test(trimmed);
    // Thousands groups repeated in one value settle it whatever the column's separator: "1.234.567" in a dot column.
    const figure = trimmed.replaceAll(/[^\d.,]/g, "");
    const other = separator === "." ? "," : ".";
    const own = (separator === "." ? DOT_GROUPED : COMMA_GROUPED).test(figure) ? other : separator;
    const grouping = own === "." ? "," : ".";
    let cleaned = trimmed.replaceAll(grouping, "");
    if (own === ",") {
        cleaned = cleaned.replaceAll(",", ".");
    }
    cleaned = cleaned.replaceAll(/[^\d.\-+]/g, "");

    if (!PLAIN_DECIMAL.test(cleaned)) {
        return null;
    }
    const value = Number.parseFloat(cleaned);
    if (!Number.isFinite(value)) {
        return null;
    }
    return parenthesised ? -Math.abs(value) : value;
}

const DATE_FORMATS = [
    "ISO",
    "yyyy-MM-dd HH:mm:ss",
    "yyyy-MM-dd",
    "dd/MM/yyyy HH:mm:ss",
    "MM/dd/yyyy HH:mm:ss",
    "dd/MM/yyyy",
    "MM/dd/yyyy",
    "yyyy/MM/dd",
    "dd-MM-yyyy",
    "MM-dd-yyyy",
    "dd.MM.yyyy",
    "yyyyMMdd",
    "ddMMyyyy",
    "MMddyyyy",
    "MMMM d, yyyy",
    "d MMMM yyyy",
] as const;

const MONTH_NAMES = [
    ["january", "jan", "enero", "ene", "janeiro", "januar"],
    ["february", "feb", "febrero", "fevereiro", "fev", "februar"],
    ["march", "mar", "marzo", "marco", "marz", "maerz"],
    ["april", "apr", "abril", "abr"],
    ["may", "mayo", "maio", "mai"],
    ["june", "jun", "junio", "junho", "juni"],
    ["july", "jul", "julio", "julho", "juli"],
    ["august", "aug", "agosto", "ago"],
    ["september", "sep", "sept", "septiembre", "setiembre", "set", "setembro"],
    ["october", "oct", "octubre", "outubro", "out", "oktober", "okt"],
    ["november", "nov", "noviembre", "novembro"],
    ["december", "dec", "diciembre", "dic", "dezembro", "dez", "dezember"],
] as const;
const MONTH_BY_NAME = new Map<string, number>(
    MONTH_NAMES.flatMap((names, index) => names.map((name) => [name, index + 1] as const))
);
const MONTH_FIRST_LONG =
    /^(?<month>\p{L}+)\.?\s+(?<day>\d{1,2}),\s*(?<year>\d{4})(?:\s+(?<hours>\d{1,2}):(?<minutes>\d{2})\s*(?:(?<meridiem>[ap])\.?\s?m\.?)?)?$/iu;
const DAY_FIRST_LONG =
    /^(?<day>\d{1,2})\.?\s+(?:de\s+)?(?<month>\p{L}+)\.?\s+(?:de\s+)?(?<year>\d{4})(?:\s+(?<hours>\d{1,2}):(?<minutes>\d{2})\s*(?:(?<meridiem>[ap])\.?\s?m\.?)?)?$/iu;
const COMBINING_MARKS = /\p{M}/gu;

const TOKENS = ["yyyy", "MM", "dd", "HH", "mm", "ss"] as const;
type Token = (typeof TOKENS)[number];

const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:?\d{2})?$/;

interface FormatPattern {
    order: Token[];
    regex: RegExp;
}

const PATTERN_CACHE = new Map<string, FormatPattern | null>();

function compile(format: string): FormatPattern | null {
    const order: Token[] = [];
    let source = "^";
    let i = 0;

    while (i < format.length) {
        const cursor = i;
        const token = TOKENS.find((candidate) => format.startsWith(candidate, cursor));
        if (token == null) {
            source += format[i]?.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&") ?? "";
            i += 1;
            continue;
        }
        order.push(token);
        i += token.length;
        if (token === "yyyy") {
            source += "(\\d{4})";
            continue;
        }
        // A two-digit field with no separator after it is fixed-width, or `yyyyMMdd` reads "0729" right only by luck.
        const afterToken = i;
        const adjacent = TOKENS.some((candidate) => format.startsWith(candidate, afterToken));
        source += adjacent ? "(\\d{2})" : "(\\d{1,2})";
    }

    if (order.length === 0) {
        return null;
    }
    return { order, regex: new RegExp(`${source}$`) };
}

function patternFor(format: string): FormatPattern | null {
    if (!PATTERN_CACHE.has(format)) {
        PATTERN_CACHE.set(format, compile(format));
    }
    return PATTERN_CACHE.get(format) ?? null;
}

function localDate(year: number, month: number, day: number, hours = 0, minutes = 0, seconds = 0): Date | null {
    if (hours > 23 || minutes > 59 || seconds > 59) {
        return null;
    }
    const date = new Date(year, month - 1, day, hours, minutes, seconds, 0);
    if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
        return null;
    }
    return date;
}

function monthNumber(name: string): number | null {
    return MONTH_BY_NAME.get(name.normalize("NFD").replaceAll(COMBINING_MARKS, "").toLowerCase()) ?? null;
}

function parseLongDate(value: string, format: string): Date | null {
    const groups = (format === "d MMMM yyyy" ? DAY_FIRST_LONG : MONTH_FIRST_LONG).exec(value)?.groups;
    const month = groups == null ? null : monthNumber(groups.month ?? "");
    if (groups == null || month == null) {
        return null;
    }
    let hours = Number(groups.hours ?? 0);
    if (groups.meridiem != null) {
        if (hours < 1 || hours > 12) {
            return null;
        }
        hours = (hours % 12) + (groups.meridiem.toLowerCase() === "p" ? 12 : 0);
    }
    return localDate(Number(groups.year), month, Number(groups.day), hours, Number(groups.minutes ?? 0));
}

// Date-only values land on local midnight, matching `startOfDay`; 31 February answers null rather than rolling over.
export function parseCsvDate(value: string, format: string): Date | null {
    const trimmed = value.trim();
    if (trimmed === "") {
        return null;
    }

    if (format === "ISO") {
        if (!ISO_INSTANT.test(trimmed)) {
            return null;
        }
        const parsed = new Date(trimmed.replace(" ", "T"));
        return Number.isNaN(parsed.getTime()) ? null : parsed;
    }

    if (format === "MMMM d, yyyy" || format === "d MMMM yyyy") {
        return parseLongDate(trimmed, format);
    }

    const pattern = patternFor(format);
    if (pattern == null) {
        return null;
    }
    const match = pattern.regex.exec(trimmed);
    if (match == null) {
        return null;
    }

    const parts = {
        HH: 0,
        MM: 1,
        dd: 1,
        mm: 0,
        ss: 0,
        yyyy: 1970,
    } satisfies Record<Token, number>;
    for (const [index, token] of pattern.order.entries()) {
        parts[token] = Number.parseInt(match[index + 1] ?? "", 10);
    }

    return localDate(parts.yyyy, parts.MM, parts.dd, parts.HH, parts.mm, parts.ss);
}

// The US and the places that follow its calendar write month first; Canada writes both, so its language decides.
const MONTH_FIRST_REGIONS = new Set(["US", "PR", "GU", "VI", "AS", "MP", "UM", "PH", "FM", "MH", "PW"]);

/** Which order a person most likely means when a date column fits both. */
export function prefersDayFirst(regionCode: string | undefined, language: string): boolean {
    const region = regionCode?.toUpperCase();
    if (region == null || region === "CA") {
        return language !== "en";
    }
    return !MONTH_FIRST_REGIONS.has(region);
}

// `dd/MM` versus `MM/dd` is settled by a component above twelve anywhere in the column; a preference decides
// only when the values fit both.
export function deduceDateFormat(values: readonly string[], preference: { dayFirst?: boolean } = {}): string | null {
    const sample = values.map((value) => value.trim()).filter((v) => v !== "");
    if (sample.length === 0) {
        return null;
    }

    const parseCount = new Map(
        DATE_FORMATS.map((format) => [format, sample.filter((value) => parseCsvDate(value, format) != null).length])
    );
    const best = Math.max(...parseCount.values());
    if (best === 0 || best * 2 < sample.length) {
        return null;
    }
    const viable = DATE_FORMATS.filter((format) => parseCount.get(format) === best);

    const dayFirst = viable.find((format) => format.startsWith("dd"));
    const monthFirst = viable.find((format) => format.startsWith("MM"));
    if (dayFirst != null && monthFirst != null) {
        const leadsAboveTwelve = sample.some(
            (value) =>
                (parseCsvDate(value, dayFirst) != null || parseCsvDate(value, monthFirst) != null) &&
                Number.parseInt(value.slice(0, 2), 10) > 12
        );
        if (leadsAboveTwelve) {
            return dayFirst;
        }
        return preference.dayFirst === true ? dayFirst : monthFirst;
    }

    return viable[0] ?? null;
}

const INCOME_WORDS = new Set(["income", "credit", "cr", "in", "deposit", "ingreso", "ingresos", "entrada", "receita"]);
const EXPENSE_WORDS = new Set([
    "expense",
    "debit",
    "dr",
    "out",
    "withdrawal",
    "gasto",
    "gastos",
    "egreso",
    "egresos",
    "salida",
    "despesa",
    "saida",
]);

export function parseCsvType(value: string): boolean | null {
    const word = value.trim().normalize("NFD").replaceAll(COMBINING_MARKS, "").toLowerCase();
    if (INCOME_WORDS.has(word)) {
        return true;
    }
    if (EXPENSE_WORDS.has(word)) {
        return false;
    }
    return null;
}

const FORMULA_GUARD = /^'+[=+\-@\t\r]/;

/** Takes back the one quote `transactionsToCsv` puts before a formula lead, even one already behind quotes. */
export function stripFormulaGuard(cell: string): string {
    return FORMULA_GUARD.test(cell) ? cell.slice(1) : cell;
}

/** RFC 4180 plus what spreadsheets emit: bare `LF`, a trailing newline and a leading BOM. Blank rows are dropped. */
export function parseCsv(text: string): string[][] {
    const source = text.codePointAt(0) === 0xfe_ff ? text.slice(1) : text;
    const rows: string[][] = [];
    let row: string[] = [];
    let field = "";
    let quoted = false;

    const endField = () => {
        row.push(field);
        field = "";
    };
    const endRow = () => {
        endField();
        if (row.some((cell) => cell !== "")) {
            rows.push(row);
        }
        row = [];
    };

    for (let i = 0; i < source.length; i += 1) {
        const char = source[i];

        if (quoted) {
            if (char === '"') {
                if (source[i + 1] === '"') {
                    field += '"';
                    i += 1;
                    continue;
                }
                quoted = false;
                continue;
            }
            field += char;
            continue;
        }

        if (char === '"' && field === "") {
            quoted = true;
            continue;
        }
        if (char === ",") {
            endField();
            continue;
        }
        if (char === "\r") {
            if (source[i + 1] === "\n") {
                i += 1;
            }
            endRow();
            continue;
        }
        if (char === "\n") {
            endRow();
            continue;
        }
        field += char;
    }

    if (field !== "" || row.length > 0) {
        endRow();
    }

    return rows;
}

import { strFromU8, unzipSync } from "fflate";

export interface XlsxSheet {
    name: string;
    rows: string[][];
    /** Parallel to `rows`: true when the cell held an XML number, not text. */
    numericRows: boolean[][];
}

export type XlsxReadResult = { ok: true; sheet: XlsxSheet } | { ok: false; reason: "notXlsx" | "damaged" | "tooLarge" };

const MAX_UNCOMPRESSED_BYTES = 50 * 1024 * 1024;
// Excel stops at column XFD; a reference past it is not a real sheet and would pad a row with millions of cells.
const MAX_COLUMNS = 16_384;
const WORKBOOK_PATH = "xl/workbook.xml";
const WORKBOOK_RELS_PATH = "xl/_rels/workbook.xml.rels";
const SHARED_STRINGS_PATH = "xl/sharedStrings.xml";
const FALLBACK_SHEET_PATH = "xl/worksheets/sheet1.xml";

const NEEDED_ENTRY = /^xl\/(?:workbook\.xml|sharedStrings\.xml|_rels\/workbook\.xml\.rels|worksheets\/[^/]+\.xml)$/u;
const WORKBOOK_ROOT = /<(?:\w+:)?workbook\b[^>]*(?:\/>|>[\s\S]*<\/(?:\w+:)?workbook>)/u;
const WORKSHEET_ROOT = /<(?:\w+:)?worksheet\b[^>]*(?:\/>|>[\s\S]*<\/(?:\w+:)?worksheet>)/u;
const SHARED_STRINGS_ROOT = /<(?:\w+:)?sst\b[^>]*(?:\/>|>[\s\S]*<\/(?:\w+:)?sst>)/u;
const SHEET_ELEMENT = /<(?:\w+:)?sheet\b([^>]*?)\/?>/u;
const RELATIONSHIP_ELEMENT = /<(?:\w+:)?Relationship\b([^>]*?)\/?>/gu;
const ATTRIBUTE = /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/gu;
const ROW_ELEMENT = /<(?:\w+:)?row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/gu;
const CELL_ELEMENT = /<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/gu;
const VALUE_ELEMENT = /<(?:\w+:)?v\b[^>]*>([\s\S]*?)<\/(?:\w+:)?v>/u;
const INLINE_STRING_ELEMENT = /<(?:\w+:)?is\b[^>]*>([\s\S]*?)<\/(?:\w+:)?is>/u;
// Opening tags must not be self-closing, or `<t/>` would swallow the runs after it.
const TEXT_ELEMENT = /<(?:\w+:)?t(?:\s[^>]*[^/])?>([\s\S]*?)<\/(?:\w+:)?t>/gu;
const PHONETIC_ELEMENT = /<(?:\w+:)?rPh\b[^>]*>[\s\S]*?<\/(?:\w+:)?rPh>/gu;
// An empty `<si/>` still takes an index, so it has to match too.
const SHARED_STRING_ELEMENT = /<(?:\w+:)?si(?:\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?si>)/gu;
const COLUMN_REFERENCE = /^([A-Za-z]+)/u;
const CELL_WITH_SHARED_STRING = /\bt\s*=\s*["']s["']/u;
const ENTITY = /&(#x[\da-f]+|#\d+|amp|apos|gt|lt|quot);/giu;

const NAMED_ENTITIES = new Map([
    ["amp", "&"],
    ["apos", "'"],
    ["gt", ">"],
    ["lt", "<"],
    ["quot", '"'],
]);

function decodeEntities(text: string): string {
    return text.replaceAll(ENTITY, (entity: string, body: string) => {
        if (body.startsWith("#")) {
            const hex = body[1]?.toLowerCase() === "x";
            const code = hex ? Number.parseInt(body.slice(2), 16) : Number.parseInt(body.slice(1), 10);
            if (Number.isFinite(code) && code >= 0 && code <= 0x10_ff_ff) {
                return String.fromCodePoint(code);
            }
            return entity;
        }
        return NAMED_ENTITIES.get(body.toLowerCase()) ?? entity;
    });
}

function readAttributes(source: string): Map<string, string> {
    const attributes = new Map<string, string>();
    for (const match of source.matchAll(ATTRIBUTE)) {
        const [, name] = match;
        if (name != null) {
            attributes.set(name, decodeEntities(match[2] ?? match[3] ?? ""));
        }
    }
    return attributes;
}

function textContent(xml: string): string {
    let text = "";
    const withoutPhonetic = xml.replaceAll(PHONETIC_ELEMENT, "");
    for (const match of withoutPhonetic.matchAll(TEXT_ELEMENT)) {
        text += decodeEntities(match[1] ?? "");
    }
    return text;
}

function parseSharedStrings(xml: string): string[] | null {
    if (!SHARED_STRINGS_ROOT.test(xml)) {
        return null;
    }
    const strings: string[] = [];
    for (const match of xml.matchAll(SHARED_STRING_ELEMENT)) {
        strings.push(textContent(match[1] ?? ""));
    }
    return strings;
}

function columnIndex(reference: string | undefined): number | null {
    if (reference == null) {
        return null;
    }
    const letters = COLUMN_REFERENCE.exec(reference)?.[1];
    if (letters == null) {
        return null;
    }
    let column = 0;
    for (const letter of letters.toUpperCase()) {
        column = column * 26 + (letter.codePointAt(0) ?? 0) - 64;
    }
    return column - 1;
}

function cellValue(type: string | undefined, body: string, shared: readonly string[] | null): string {
    if (type === "inlineStr") {
        const inline = INLINE_STRING_ELEMENT.exec(body)?.[1];
        return inline == null ? "" : textContent(inline);
    }

    const raw = VALUE_ELEMENT.exec(body)?.[1];
    if (raw == null) {
        return "";
    }
    const value = decodeEntities(raw);
    if (type === "s") {
        const index = Number.parseInt(value.trim(), 10);
        return Number.isFinite(index) ? (shared?.[index] ?? "") : "";
    }
    return value;
}

function isNumericCellType(type: string | undefined): boolean {
    return type == null || type === "n";
}

function parseRows(xml: string, sharedStrings: string | null): { numericRows: boolean[][]; rows: string[][] } | null {
    if (!WORKSHEET_ROOT.test(xml)) {
        return null;
    }

    let shared: string[] | null = null;
    if (sharedStrings != null) {
        shared = parseSharedStrings(sharedStrings);
        if (shared == null) {
            return null;
        }
    }
    if (shared == null && CELL_WITH_SHARED_STRING.test(xml)) {
        return null;
    }

    const rows: string[][] = [];
    const numericRows: boolean[][] = [];
    for (const rowMatch of xml.matchAll(ROW_ELEMENT)) {
        const body = rowMatch.at(2);
        if (body == null) {
            continue;
        }

        const cells: string[] = [];
        const numeric: boolean[] = [];
        let nextColumn = 0;
        for (const cellMatch of body.matchAll(CELL_ELEMENT)) {
            const attributes = readAttributes(cellMatch[1] ?? "");
            const column = columnIndex(attributes.get("r")) ?? nextColumn;
            if (column >= MAX_COLUMNS) {
                return null;
            }
            while (cells.length < column) {
                cells.push("");
            }
            const type = attributes.get("t");
            cells[column] = cellValue(type, cellMatch[2] ?? "", shared);
            numeric[column] = isNumericCellType(type);
            nextColumn = column + 1;
        }

        while (cells.length > 0 && cells.at(-1) === "") {
            cells.pop();
        }
        if (cells.length > 0) {
            rows.push(cells);
            numericRows.push(cells.map((_, index) => numeric[index] === true));
        }
    }
    return { numericRows, rows };
}

interface SheetReference {
    name: string;
    relationshipId: string;
}

function firstSheetReference(workbook: string): SheetReference | null | "damaged" {
    if (!WORKBOOK_ROOT.test(workbook)) {
        return "damaged";
    }
    const [, attributes] = SHEET_ELEMENT.exec(workbook) ?? [];
    if (attributes == null) {
        return null;
    }
    const parsed = readAttributes(attributes);
    const name = parsed.get("name");
    const relationshipId = parsed.get("r:id") ?? parsed.get("id");
    if (name == null || relationshipId == null) {
        return "damaged";
    }
    return { name, relationshipId };
}

function relationshipTarget(rels: string, relationshipId: string): string | null {
    for (const match of rels.matchAll(RELATIONSHIP_ELEMENT)) {
        const attributes = readAttributes(match[1] ?? "");
        if (attributes.get("Id") === relationshipId) {
            return attributes.get("Target") ?? null;
        }
    }
    return null;
}

function resolveEntryPath(target: string): string {
    const path = target.startsWith("/") ? target.slice(1) : `xl/${target}`;
    const segments: string[] = [];
    for (const segment of path.split("/")) {
        if (segment === "" || segment === ".") {
            continue;
        }
        if (segment === "..") {
            segments.pop();
            continue;
        }
        segments.push(segment);
    }
    return segments.join("/");
}

function readEntries(bytes: Uint8Array): Record<string, Uint8Array> | "damaged" | "tooLarge" {
    let total = 0;
    let tooLarge = false;
    try {
        const entries = unzipSync(bytes, {
            filter: (file) => {
                total += file.originalSize;
                if (total > MAX_UNCOMPRESSED_BYTES) {
                    tooLarge = true;
                    return false;
                }
                return NEEDED_ENTRY.test(file.name);
            },
        });
        return tooLarge ? "tooLarge" : entries;
    } catch {
        return "damaged";
    }
}

export function readFirstXlsxSheet(bytes: Uint8Array): XlsxReadResult {
    if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
        return { ok: false, reason: "notXlsx" };
    }

    const entries = readEntries(bytes);
    if (entries === "damaged" || entries === "tooLarge") {
        return { ok: false, reason: entries };
    }

    const workbookBytes = entries[WORKBOOK_PATH];
    if (workbookBytes == null) {
        return { ok: false, reason: "notXlsx" };
    }

    const reference = firstSheetReference(strFromU8(workbookBytes));
    if (reference === "damaged") {
        return { ok: false, reason: "damaged" };
    }

    let name = "Sheet1";
    let sheetPath = FALLBACK_SHEET_PATH;
    if (reference != null) {
        const relsBytes = entries[WORKBOOK_RELS_PATH];
        if (relsBytes == null) {
            return { ok: false, reason: "damaged" };
        }
        const { name: referenceName, relationshipId } = reference;
        const target = relationshipTarget(strFromU8(relsBytes), relationshipId);
        if (target == null) {
            return { ok: false, reason: "damaged" };
        }
        name = referenceName;
        sheetPath = resolveEntryPath(target);
    }

    const sheetBytes = entries[sheetPath];
    if (sheetBytes == null) {
        return { ok: false, reason: "damaged" };
    }

    const sharedBytes = entries[SHARED_STRINGS_PATH];
    const parsed = parseRows(strFromU8(sheetBytes), sharedBytes == null ? null : strFromU8(sharedBytes));
    if (parsed == null) {
        return { ok: false, reason: "damaged" };
    }

    return { ok: true, sheet: { name, numericRows: parsed.numericRows, rows: parsed.rows } };
}

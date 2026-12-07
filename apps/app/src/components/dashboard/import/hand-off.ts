import type { ImportSource } from "./store";

export interface HandOff {
    file: File;
    /** Notion tables arrive as a CSV the flow reads like any other, but history should still say Notion. */
    source: "file" | "notion";
}

export type ImportRoute =
    | "/import/file"
    | "/import/money-manager"
    | "/import/tu-caja"
    | "/import/bluecoins"
    | "/import/money-pro";

let waiting: HandOff | null = null;

/** A file dropped on the Import home rides to the flow that reads it; a File can't travel in a URL. */
export function handOff(file: File, source: HandOff["source"] = "file") {
    waiting = { file, source };
}

export function takeHandOff(): HandOff | null {
    const taken = waiting;
    waiting = null;
    return taken;
}

const MM_BACKUP = /\.mmbackup$/i;
const PDF = /\.pdf$/i;
// Tu Caja is the only xlsx source; its reader says so when a sheet is something else.
const XLSX = /\.xlsx$/i;
// Bluecoins' backup is a plain SQLite database, so only the extension can route it.
const BLUECOINS = /\.fydb$/i;
// Money Pro reports share the .pdf extension with bank statements, so the name or the selected source tells them apart.
const MONEY_PRO = /^Money Pro\b.*\.pdf$/i;

export function routeOf(file: File, source: ImportSource | null = null): ImportRoute {
    if (MM_BACKUP.test(file.name)) {
        return "/import/money-manager";
    }
    if (BLUECOINS.test(file.name)) {
        return "/import/bluecoins";
    }
    if (MONEY_PRO.test(file.name) || (source === "moneyPro" && kindOf(file) === "pdf")) {
        return "/import/money-pro";
    }
    return XLSX.test(file.name) ? "/import/tu-caja" : "/import/file";
}

export const kindOf = (file: File): "csv" | "pdf" =>
    file.type === "application/pdf" || PDF.test(file.name) ? "pdf" : "csv";

/** Reads without taking, for a render that may run twice before the read starts. */
export const peekHandOff = () => waiting;

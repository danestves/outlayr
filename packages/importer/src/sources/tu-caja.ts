import { detectDecimalSeparator, parseCsvAmount, parseCsvType } from "@outlayr/money/csv-read";
import type { DecimalSeparator } from "@outlayr/money/csv-read";
import { foldText } from "@outlayr/money/merchant-key";

import type {
    AccountTarget,
    SourceAccount,
    ImportAnalysis,
    SourceCategory,
    ImportChoices,
    SourceEntry,
    ImportSnapshot,
} from "../types";
import { readFirstXlsxSheet } from "../xlsx-read";

export interface TuCajaReading {
    snapshot: ImportSnapshot;
    /** Account uid -> guessed ISO currency, null when the name says nothing. */
    currencyGuesses: Record<string, string | null>;
}

export type TuCajaReadError = { kind: "notExport" } | { kind: "damaged" };

export type TuCajaReadResult = { ok: true; reading: TuCajaReading } | { ok: false; error: TuCajaReadError };

const REQUIRED_HEADERS = ["monto", "fecha", "tipo", "cuenta", "categoria"] as const;

const COMPLETED_STATES = new Set(["completed", "completado", "completada"]);

type Direction = "expense" | "income";

const CURRENCY_WORDS: readonly (readonly [string, readonly string[]])[] = [
    ["USDT", ["usdt", "binance"]],
    ["USDC", ["usdc"]],
    [
        "USD",
        [
            "payoneer",
            "zelle",
            "paypal",
            "usd",
            "dolar",
            "dolares",
            "divisas",
            "zinli",
            "wally",
            "airtm",
            "wise",
            "bofa",
            "chase",
            "mercury",
        ],
    ],
    [
        "VES",
        [
            "banesco",
            "mercantil",
            "provincial",
            "bdv",
            "venezuela",
            "bnc",
            "bancamiga",
            "bicentenario",
            "bancaribe",
            "exterior",
            "tesoro",
            "banplus",
            "sofitasa",
            "bfc",
            "plaza",
            "caroni",
            "pago movil",
            "pagomovil",
            "bs",
            "bolivares",
            "ves",
        ],
    ],
    ["EUR", ["eur", "euro", "euros"]],
    ["COP", ["cop", "bancolombia", "nequi", "daviplata", "davivienda", "pesos"]],
];

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/u;
const DAY_FIRST = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/u;
const NUMERIC_TEXT = /^\d+(\.\d+)?$/u;

const MILLISECONDS_PER_DAY = 86_400_000;
const NOON_UTC_MS = 12 * 60 * 60 * 1000;
// Excel's 1900 date system counts its fake 1900-02-29 as serial 60, so the epoch shifts after it.
const EXCEL_OFFSET_BEFORE_FAKE_LEAP = 25_568;
const EXCEL_OFFSET_AFTER_FAKE_LEAP = 25_569;
// Excel's last calendar day, 9999-12-31, is serial 2958465; anything past it names no real day.
const MAX_EXCEL_SERIAL = 2_958_465;

/** Whole-word or whole-phrase match, so "Efectivo" guesses nothing and "Zelle Banesco" stays ambiguous. */
export function guessTuCajaCurrency(accountTitle: string): string | null {
    const padded = ` ${foldText(accountTitle)} `;
    const matched = new Set<string>();
    for (const [currency, words] of CURRENCY_WORDS) {
        if (words.some((word) => padded.includes(` ${word} `))) {
            matched.add(currency);
        }
    }
    const [only] = matched;
    return matched.size === 1 ? (only ?? null) : null;
}

function cell(row: readonly string[], index: number | undefined): string {
    return index == null ? "" : (row[index] ?? "");
}

function readAmount(raw: string, separator: DecimalSeparator, numeric: boolean): number | null {
    const trimmed = raw.trim();
    if (trimmed === "") {
        return null;
    }
    // A numeric cell's XML value is always dot-decimal, so the locale only decides text cells.
    const value = numeric ? Number(trimmed) : parseCsvAmount(trimmed, separator);
    if (value == null || !Number.isFinite(value)) {
        return null;
    }
    const rounded = Math.round(Math.abs(value) * 100) / 100;
    return rounded === 0 ? null : rounded;
}

function isoDay(year: number, month: number, day: number): string | null {
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
        return null;
    }
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function serialDay(serial: number): string | null {
    const whole = Math.floor(serial);
    // Serial 60 is Excel's nonexistent 1900-02-29.
    if (whole <= 0 || whole === 60 || whole > MAX_EXCEL_SERIAL) {
        return null;
    }
    const offset = whole < 60 ? EXCEL_OFFSET_BEFORE_FAKE_LEAP : EXCEL_OFFSET_AFTER_FAKE_LEAP;
    const date = new Date((whole - offset) * MILLISECONDS_PER_DAY);
    return isoDay(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

function readDay(raw: string): string | null {
    const trimmed = raw.trim();
    if (trimmed === "") {
        return null;
    }

    const iso = ISO_DAY.exec(trimmed);
    if (iso != null) {
        return isoDay(Number(iso[1]), Number(iso[2]), Number(iso[3]));
    }

    const dayFirst = DAY_FIRST.exec(trimmed);
    if (dayFirst != null) {
        return isoDay(Number(dayFirst[3]), Number(dayFirst[2]), Number(dayFirst[1]));
    }

    return NUMERIC_TEXT.test(trimmed) ? serialDay(Number(trimmed)) : null;
}

function createdAtFor(day: string, rowIndex: number): number {
    const [year, month, date] = day.split("-").map(Number);
    return Date.UTC(year ?? 1970, (month ?? 1) - 1, date ?? 1) + NOON_UTC_MS - rowIndex;
}

function readAccounts(
    accounts: SourceAccount[],
    accountByTitle: Map<string, SourceAccount>,
    currencyGuesses: Record<string, string | null>,
    title: string,
    fallbackCurrency: string
): SourceAccount {
    const known = accountByTitle.get(title);
    if (known != null) {
        return known;
    }
    const uid = `tucaja:account:${accounts.length}`;
    const guess = guessTuCajaCurrency(title);
    const account: SourceAccount = {
        currency: guess ?? fallbackCurrency,
        hidden: false,
        mmColor: null,
        mmIcon: null,
        position: accounts.length,
        removed: false,
        storedBalance: null,
        title,
        uid,
    };
    accounts.push(account);
    accountByTitle.set(title, account);
    currencyGuesses[uid] = guess;
    return account;
}

function readCategories(
    categories: SourceCategory[],
    categoryByKey: Map<string, SourceCategory>,
    counts: Record<Direction, number>,
    title: string,
    income: boolean,
    direction: Direction
): SourceCategory {
    const normalized = foldText(title);
    const key = `${direction}:${normalized}`;
    const known = categoryByKey.get(key);
    if (known != null) {
        return known;
    }
    const uid = `tucaja:category:${direction}:${counts[direction]}`;
    counts[direction] += 1;
    const category: SourceCategory = {
        income,
        limit: null,
        mmColor: null,
        mmIcon: null,
        parentUid: null,
        position: categories.length,
        removed: false,
        title,
        uid,
    };
    categories.push(category);
    categoryByKey.set(key, category);
    return category;
}

export function readTuCajaExport(bytes: Uint8Array, fallbackCurrency: string): TuCajaReadResult {
    const read = readFirstXlsxSheet(bytes);
    if (!read.ok) {
        return { error: { kind: read.reason === "notXlsx" ? "notExport" : "damaged" }, ok: false };
    }

    const [header, ...rows] = read.sheet.rows;
    const numericRows = read.sheet.numericRows.slice(1);
    if (header == null) {
        return { error: { kind: "notExport" }, ok: false };
    }

    const columns = new Map<string, number>();
    for (const [index, title] of header.entries()) {
        const key = foldText(title);
        if (!columns.has(key)) {
            columns.set(key, index);
        }
    }
    if (REQUIRED_HEADERS.some((name) => !columns.has(name))) {
        return { error: { kind: "notExport" }, ok: false };
    }

    const amountColumn = columns.get("monto");
    const dateColumn = columns.get("fecha");
    const typeColumn = columns.get("tipo");
    const accountColumn = columns.get("cuenta");
    const categoryColumn = columns.get("categoria");
    const noteColumn = columns.get("nombre");
    const stateColumn = columns.get("estado");

    // Numeric cells are dot-decimal whatever the locale, so only text cells can tell the separator.
    const separator = detectDecimalSeparator(
        rows
            .filter((_, index) => amountColumn == null || numericRows[index]?.[amountColumn] !== true)
            .map((row) => cell(row, amountColumn))
    );
    const accounts: SourceAccount[] = [];
    const accountByTitle = new Map<string, SourceAccount>();
    const currencyGuesses: Record<string, string | null> = {};
    const categories: SourceCategory[] = [];
    const categoryByKey = new Map<string, SourceCategory>();
    const categoryCounts: Record<Direction, number> = { expense: 0, income: 0 };
    const entries: SourceEntry[] = [];
    let unreadRowCount = 0;

    for (const [rowIndex, row] of rows.entries()) {
        const state = foldText(cell(row, stateColumn));
        if (state !== "" && !COMPLETED_STATES.has(state)) {
            unreadRowCount += 1;
            continue;
        }

        const income = parseCsvType(cell(row, typeColumn));
        if (income == null) {
            unreadRowCount += 1;
            continue;
        }

        const numericAmount = amountColumn != null && numericRows[rowIndex]?.[amountColumn] === true;
        const amount = readAmount(cell(row, amountColumn), separator, numericAmount);
        if (amount == null) {
            unreadRowCount += 1;
            continue;
        }

        const day = readDay(cell(row, dateColumn));
        if (day == null) {
            unreadRowCount += 1;
            continue;
        }

        const accountTitle = cell(row, accountColumn).trim();
        const account =
            accountTitle === ""
                ? null
                : readAccounts(accounts, accountByTitle, currencyGuesses, accountTitle, fallbackCurrency);

        const categoryTitle = cell(row, categoryColumn).trim();
        const direction: Direction = income ? "income" : "expense";
        const category =
            categoryTitle === ""
                ? null
                : readCategories(categories, categoryByKey, categoryCounts, categoryTitle, income, direction);

        const writtenNote = cell(row, noteColumn).trim();
        const note = writtenNote !== "" && foldText(writtenNote) === foldText(categoryTitle) ? "" : writtenNote;

        entries.push({
            accountAmount: amount,
            accountUid: account?.uid ?? null,
            amount,
            categoryUid: category?.uid ?? null,
            createdAt: createdAtFor(day, rowIndex),
            currency: account?.currency ?? fallbackCurrency,
            day,
            defaultAmount: null,
            income,
            note,
            uid: `tucaja:entry:${rowIndex}`,
        });
    }

    return {
        ok: true,
        reading: {
            currencyGuesses,
            snapshot: {
                accounts,
                categories,
                defaultCurrency: fallbackCurrency,
                entries,
                reminderCount: 0,
                removedEntryCount: 0,
                transfers: [],
                unreadRowCount,
                version: 1,
            },
        },
    };
}

/** Accounts merged into `uid` get their own back once it is left out or moves to another currency. */
export function withAccountTarget(
    accounts: ImportChoices["accounts"],
    uid: string,
    target: AccountTarget,
    currency: string | null,
    analysis: ImportAnalysis
): ImportChoices["accounts"] {
    const next = { ...accounts, [uid]: target };
    const before = analysis.accounts.find((account) => account.uid === uid)?.currency;
    if (target.kind !== "skip" && (currency === null || currency === before)) {
        return next;
    }
    for (const [other, current] of Object.entries(next)) {
        if (current.kind === "merge" && current.intoUid === uid) {
            const view = analysis.accounts.find((account) => account.uid === other);
            next[other] = { accountKind: view?.suggestedKind ?? "asset", kind: "new" };
        }
    }
    return next;
}

/** Rewrites one account and its entries to a currency the user picked. */
export function withAccountCurrency(snapshot: ImportSnapshot, accountUid: string, currency: string): ImportSnapshot {
    return {
        ...snapshot,
        accounts: snapshot.accounts.map((account) => (account.uid === accountUid ? { ...account, currency } : account)),
        entries: snapshot.entries.map((entry) => (entry.accountUid === accountUid ? { ...entry, currency } : entry)),
    };
}

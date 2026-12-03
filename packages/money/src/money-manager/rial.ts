import type { DecimalSeparator } from "../csv-read";
import { detectDecimalSeparator, parseCsv, parseCsvAmount, parseCsvDate, parseCsvType } from "../csv-read";
import { localDay } from "./analysis";
import { normalizeLabel } from "./matching";
import type { MmAccount, MmCategory, MmEntry, MmSnapshot } from "./types";

export interface RialReadError {
    kind: "notExport";
}

export type RialReading = { ok: true; snapshot: MmSnapshot } | { ok: false; error: RialReadError };

type Currency = "VES" | "USD";

type Column =
    | "date"
    | "time"
    | "type"
    | "category"
    | "subcategory"
    | "description"
    | "account"
    | "amountBs"
    | "amountUsd"
    | "shareBs"
    | "shareUsd"
    | "rate"
    | "currency";

const COLUMN_BY_HEADER = new Map<string, Column>(
    Object.entries({
        categoria: "category",
        cuenta: "account",
        descripcion: "description",
        fecha: "date",
        hora: "time",
        moneda: "currency",
        "monto bs": "amountBs",
        "monto usd": "amountUsd",
        subcategoria: "subcategory",
        tasa: "rate",
        tipo: "type",
        "tu parte bs": "shareBs",
        "tu parte usd": "shareUsd",
    } satisfies Record<string, Column>)
);

const REQUIRED: readonly Column[] = ["date", "type", "category", "account", "currency"];
const FOOTER_LABEL = /^(total|balance|saldo)/;
// Rial books USDT in the USD columns; Outlayr has no USDT asset, so a USDT balance is imported as USD.
const CURRENCY_BY_CODE = new Map<string, Currency>([
    ["USD", "USD"],
    ["USDT", "USD"],
    ["VES", "VES"],
]);

interface Movement {
    index: number;
    income: boolean;
    day: string;
    createdAt: number;
    category: string;
    subcategory: string;
    note: string;
    account: string;
    currency: Currency;
    amount: number;
    amountBs: number | null;
    amountUsd: number | null;
    shareBs: number | null;
    shareUsd: number | null;
    rate: number | null;
}

function notExport(): RialReading {
    return { error: { kind: "notExport" }, ok: false };
}

function columnsOf(header: readonly string[]): Map<Column, number> {
    const columns = new Map<Column, number>();
    for (const [index, raw] of header.entries()) {
        const column = COLUMN_BY_HEADER.get(normalizeLabel(raw));
        if (column != null && !columns.has(column)) {
            columns.set(column, index);
        }
    }
    return columns;
}

function cell(row: readonly string[], columns: ReadonlyMap<Column, number>, column: Column): string {
    const index = columns.get(column);
    return index == null ? "" : (row[index] ?? "").trim();
}

function numberIn(value: string, separator: DecimalSeparator): number | null {
    return value === "" ? null : parseCsvAmount(value, separator);
}

function timeOf(value: string): { hours: number; minutes: number } {
    const match = /^(\d{1,2}):(\d{2})/.exec(value);
    const hours = Number(match?.[1] ?? 0);
    const minutes = Number(match?.[2] ?? 0);
    return hours < 24 && minutes < 60 ? { hours, minutes } : { hours: 0, minutes: 0 };
}

function amountCells(row: readonly string[], columns: ReadonlyMap<Column, number>): string[] {
    return (["amountBs", "amountUsd", "shareBs", "shareUsd", "rate"] as const).map((column) =>
        cell(row, columns, column)
    );
}

function readMovements(rows: readonly string[][], columns: ReadonlyMap<Column, number>) {
    const separator = detectDecimalSeparator(rows.flatMap((row) => amountCells(row, columns)));
    const movements: Movement[] = [];
    let unreadRowCount = 0;

    for (const [offset, row] of rows.entries()) {
        const dateText = cell(row, columns, "date");
        if (FOOTER_LABEL.test(normalizeLabel(dateText))) {
            continue;
        }
        const indexed = offset + 1;
        const income = parseCsvType(cell(row, columns, "type"));
        const currency = CURRENCY_BY_CODE.get(cell(row, columns, "currency").toUpperCase()) ?? null;
        const date = parseCsvDate(dateText, "yyyy-MM-dd");
        const amountBs = numberIn(cell(row, columns, "amountBs"), separator);
        const amountUsd = numberIn(cell(row, columns, "amountUsd"), separator);
        const shareBs = numberIn(cell(row, columns, "shareBs"), separator);
        const shareUsd = numberIn(cell(row, columns, "shareUsd"), separator);
        const rate = numberIn(cell(row, columns, "rate"), separator);
        const shares = { rate: rate != null && rate > 0 ? rate : null, shareBs, shareUsd };
        let ownAmount: number | null = null;
        if (currency != null) {
            ownAmount = isShared(shares)
                ? shareAmount(shares, currency)
                : grossAmount({ amountBs, amountUsd, rate: shares.rate }, currency);
        }

        if (income == null || currency == null || date == null || ownAmount == null || ownAmount === 0) {
            unreadRowCount += 1;
            continue;
        }

        const { hours, minutes } = timeOf(cell(row, columns, "time"));
        const createdAt = new Date(date.getFullYear(), date.getMonth(), date.getDate(), hours, minutes).getTime();
        movements.push({
            account: cell(row, columns, "account"),
            amount: Math.abs(ownAmount),
            amountBs,
            amountUsd,
            category: cell(row, columns, "category"),
            createdAt,
            currency,
            day: localDay(createdAt),
            index: indexed,
            income,
            note: cell(row, columns, "description"),
            rate: shares.rate,
            shareBs,
            shareUsd,
            subcategory: cell(row, columns, "subcategory"),
        });
    }

    return { movements, unreadRowCount };
}

function slug(raw: string): string {
    const folded = normalizeLabel(raw).replaceAll(" ", "-");
    return folded === "" ? "unknown" : folded;
}

function uniqueUid(base: string, used: Set<string>): string {
    let uid = base;
    let suffix = 2;
    while (used.has(uid)) {
        uid = `${base}-${suffix}`;
        suffix += 1;
    }
    used.add(uid);
    return uid;
}

function buildAccounts(movements: readonly Movement[]) {
    const counts = new Map<string, Map<Currency, number>>();
    for (const movement of movements) {
        if (movement.account === "") {
            continue;
        }
        const tally = counts.get(movement.account) ?? new Map<Currency, number>();
        tally.set(movement.currency, (tally.get(movement.currency) ?? 0) + 1);
        counts.set(movement.account, tally);
    }
    const used = new Set<string>();
    const accounts: MmAccount[] = [];
    const byName = new Map<string, MmAccount>();
    for (const [name, tally] of counts) {
        let currency: Currency = "USD";
        let leading = 0;
        for (const [candidate, count] of tally) {
            if (count > leading) {
                currency = candidate;
                leading = count;
            }
        }
        const account = {
            currency,
            hidden: false,
            mmColor: null,
            mmIcon: null,
            position: accounts.length,
            removed: false,
            storedBalance: null,
            title: name,
            uid: uniqueUid(`rial:account:${slug(name)}`, used),
        } satisfies MmAccount;
        accounts.push(account);
        byName.set(name, account);
    }
    return { accounts, byName };
}

// A shared row's own money lives in the "Tu parte" columns; the gross Monto columns belong to the whole bill.
function isShared(movement: Pick<Movement, "shareBs" | "shareUsd">): boolean {
    return movement.shareBs != null || movement.shareUsd != null;
}

/** The share in `currency`, converting with Tasa when only the other side's share is filled. */
function shareAmount(movement: Pick<Movement, "shareBs" | "shareUsd" | "rate">, currency: Currency): number | null {
    const stated = currency === "VES" ? movement.shareBs : movement.shareUsd;
    if (stated != null) {
        return Math.abs(stated);
    }
    if (movement.rate == null) {
        return null;
    }
    const other = currency === "VES" ? movement.shareUsd : movement.shareBs;
    if (other == null) {
        return null;
    }
    return Math.abs(currency === "VES" ? other * movement.rate : other / movement.rate);
}

/** The row's own gross in `currency`, converting the other column with Tasa when its own is empty. */
function grossAmount(amounts: Pick<Movement, "amountBs" | "amountUsd" | "rate">, currency: Currency): number | null {
    const stated = currency === "VES" ? amounts.amountBs : amounts.amountUsd;
    if (stated != null) {
        return stated;
    }
    if (amounts.rate == null) {
        return null;
    }
    const other = currency === "VES" ? amounts.amountUsd : amounts.amountBs;
    if (other == null) {
        return null;
    }
    return currency === "VES" ? other * amounts.rate : other / amounts.rate;
}

function usdAmount(movement: Movement): number | null {
    if (isShared(movement)) {
        return shareAmount(movement, "USD");
    }
    const stated = movement.amountUsd;
    if (stated != null) {
        return Math.abs(stated);
    }
    if (movement.currency === "USD") {
        return movement.amount;
    }
    return movement.rate == null ? null : movement.amount / movement.rate;
}

function accountAmount(movement: Movement, accountCurrency: string | undefined): number | null {
    if (accountCurrency == null || accountCurrency === movement.currency) {
        return null;
    }
    if (isShared(movement)) {
        return shareAmount(movement, accountCurrency === "VES" ? "VES" : "USD");
    }
    if (accountCurrency === "VES") {
        const stated = movement.amountBs;
        if (stated != null) {
            return Math.abs(stated);
        }
        return movement.rate == null ? null : movement.amount * movement.rate;
    }
    const stated = movement.amountUsd;
    if (stated != null) {
        return Math.abs(stated);
    }
    return movement.rate == null ? null : movement.amount / movement.rate;
}

function buildEntries(movements: readonly Movement[], byName: ReadonlyMap<string, MmAccount>) {
    const categories: MmCategory[] = [];
    const byKey = new Map<string, MmCategory>();
    const used = new Set<string>();

    const ensureCategory = (income: boolean, title: string, parent: MmCategory | null): MmCategory => {
        const key = `${parent?.uid ?? (income ? "in" : "out")}|${normalizeLabel(title)}`;
        const existing = byKey.get(key);
        if (existing != null) {
            return existing;
        }
        const category = {
            income,
            limit: null,
            mmColor: null,
            mmIcon: null,
            parentUid: parent?.uid ?? null,
            position: categories.length,
            removed: false,
            title: title.trim(),
            uid: uniqueUid(`rial:category:${income ? "in" : "out"}:${slug(title)}`, used),
        } satisfies MmCategory;
        byKey.set(key, category);
        categories.push(category);
        return category;
    };

    const entries: MmEntry[] = [];
    for (const movement of movements) {
        const account = movement.account === "" ? undefined : byName.get(movement.account);
        let categoryUid: string | null = null;
        if (movement.category !== "") {
            const parent = ensureCategory(movement.income, movement.category, null);
            categoryUid = parent.uid;
            if (movement.subcategory !== "") {
                categoryUid = ensureCategory(movement.income, movement.subcategory, parent).uid;
            }
        }
        entries.push({
            accountAmount: accountAmount(movement, account?.currency),
            accountUid: account?.uid ?? null,
            amount: movement.amount,
            categoryUid,
            createdAt: movement.createdAt,
            currency: movement.currency,
            day: movement.day,
            defaultAmount: usdAmount(movement),
            income: movement.income,
            note: movement.note,
            uid: `rial:${movement.index}`,
        });
    }
    return { categories, entries };
}

export function readRialExport(text: string): RialReading {
    const [header, ...rows] = parseCsv(text);
    if (header == null) {
        return notExport();
    }
    const columns = columnsOf(header);
    const hasAmount = columns.has("amountBs") || columns.has("amountUsd");
    if (!hasAmount || REQUIRED.some((column) => !columns.has(column))) {
        return notExport();
    }

    const { movements, unreadRowCount } = readMovements(rows, columns);
    if (movements.length === 0) {
        return notExport();
    }

    const { accounts, byName } = buildAccounts(movements);
    const { categories, entries } = buildEntries(movements, byName);
    return {
        ok: true,
        snapshot: {
            accounts,
            categories,
            defaultCurrency: "USD",
            entries,
            reminderCount: 0,
            removedEntryCount: 0,
            transfers: [],
            unreadRowCount,
            version: 0,
        },
    };
}

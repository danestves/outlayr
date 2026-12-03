import type { DecimalSeparator } from "@outlayr/money/csv-read";
import { detectDecimalSeparator, parseCsv, parseCsvAmount, parseCsvDate, parseCsvType } from "@outlayr/money/csv-read";

import { localDay } from "../analysis";
import { normalizeLabel } from "../matching";
import type { SourceAccount, SourceCategory, SourceEntry, ImportSnapshot, SourceTransfer } from "../types";

export interface RialReadError {
    kind: "notExport";
}

export type RialReading = { ok: true; snapshot: ImportSnapshot } | { ok: false; error: RialReadError };

type Currency = "VES" | "USD";

type Direction = "out" | "in" | null;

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
    ["BS", "VES"],
    ["BS.", "VES"],
    ["BSD", "VES"],
    ["BSS", "VES"],
    ["USD", "USD"],
    ["USDT", "USD"],
    ["VEF", "VES"],
    ["VES", "VES"],
]);

const OUT_WORDS = ["enviad", "salida", "saliente", "egreso"] as const;
const IN_WORDS = ["recibid", "entrada", "entrante", "ingreso"] as const;

interface Row {
    index: number;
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

interface Movement extends Row {
    income: boolean;
}

interface TransferRow extends Row {
    direction: Direction;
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

function currencyOf(raw: string): Currency | null {
    return CURRENCY_BY_CODE.get(raw.toUpperCase()) ?? null;
}

function sideOf(bs: number | null, usd: number | null): Currency | null {
    if ((bs == null) === (usd == null)) {
        return null;
    }
    return bs == null ? "USD" : "VES";
}

/** A missing Moneda is settled by which side of the sheet holds a value, the Monto columns first. */
function inferCurrency(
    amountBs: number | null,
    amountUsd: number | null,
    shareBs: number | null,
    shareUsd: number | null
): Currency | null {
    return sideOf(amountBs, amountUsd) ?? sideOf(shareBs, shareUsd);
}

function isTransferType(label: string): boolean {
    return label.startsWith("transfer") || label.startsWith("traspaso");
}

function directionWords(label: string): Direction {
    if (OUT_WORDS.some((word) => label.includes(word))) {
        return "out";
    }
    if (IN_WORDS.some((word) => label.includes(word))) {
        return "in";
    }
    return null;
}

function readRows(rows: readonly string[][], columns: ReadonlyMap<Column, number>) {
    const separator = detectDecimalSeparator(rows.flatMap((row) => amountCells(row, columns)));
    const movements: Movement[] = [];
    const transfers: TransferRow[] = [];
    let unreadRowCount = 0;

    for (const [offset, row] of rows.entries()) {
        const dateText = cell(row, columns, "date");
        if (FOOTER_LABEL.test(normalizeLabel(dateText))) {
            continue;
        }
        const indexed = offset + 1;
        const typeText = cell(row, columns, "type");
        const label = normalizeLabel(typeText);
        const date = parseCsvDate(dateText, "yyyy-MM-dd");
        const amountBs = numberIn(cell(row, columns, "amountBs"), separator);
        const amountUsd = numberIn(cell(row, columns, "amountUsd"), separator);
        const shareBs = numberIn(cell(row, columns, "shareBs"), separator);
        const shareUsd = numberIn(cell(row, columns, "shareUsd"), separator);
        const rate = numberIn(cell(row, columns, "rate"), separator);
        const shares = { rate: rate != null && rate > 0 ? rate : null, shareBs, shareUsd };
        const currency =
            currencyOf(cell(row, columns, "currency")) ?? inferCurrency(amountBs, amountUsd, shareBs, shareUsd);
        const own =
            currency == null
                ? null
                : ownAmountIn({ amountBs, amountUsd, currency, rate: shares.rate, shareBs, shareUsd }, currency);

        if (date == null || currency == null || own == null || own === 0) {
            unreadRowCount += 1;
            continue;
        }

        const { hours, minutes } = timeOf(cell(row, columns, "time"));
        const createdAt = new Date(date.getFullYear(), date.getMonth(), date.getDate(), hours, minutes).getTime();
        const base: Row = {
            account: cell(row, columns, "account"),
            amount: Math.abs(own),
            amountBs,
            amountUsd,
            category: cell(row, columns, "category"),
            createdAt,
            currency,
            day: localDay(createdAt),
            index: indexed,
            note: cell(row, columns, "description"),
            rate: shares.rate,
            shareBs,
            shareUsd,
            subcategory: cell(row, columns, "subcategory"),
        };

        const income = parseCsvType(typeText);
        if (income != null) {
            movements.push({ ...base, income });
            continue;
        }
        if (!isTransferType(label)) {
            unreadRowCount += 1;
            continue;
        }
        transfers.push({ ...base, direction: directionWords(label) ?? (own < 0 ? "out" : null) });
    }

    return { movements, transfers, unreadRowCount };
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

function buildAccounts(rows: readonly Pick<Row, "account" | "currency">[]) {
    const counts = new Map<string, Map<Currency, number>>();
    for (const row of rows) {
        if (row.account === "") {
            continue;
        }
        const tally = counts.get(row.account) ?? new Map<Currency, number>();
        tally.set(row.currency, (tally.get(row.currency) ?? 0) + 1);
        counts.set(row.account, tally);
    }
    const used = new Set<string>();
    const accounts: SourceAccount[] = [];
    const byName = new Map<string, SourceAccount>();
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
        } satisfies SourceAccount;
        accounts.push(account);
        byName.set(name, account);
    }
    return { accounts, byName };
}

// A shared row's own money lives in the "Tu parte" columns; the gross Monto columns belong to the whole bill.
function isShared(row: Pick<Row, "shareBs" | "shareUsd">): boolean {
    return row.shareBs != null || row.shareUsd != null;
}

/** The share in `currency`, converting with Tasa when only the other side's share is filled. */
function shareAmount(row: Pick<Row, "shareBs" | "shareUsd" | "rate">, currency: Currency): number | null {
    const stated = currency === "VES" ? row.shareBs : row.shareUsd;
    if (stated != null) {
        return stated;
    }
    const other = currency === "VES" ? row.shareUsd : row.shareBs;
    if (other == null || other === 0) {
        return other;
    }
    if (row.rate == null) {
        return null;
    }
    return currency === "VES" ? other * row.rate : other / row.rate;
}

/** The row's own gross in `currency`, converting the other column with Tasa when its own is empty. */
function grossAmount(row: Pick<Row, "amountBs" | "amountUsd" | "rate">, currency: Currency): number | null {
    const stated = currency === "VES" ? row.amountBs : row.amountUsd;
    if (stated != null) {
        return stated;
    }
    if (row.rate == null) {
        return null;
    }
    const other = currency === "VES" ? row.amountUsd : row.amountBs;
    if (other == null) {
        return null;
    }
    return currency === "VES" ? other * row.rate : other / row.rate;
}

/** The row's own money in `currency`, signed. A zero share with a filled gross means the payer covered it all. */
function ownAmountIn(
    row: Pick<Row, "currency" | "amountBs" | "amountUsd" | "shareBs" | "shareUsd" | "rate">,
    currency: Currency
): number | null {
    if (!isShared(row)) {
        return grossAmount(row, currency);
    }
    const share = shareAmount(row, currency);
    if (share !== 0) {
        return share;
    }
    const gross = grossAmount(row, currency);
    return gross === 0 ? share : gross;
}

function usdAmount(row: Row): number | null {
    const value = ownAmountIn(row, "USD");
    return value == null ? null : Math.abs(value);
}

function accountAmount(row: Row, accountCurrency: string | undefined): number | null {
    if (accountCurrency == null || accountCurrency === row.currency) {
        return null;
    }
    const value = ownAmountIn(row, accountCurrency === "VES" ? "VES" : "USD");
    return value == null ? null : Math.abs(value);
}

function buildEntries(rows: readonly Movement[], byName: ReadonlyMap<string, SourceAccount>) {
    const categories: SourceCategory[] = [];
    const byKey = new Map<string, SourceCategory>();
    const used = new Set<string>();

    const ensureCategory = (income: boolean, title: string, parent: SourceCategory | null): SourceCategory => {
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
        } satisfies SourceCategory;
        byKey.set(key, category);
        categories.push(category);
        return category;
    };

    const entries: SourceEntry[] = [];
    for (const row of rows) {
        const account = row.account === "" ? undefined : byName.get(row.account);
        let categoryUid: string | null = null;
        if (row.category !== "") {
            const parent = ensureCategory(row.income, row.category, null);
            categoryUid = parent.uid;
            if (row.subcategory !== "") {
                categoryUid = ensureCategory(row.income, row.subcategory, parent).uid;
            }
        }
        entries.push({
            accountAmount: accountAmount(row, account?.currency),
            accountUid: account?.uid ?? null,
            amount: row.amount,
            categoryUid,
            createdAt: row.createdAt,
            currency: row.currency,
            day: row.day,
            defaultAmount: usdAmount(row),
            income: row.income,
            note: row.note,
            uid: `rial:${row.index}`,
        });
    }
    return { categories, entries };
}

function groupByCreatedAt(rows: readonly TransferRow[]): TransferRow[][] {
    const groups = new Map<number, TransferRow[]>();
    for (const row of rows) {
        const group = groups.get(row.createdAt) ?? [];
        group.push(row);
        groups.set(row.createdAt, group);
    }
    return [...groups.values()];
}

function outOf(left: TransferRow, right: TransferRow): TransferRow | null {
    if (left.direction === "out") {
        return left;
    }
    return right.direction === "out" ? right : null;
}

function inOf(left: TransferRow, right: TransferRow): TransferRow | null {
    if (left.direction === "in") {
        return left;
    }
    return right.direction === "in" ? right : null;
}

/** Both sides known and pointing the same way cannot be one transfer; otherwise the known side leads. */
function resolvePair(left: TransferRow, right: TransferRow): { out: TransferRow; incoming: TransferRow } | null {
    if (left.direction != null && left.direction === right.direction) {
        return null;
    }
    const out = outOf(left, right);
    const incoming = inOf(left, right);
    if (out != null && incoming != null) {
        return out === left ? { incoming: right, out: left } : { incoming: left, out: right };
    }
    if (out != null) {
        return { incoming: out === left ? right : left, out };
    }
    if (incoming != null) {
        return { incoming, out: incoming === left ? right : left };
    }
    return { incoming: right, out: left };
}

function pairTransfers(rows: readonly TransferRow[]) {
    const paired = new Set<number>();
    const pairs: { out: TransferRow; incoming: TransferRow }[] = [];
    for (const group of groupByCreatedAt(rows)) {
        for (let i = 0; i < group.length; i += 1) {
            const left = group[i];
            if (left == null || paired.has(left.index)) {
                continue;
            }
            for (let j = i + 1; j < group.length; j += 1) {
                const right = group[j];
                if (right == null || paired.has(right.index) || right.account === left.account) {
                    continue;
                }
                const resolved = resolvePair(left, right);
                if (resolved == null) {
                    continue;
                }
                paired.add(left.index);
                paired.add(right.index);
                pairs.push(resolved);
                break;
            }
        }
    }
    return { leftover: rows.filter((row) => !paired.has(row.index)), pairs };
}

function makeTransfer(
    out: TransferRow,
    incoming: TransferRow,
    byName: ReadonlyMap<string, SourceAccount>
): SourceTransfer {
    return {
        createdAt: out.createdAt,
        day: out.day,
        fromAccountUid: byName.get(out.account)?.uid ?? null,
        fromAmount: out.amount,
        fromCurrency: out.currency,
        note: out.note === "" ? incoming.note : out.note,
        toAccountUid: byName.get(incoming.account)?.uid ?? null,
        toAmount: incoming.amount,
        toCurrency: incoming.currency,
        uid: `rial:transfer:${out.index}`,
    };
}

function occurrences(words: readonly string[], target: readonly string[]): number[] {
    const starts: number[] = [];
    for (let start = 0; start + target.length <= words.length; start += 1) {
        if (target.every((word, offset) => words[start + offset] === word)) {
            starts.push(start);
        }
    }
    return starts;
}

/** The longest other account named as whole words in the row's text, outside mentions of the row's own account. */
function namedAccount(row: TransferRow, byName: ReadonlyMap<string, SourceAccount>): SourceAccount | null {
    const own = normalizeLabel(row.account).split(" ");
    const fields = [row.note, row.category, row.subcategory]
        .map(normalizeLabel)
        .filter((field) => field !== "")
        .map((field) => field.split(" "));
    const named = (title: readonly string[]) =>
        fields.some((field) => {
            const ownStarts = occurrences(field, own);
            return occurrences(field, title).some(
                (start) => !ownStarts.some((at) => start >= at && start + title.length <= at + own.length)
            );
        });
    let best: { account: SourceAccount; length: number } | null = null;
    for (const [name, account] of byName) {
        const title = normalizeLabel(name);
        if (name === row.account || title === "" || title.length <= (best?.length ?? 0)) {
            continue;
        }
        if (named(title.split(" "))) {
            best = { account, length: title.length };
        }
    }
    return best?.account ?? null;
}

/** A lone transfer row names its other side; the amount there is this row's money in that currency. */
function singleTransfer(
    row: TransferRow,
    other: SourceAccount,
    byName: ReadonlyMap<string, SourceAccount>
): SourceTransfer | null {
    const converted = row.currency === other.currency ? row.amount : accountAmount(row, other.currency);
    if (converted == null || converted <= 0) {
        return null;
    }
    if (row.direction === "in") {
        return {
            createdAt: row.createdAt,
            day: row.day,
            fromAccountUid: other.uid,
            fromAmount: converted,
            fromCurrency: other.currency,
            note: row.note,
            toAccountUid: byName.get(row.account)?.uid ?? null,
            toAmount: row.amount,
            toCurrency: row.currency,
            uid: `rial:transfer:${row.index}`,
        };
    }
    return {
        createdAt: row.createdAt,
        day: row.day,
        fromAccountUid: byName.get(row.account)?.uid ?? null,
        fromAmount: row.amount,
        fromCurrency: row.currency,
        note: row.note,
        toAccountUid: other.uid,
        toAmount: converted,
        toCurrency: other.currency,
        uid: `rial:transfer:${row.index}`,
    };
}

function asMovement({ direction, ...row }: TransferRow): Movement {
    return { ...row, income: direction === "in" };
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

    const { movements, transfers: transferRows, unreadRowCount } = readRows(rows, columns);
    const { accounts, byName } = buildAccounts([...movements, ...transferRows]);
    const { leftover, pairs } = pairTransfers(transferRows);

    const transfers: SourceTransfer[] = pairs.map(({ out, incoming }) => makeTransfer(out, incoming, byName));
    const converted: Movement[] = [];
    for (const row of leftover) {
        const other = namedAccount(row, byName);
        const transfer = other == null ? null : singleTransfer(row, other, byName);
        if (transfer == null) {
            converted.push(asMovement(row));
        } else {
            transfers.push(transfer);
        }
    }

    const entryRows = [...movements, ...converted].sort((left, right) => left.index - right.index);
    const { categories, entries } = buildEntries(entryRows, byName);
    if (entries.length === 0 && transfers.length === 0) {
        return notExport();
    }

    return {
        ok: true,
        snapshot: {
            accounts,
            categories,
            defaultCurrency: "USD",
            entries,
            reminderCount: 0,
            removedEntryCount: 0,
            transfers,
            unreadRowCount,
            version: 0,
        },
    };
}

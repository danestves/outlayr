import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import type { ImportSnapshot, SourceAccount, SourceCategory, SourceEntry, SourceTransfer } from "../types";
import type { SqlAll } from "./money-manager/snapshot";

export { isSqliteFile } from "./sqlite-file";

export type BluecoinsReadError = { kind: "notExport" } | { kind: "damaged" };

export type BluecoinsReading = { ok: true; snapshot: ImportSnapshot } | { ok: false; error: BluecoinsReadError };

const REQUIRED_TABLES = ["ACCOUNTSTABLE", "TRANSACTIONSTABLE"] as const;

const SQL = {
    account: `SELECT accountsTableID, accountName, accountTypeID, accountHidden, accountCurrency,
        accountConversionRateNew FROM ACCOUNTSTABLE`,
    accountType: `SELECT accountTypeTableID, accountingGroupID FROM ACCOUNTTYPETABLE`,
    categoryGroup: `SELECT parentCategoryTableID, parentCategoryName, categoryGroupID FROM PARENTCATEGORYTABLE`,
    category: `SELECT categoryTableID, childCategoryName, parentCategoryID FROM CHILDCATEGORYTABLE`,
    item: `SELECT itemTableID, itemName FROM ITEMTABLE`,
    transaction: `SELECT transactionsTableID, itemID, amount, transactionCurrency, conversionRateNew, date,
        transactionTypeID, categoryID, accountID, notes, accountReference, accountPairID, uidPairID,
        deletedTransaction, reminderTransaction, reminderGroupID FROM TRANSACTIONSTABLE`,
} as const;

// Bluecoins stores major units multiplied by a million and keeps amounts in the backup's default currency.
const UNIT = 1_000_000;
const TRASHED = 5;
const TYPE_NEW_ACCOUNT = 2;
const TYPE_EXPENSE = 3;
const TYPE_INCOME = 4;
const TYPE_TRANSFER = 5;
const GROUP_INCOME = 2;
const GROUP_EXPENSE = 3;
const LIABILITY_GROUP = 2;

const sqliteCell = Schema.Union([Schema.String, Schema.Number, Schema.BigInt, Schema.Null]);
const decodeRow = Schema.decodeUnknownOption(Schema.Record(Schema.String, sqliteCell));
const isNumber = Schema.is(Schema.Number);
const isBigint = Schema.is(Schema.BigInt);
const isString = Schema.is(Schema.String);

type SqliteCell = string | number | bigint | null | undefined;
type Row = Record<string, SqliteCell>;

interface AccountInfo {
    currency: string;
    rate: number | null;
    uid: string;
}

function readTable(all: SqlAll, sql: string): Row[] {
    const rows = all(sql);
    if (!Array.isArray(rows)) {
        throw new TypeError("Bluecoins query did not return rows");
    }
    const decoded: Row[] = [];
    for (const row of rows) {
        const parsed = decodeRow(row);
        if (Option.isNone(parsed)) {
            throw new Error("Bluecoins query returned a row that is not a row");
        }
        decoded.push(parsed.value);
    }
    return decoded;
}

function optionalTable(all: SqlAll, sql: string): Row[] {
    try {
        return readTable(all, sql);
    } catch {
        return [];
    }
}

function text(value: SqliteCell): string {
    if (value == null) {
        return "";
    }
    if (isString(value)) {
        return value;
    }
    return String(value);
}

function numberOrNull(value: SqliteCell): number | null {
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

function code(value: SqliteCell, fallback: string): string {
    const trimmed = text(value).trim().toUpperCase();
    return trimmed === "" ? fallback : trimmed;
}

function ids(rows: readonly Row[], column: string): Row[] {
    return [...rows].sort((left, right) => (numberOrNull(left[column]) ?? 0) - (numberOrNull(right[column]) ?? 0));
}

function notExport(): BluecoinsReading {
    return { error: { kind: "notExport" }, ok: false };
}

function mostCommon(values: readonly string[]): string | null {
    const counts = new Map<string, number>();
    for (const value of values) {
        if (value !== "") {
            counts.set(value, (counts.get(value) ?? 0) + 1);
        }
    }
    let best: string | null = null;
    let leading = 0;
    for (const [value, count] of counts) {
        if (count > leading) {
            best = value;
            leading = count;
        }
    }
    return best;
}

function readDefaultCurrency(all: SqlAll, currencies: readonly string[]): string {
    const [setting] = optionalTable(all, "SELECT defaultSettings FROM SETTINGSTABLE WHERE settingsTableID = 1 LIMIT 1");
    const stated = text(setting?.defaultSettings).trim().toUpperCase();
    return stated === "" ? (mostCommon(currencies) ?? "USD") : stated;
}

function readAccounts(all: SqlAll, defaultCurrency: string) {
    const types = new Map<number, number>();
    for (const row of optionalTable(all, SQL.accountType)) {
        const id = numberOrNull(row.accountTypeTableID);
        const group = numberOrNull(row.accountingGroupID);
        if (id != null && group != null) {
            types.set(id, group);
        }
    }
    const rows = ids(readTable(all, SQL.account), "accountsTableID").filter((row) => {
        const id = numberOrNull(row.accountsTableID) ?? 0;
        const type = numberOrNull(row.accountTypeID) ?? 0;
        return id > 0 && type !== 0;
    });
    const byId = new Map<number, AccountInfo>();
    const source: SourceAccount[] = [];
    for (const [position, row] of rows.entries()) {
        const id = numberOrNull(row.accountsTableID) ?? 0;
        const accountType = numberOrNull(row.accountTypeID);
        const liability = accountType != null && types.get(accountType) === LIABILITY_GROUP;
        const account: AccountInfo = {
            currency: code(row.accountCurrency, defaultCurrency),
            rate: numberOrNull(row.accountConversionRateNew),
            uid: `bluecoins:account:${id}`,
        };
        byId.set(id, account);
        source.push({
            currency: account.currency,
            hidden: numberOrNull(row.accountHidden) === 1,
            mmColor: null,
            // Bluecoins keeps no account icons; a liability group still tells the kind guess it is a card.
            mmIcon: liability ? "credit_card" : null,
            position,
            removed: false,
            storedBalance: 0,
            title: text(row.accountName).trim(),
            uid: account.uid,
        });
    }
    return { byId, source };
}

// Bluecoins seeds its system categories at ids 2-5, named in parentheses in every language, e.g. "(No category)".
const SYSTEM_CATEGORY = /^\(.*\)$/u;
const LAST_SYSTEM_CATEGORY_ID = 5;

function isSystemCategory(id: number | null, title: string): boolean {
    return id != null && id <= LAST_SYSTEM_CATEGORY_ID && SYSTEM_CATEGORY.test(title);
}

function readCategories(all: SqlAll) {
    const parents = new Map<number, SourceCategory>();
    const categories: SourceCategory[] = [];
    for (const row of ids(readTable(all, SQL.categoryGroup), "parentCategoryTableID")) {
        const group = numberOrNull(row.categoryGroupID);
        const title = text(row.parentCategoryName).trim();
        if (
            (group !== GROUP_INCOME && group !== GROUP_EXPENSE) ||
            isSystemCategory(numberOrNull(row.parentCategoryTableID), title)
        ) {
            continue;
        }
        const id = numberOrNull(row.parentCategoryTableID) ?? 0;
        const category: SourceCategory = {
            income: group === GROUP_INCOME,
            limit: null,
            mmColor: null,
            mmIcon: null,
            parentUid: null,
            position: categories.length,
            removed: false,
            title,
            uid: `bluecoins:parent:${id}`,
        };
        parents.set(id, category);
        categories.push(category);
    }
    const children = new Map<number, string>();
    for (const row of ids(readTable(all, SQL.category), "categoryTableID")) {
        const parentId = numberOrNull(row.parentCategoryID);
        const parent = parentId == null ? undefined : parents.get(parentId);
        if (parent == null) {
            continue;
        }
        const id = numberOrNull(row.categoryTableID) ?? 0;
        const title = text(row.childCategoryName).trim();
        if (isSystemCategory(id, title)) {
            continue;
        }
        const uid = `bluecoins:category:${id}`;
        children.set(id, uid);
        categories.push({
            income: parent.income,
            limit: null,
            mmColor: null,
            mmIcon: null,
            parentUid: parent.uid,
            position: categories.length,
            removed: false,
            title,
            uid,
        });
    }
    return { categories, children };
}

function readItems(all: SqlAll): Map<number, string> {
    const items = new Map<number, string>();
    for (const row of optionalTable(all, SQL.item)) {
        const id = numberOrNull(row.itemTableID);
        const name = text(row.itemName).trim();
        if (id != null && name !== "") {
            items.set(id, name);
        }
    }
    return items;
}

function noteOf(itemId: SqliteCell, notes: SqliteCell, items: ReadonlyMap<number, string>): string {
    const item = numberOrNull(itemId);
    const title = item == null ? "" : (items.get(item) ?? "");
    const body = text(notes).trim();
    if (title === "") {
        return body;
    }
    return body === "" ? title : `${title}\n${body}`;
}

function dayOf(value: SqliteCell): string {
    return /^(\d{4}-\d{2}-\d{2})/.exec(text(value).trim())?.[1] ?? "";
}

/** Bluecoins writes local text, so the date is parsed in the reader's own time zone. */
function createdAtOf(value: SqliteCell, id: number): number {
    const match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(text(value).trim());
    if (match == null) {
        return 0;
    }
    const [, year, month, day, hours, minutes, seconds] = match;
    const epoch = new Date(
        Number(year),
        Number(month) - 1,
        Number(day),
        Number(hours),
        Number(minutes),
        Number(seconds ?? 0)
    ).getTime();
    // Ids break ties inside one second without moving an entry across its day for any normal backup.
    return epoch + (id % 1000);
}

function accountSigned(
    defaultSigned: number,
    signed: number,
    currency: string,
    account: AccountInfo | undefined,
    defaultCurrency: string
): number | null {
    if (account == null) {
        return null;
    }
    if (currency === account.currency) {
        return signed;
    }
    if (account.currency === defaultCurrency) {
        return defaultSigned;
    }
    if (account.rate == null || account.rate === 0) {
        return null;
    }
    return defaultSigned * account.rate;
}

/** A missing rate is fine when the transaction already uses the default currency, and unreadable otherwise. */
function signedIn(
    defaultSigned: number,
    currency: string,
    rate: number | null,
    defaultCurrency: string
): number | null {
    if (currency === defaultCurrency) {
        return defaultSigned;
    }
    return rate == null || rate === 0 ? null : defaultSigned * rate;
}

interface TransferLeg {
    accountUid: string | null;
    createdAt: number;
    currency: string;
    day: string;
    id: number;
    note: string;
    out: boolean;
    signed: number;
    uidPair: number | null;
}

interface EntryInput {
    account: AccountInfo | undefined;
    accountAmount: number | null;
    categoryId: number | null;
    children: ReadonlyMap<number, string>;
    createdAt: number;
    currency: string;
    day: string;
    defaultSigned: number;
    id: number;
    incomeByUid: ReadonlyMap<string, boolean>;
    note: string;
    signed: number;
    type: number | null;
}

function readEntry(input: EntryInput): SourceEntry {
    const income = input.signed === 0 ? input.type === TYPE_INCOME : input.signed > 0;
    const resolved = input.categoryId == null ? null : (input.children.get(input.categoryId) ?? null);
    return {
        accountAmount: input.accountAmount == null ? null : Math.abs(input.accountAmount),
        accountUid: input.account?.uid ?? null,
        amount: Math.abs(input.signed),
        categoryUid: resolved != null && input.incomeByUid.get(resolved) === income ? resolved : null,
        createdAt: input.createdAt,
        currency: input.currency,
        day: input.day,
        defaultAmount: Math.abs(input.defaultSigned),
        income,
        note: input.note,
        uid: `bluecoins:tx:${input.id}`,
    };
}

function readLeg(input: {
    account: AccountInfo | undefined;
    accountAmount: number | null;
    createdAt: number;
    currency: string;
    day: string;
    id: number;
    note: string;
    signed: number;
    uidPair: number | null;
}): TransferLeg {
    const { account, accountAmount } = input;
    const booked = account != null && accountAmount != null;
    const signed = booked ? accountAmount : input.signed;
    return {
        accountUid: account?.uid ?? null,
        createdAt: input.createdAt,
        currency: booked ? account.currency : input.currency,
        day: input.day,
        id: input.id,
        note: input.note,
        out: signed < 0,
        signed,
        uidPair: input.uidPair,
    };
}

function pairTransfers(legs: readonly TransferLeg[]) {
    const byId = new Map(legs.map((leg) => [leg.id, leg]));
    const visited = new Set<number>();
    const transfers: SourceTransfer[] = [];
    let unread = 0;
    for (const leg of legs) {
        if (visited.has(leg.id)) {
            continue;
        }
        const partner = leg.uidPair == null ? undefined : byId.get(leg.uidPair);
        const paired =
            partner != null && !visited.has(partner.id) && partner.uidPair === leg.id && partner.out !== leg.out;
        visited.add(leg.id);
        if (!paired) {
            unread += 1;
            continue;
        }
        visited.add(partner.id);
        const out = leg.out ? leg : partner;
        const incoming = leg.out ? partner : leg;
        transfers.push({
            createdAt: out.createdAt,
            day: out.day,
            fromAccountUid: out.accountUid,
            fromAmount: Math.abs(out.signed),
            fromCurrency: out.currency,
            note: out.note,
            toAccountUid: incoming.accountUid,
            toAmount: Math.abs(incoming.signed),
            toCurrency: incoming.currency,
            uid: `bluecoins:transfer:${out.id}`,
        });
    }
    return { transfers, unread };
}

export function readBluecoinsSnapshot(all: SqlAll): BluecoinsReading {
    let tables: Row[];
    try {
        tables = readTable(all, "SELECT name FROM sqlite_master WHERE type = 'table'");
    } catch {
        return { error: { kind: "damaged" }, ok: false };
    }
    const names = new Set(tables.map((row) => text(row.name).trim().toUpperCase()));
    if (REQUIRED_TABLES.some((name) => !names.has(name))) {
        return notExport();
    }

    try {
        const accountRows = readTable(all, SQL.account);
        const defaultCurrency = readDefaultCurrency(
            all,
            accountRows.map((row) => code(row.accountCurrency, ""))
        );
        const { byId: accountById, source } = readAccounts(all, defaultCurrency);
        const balances = new Map<string, number>(source.map((account) => [account.uid, 0]));
        const openings = new Map<string, number>();
        const openingDays = new Map<string, string>();
        const { categories, children } = readCategories(all);
        const incomeByUid = new Map(categories.map((category) => [category.uid, category.income]));
        const items = readItems(all);

        const entries: SourceEntry[] = [];
        const legs: TransferLeg[] = [];
        const reminders = new Set<number>();
        let removedEntryCount = 0;
        let unreadRowCount = 0;

        for (const row of ids(readTable(all, SQL.transaction), "transactionsTableID")) {
            const id = numberOrNull(row.transactionsTableID) ?? 0;
            if (numberOrNull(row.deletedTransaction) === TRASHED) {
                removedEntryCount += 1;
                continue;
            }
            if (row.reminderTransaction != null) {
                const group = numberOrNull(row.reminderGroupID);
                if (group != null) {
                    reminders.add(group);
                }
                continue;
            }
            const type = numberOrNull(row.transactionTypeID);
            const amount = numberOrNull(row.amount);
            if (type !== TYPE_NEW_ACCOUNT && type !== TYPE_EXPENSE && type !== TYPE_INCOME && type !== TYPE_TRANSFER) {
                // Bluecoins writes zero-amount bookkeeping rows of other types; they hold no money.
                if (amount !== 0) {
                    unreadRowCount += 1;
                }
                continue;
            }
            const day = dayOf(row.date);
            if (amount == null || day === "") {
                unreadRowCount += 1;
                continue;
            }
            const currency = code(row.transactionCurrency, defaultCurrency);
            const rate = numberOrNull(row.conversionRateNew);
            const defaultSigned = amount / UNIT;
            const signed = signedIn(defaultSigned, currency, rate, defaultCurrency);
            if (signed == null) {
                unreadRowCount += 1;
                continue;
            }
            const accountId = numberOrNull(row.accountID);
            const account = accountId == null ? undefined : accountById.get(accountId);
            const accountAmount = accountSigned(defaultSigned, signed, currency, account, defaultCurrency);
            if (account != null && accountAmount != null) {
                balances.set(account.uid, (balances.get(account.uid) ?? 0) + accountAmount);
            }
            if (type === TYPE_NEW_ACCOUNT) {
                if (account != null && accountAmount != null) {
                    openings.set(account.uid, (openings.get(account.uid) ?? 0) + accountAmount);
                    const earliest = openingDays.get(account.uid);
                    if (earliest == null || day < earliest) {
                        openingDays.set(account.uid, day);
                    }
                }
                continue;
            }
            const createdAt = createdAtOf(row.date, id);
            if (type === TYPE_TRANSFER) {
                legs.push(
                    readLeg({
                        account,
                        accountAmount,
                        createdAt,
                        currency,
                        day,
                        id,
                        note: noteOf(row.itemID, row.notes, items),
                        signed,
                        uidPair: numberOrNull(row.uidPairID),
                    })
                );
                continue;
            }
            entries.push(
                readEntry({
                    account,
                    accountAmount,
                    categoryId: numberOrNull(row.categoryID),
                    children,
                    createdAt,
                    currency,
                    day,
                    defaultSigned,
                    id,
                    incomeByUid,
                    note: noteOf(row.itemID, row.notes, items),
                    signed,
                    type,
                })
            );
        }

        const paired = pairTransfers(legs);
        unreadRowCount += paired.unread;
        const version = numberOrNull(optionalTable(all, "PRAGMA user_version")[0]?.user_version) ?? 1;

        return {
            ok: true,
            snapshot: {
                accounts: source.map((account) => ({
                    ...account,
                    openingBalance: Math.round((openings.get(account.uid) ?? 0) * 100) / 100,
                    openingDay: openingDays.get(account.uid),
                    storedBalance: Math.round((balances.get(account.uid) ?? 0) * 100) / 100,
                })),
                categories,
                defaultCurrency,
                entries,
                reminderCount: reminders.size,
                removedEntryCount,
                transfers: paired.transfers,
                unreadRowCount,
                version,
            },
        };
    } catch {
        return { error: { kind: "damaged" }, ok: false };
    }
}

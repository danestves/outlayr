import { DatabaseSync } from "node:sqlite";

import { describe, expect, it } from "vite-plus/test";

import { isSqliteFile, readBluecoinsSnapshot } from "./bluecoins";

const UNIT = 1_000_000;

function insert(db: DatabaseSync, table: string, row: Readonly<Record<string, number | string | null>>) {
    const columns = Object.keys(row);
    const placeholders = columns.map(() => "?").join(", ");
    db.prepare(`INSERT INTO ${table} (${columns.join(", ")}) VALUES (${placeholders})`).run(
        ...columns.map((column) => row[column] ?? null)
    );
}

function newDatabase(): DatabaseSync {
    const db = new DatabaseSync(":memory:");
    db.exec(`
        CREATE TABLE SETTINGSTABLE (settingsTableID INTEGER PRIMARY KEY, defaultSettings TEXT);
        CREATE TABLE ACCOUNTSTABLE (
            accountsTableID INTEGER PRIMARY KEY, accountName TEXT, accountTypeID INTEGER, accountHidden INTEGER,
            accountCurrency TEXT, accountConversionRateNew REAL
        );
        CREATE TABLE ACCOUNTTYPETABLE (
            accountTypeTableID INTEGER PRIMARY KEY, accountTypeName TEXT, accountingGroupID INTEGER
        );
        CREATE TABLE PARENTCATEGORYTABLE (
            parentCategoryTableID INTEGER PRIMARY KEY, parentCategoryName TEXT, categoryGroupID INTEGER
        );
        CREATE TABLE CHILDCATEGORYTABLE (
            categoryTableID INTEGER PRIMARY KEY, childCategoryName TEXT, parentCategoryID INTEGER, budgetAmount REAL
        );
        CREATE TABLE ITEMTABLE (itemTableID INTEGER PRIMARY KEY, itemName TEXT);
        CREATE TABLE TRANSACTIONSTABLE (
            transactionsTableID INTEGER PRIMARY KEY, itemID INTEGER, amount INTEGER, transactionCurrency TEXT,
            conversionRateNew REAL, date TEXT, transactionTypeID INTEGER, categoryID INTEGER, accountID INTEGER,
            notes TEXT, accountReference INTEGER, accountPairID INTEGER, uidPairID INTEGER,
            deletedTransaction INTEGER, reminderTransaction INTEGER, reminderGroupID INTEGER
        );
    `);
    return db;
}

function transactionRow(overrides: Readonly<Record<string, number | string | null>>) {
    return {
        accountReference: null,
        accountPairID: null,
        amount: 0,
        categoryID: null,
        conversionRateNew: 1,
        date: "2026-01-05 10:00:00",
        deletedTransaction: 6,
        itemID: 100,
        notes: null,
        reminderGroupID: null,
        reminderTransaction: null,
        transactionCurrency: "USD",
        transactionTypeID: 3,
        uidPairID: null,
        ...overrides,
    };
}

function sample(): DatabaseSync {
    const db = newDatabase();
    insert(db, "SETTINGSTABLE", { defaultSettings: "USD", settingsTableID: 1 });
    insert(db, "ACCOUNTTYPETABLE", { accountTypeName: "Cash", accountTypeTableID: 1, accountingGroupID: 1 });
    insert(db, "ACCOUNTTYPETABLE", { accountTypeName: "Credit Card", accountTypeTableID: 8, accountingGroupID: 2 });
    insert(db, "ACCOUNTSTABLE", {
        accountConversionRateNew: 1,
        accountCurrency: "USD",
        accountHidden: 0,
        accountName: "Cash",
        accountsTableID: 1,
        accountTypeID: 1,
    });
    insert(db, "ACCOUNTSTABLE", {
        accountConversionRateNew: 40,
        accountCurrency: "VES",
        accountHidden: 0,
        accountName: "Bolivares",
        accountsTableID: 2,
        accountTypeID: 1,
    });
    insert(db, "ACCOUNTSTABLE", {
        accountConversionRateNew: 1,
        accountCurrency: "USD",
        accountHidden: 0,
        accountName: "(No Account)",
        accountsTableID: 3,
        accountTypeID: 0,
    });
    insert(db, "PARENTCATEGORYTABLE", {
        categoryGroupID: 3,
        parentCategoryName: "Food",
        parentCategoryTableID: 5,
    });
    insert(db, "PARENTCATEGORYTABLE", {
        categoryGroupID: 2,
        parentCategoryName: "Salary",
        parentCategoryTableID: 6,
    });
    insert(db, "PARENTCATEGORYTABLE", {
        categoryGroupID: 3,
        parentCategoryName: "(No category)",
        parentCategoryTableID: 4,
    });
    insert(db, "PARENTCATEGORYTABLE", {
        categoryGroupID: 3,
        parentCategoryName: "(Travel)",
        parentCategoryTableID: 7,
    });
    insert(db, "CHILDCATEGORYTABLE", {
        categoryTableID: 12,
        childCategoryName: "Groceries",
        parentCategoryID: 5,
    });
    insert(db, "CHILDCATEGORYTABLE", {
        categoryTableID: 13,
        childCategoryName: "Restaurants",
        parentCategoryID: 5,
    });
    insert(db, "CHILDCATEGORYTABLE", {
        categoryTableID: 14,
        childCategoryName: "Pay",
        parentCategoryID: 6,
    });
    insert(db, "CHILDCATEGORYTABLE", {
        categoryTableID: 4,
        childCategoryName: "(No category)",
        parentCategoryID: 4,
    });
    insert(db, "CHILDCATEGORYTABLE", {
        categoryTableID: 15,
        childCategoryName: "(Flights)",
        parentCategoryID: 7,
    });
    insert(db, "ITEMTABLE", { itemName: "Market", itemTableID: 100 });
    insert(db, "ITEMTABLE", { itemName: "Moved", itemTableID: 101 });

    // A VES expense in a USD backup: the app stores -100 USD, worth 4,000 VES at 40.
    insert(
        db,
        "TRANSACTIONSTABLE",
        transactionRow({
            accountID: 2,
            amount: -100 * UNIT,
            categoryID: 12,
            conversionRateNew: 40,
            notes: "weekly",
            transactionCurrency: "VES",
            transactionsTableID: 1,
        })
    );
    insert(
        db,
        "TRANSACTIONSTABLE",
        transactionRow({
            accountID: 1,
            amount: -20 * UNIT,
            categoryID: 13,
            transactionsTableID: 2,
        })
    );
    insert(
        db,
        "TRANSACTIONSTABLE",
        transactionRow({
            accountID: 1,
            amount: 300 * UNIT,
            categoryID: 14,
            transactionTypeID: 4,
            transactionsTableID: 3,
        })
    );
    // Opening balance: not an entry, but it is what the account's balance starts from.
    insert(
        db,
        "TRANSACTIONSTABLE",
        transactionRow({
            accountID: 1,
            amount: 100 * UNIT,
            categoryID: 0,
            transactionTypeID: 2,
            transactionsTableID: 4,
        })
    );
    insert(
        db,
        "TRANSACTIONSTABLE",
        transactionRow({
            accountID: 1,
            amount: -5 * UNIT,
            deletedTransaction: 5,
            transactionsTableID: 5,
        })
    );
    insert(
        db,
        "TRANSACTIONSTABLE",
        transactionRow({
            accountID: 1,
            amount: -7 * UNIT,
            reminderGroupID: 7,
            reminderTransaction: 1,
            transactionsTableID: 6,
        })
    );
    insert(
        db,
        "TRANSACTIONSTABLE",
        transactionRow({
            accountID: 1,
            amount: -7 * UNIT,
            reminderGroupID: 7,
            reminderTransaction: 1,
            transactionsTableID: 7,
        })
    );
    insert(
        db,
        "TRANSACTIONSTABLE",
        transactionRow({
            accountID: 1,
            amount: -7 * UNIT,
            reminderGroupID: 8,
            reminderTransaction: 1,
            transactionsTableID: 8,
        })
    );
    insert(
        db,
        "TRANSACTIONSTABLE",
        transactionRow({
            accountID: 1,
            amount: -3 * UNIT,
            transactionsTableID: 9,
            transactionTypeID: 9,
        })
    );
    // One transfer, out of the USD account and into the VES one, 50 USD becoming 80,000 VES.
    insert(
        db,
        "TRANSACTIONSTABLE",
        transactionRow({
            accountID: 1,
            accountReference: 1,
            amount: -50 * UNIT,
            itemID: 101,
            transactionTypeID: 5,
            transactionsTableID: 30,
            uidPairID: 31,
        })
    );
    insert(
        db,
        "TRANSACTIONSTABLE",
        transactionRow({
            accountID: 2,
            accountReference: 2,
            amount: 2000 * UNIT,
            conversionRateNew: 40,
            itemID: 101,
            transactionCurrency: "VES",
            transactionTypeID: 5,
            transactionsTableID: 31,
            uidPairID: 30,
        })
    );
    insert(
        db,
        "TRANSACTIONSTABLE",
        transactionRow({
            accountID: 1,
            accountReference: 1,
            amount: -10 * UNIT,
            transactionTypeID: 5,
            transactionsTableID: 32,
            uidPairID: 999,
        })
    );
    insert(
        db,
        "TRANSACTIONSTABLE",
        transactionRow({
            accountID: 1,
            amount: -1 * UNIT,
            categoryID: 4,
            transactionsTableID: 33,
        })
    );
    return db;
}

function read(db: DatabaseSync) {
    return readBluecoinsSnapshot((sql) => db.prepare(sql).all() as readonly object[]);
}

function readSample() {
    const result = read(sample());
    expect(result.ok).toBeTruthy();
    if (!result.ok) {
        throw new Error("sample did not read");
    }
    return result.snapshot;
}

function usdAccount(db: DatabaseSync) {
    insert(db, "SETTINGSTABLE", { defaultSettings: "USD", settingsTableID: 1 });
    insert(db, "ACCOUNTTYPETABLE", { accountTypeName: "Cash", accountTypeTableID: 1, accountingGroupID: 1 });
    insert(db, "ACCOUNTSTABLE", {
        accountConversionRateNew: 1,
        accountCurrency: "USD",
        accountHidden: 0,
        accountName: "Cash",
        accountsTableID: 1,
        accountTypeID: 1,
    });
}

describe("readBluecoinsSnapshot", () => {
    it("converts millionths into the transaction currency and the account's", () => {
        const snapshot = readSample();
        const [ves, usd] = snapshot.entries;
        expect(ves).toMatchObject({
            accountAmount: 4000,
            accountUid: "bluecoins:account:2",
            amount: 4000,
            categoryUid: "bluecoins:category:12",
            currency: "VES",
            day: "2026-01-05",
            defaultAmount: 100,
            income: false,
            note: "Market\nweekly",
            uid: "bluecoins:tx:1",
        });
        expect(usd).toMatchObject({
            accountAmount: 20,
            amount: 20,
            currency: "USD",
            defaultAmount: 20,
            uid: "bluecoins:tx:2",
        });
        expect(snapshot.defaultCurrency).toBe("USD");
    });

    it("counts trashed and reminder rows without importing them", () => {
        const snapshot = readSample();
        expect(snapshot.removedEntryCount).toBe(1);
        expect(snapshot.reminderCount).toBe(2);
        expect(snapshot.entries.map((entry) => entry.uid)).not.toContain("bluecoins:tx:5");
        expect(snapshot.entries.map((entry) => entry.uid)).not.toContain("bluecoins:tx:6");
    });

    it("pairs transfer legs by uidPairID, each in its own currency", () => {
        const snapshot = readSample();
        expect(snapshot.transfers).toStrictEqual([
            {
                createdAt: expect.any(Number),
                day: "2026-01-05",
                fromAccountUid: "bluecoins:account:1",
                fromAmount: 50,
                fromCurrency: "USD",
                note: "Moved",
                toAccountUid: "bluecoins:account:2",
                toAmount: 80_000,
                toCurrency: "VES",
                uid: "bluecoins:transfer:30",
            },
        ]);
        // The lone leg and the unknown movement type are the two rows it could not read.
        expect(snapshot.unreadRowCount).toBe(2);
    });

    it("folds opening balances into storedBalance but leaves them out of entries", () => {
        const snapshot = readSample();
        const balances = new Map(snapshot.accounts.map((account) => [account.uid, account.storedBalance]));
        expect(balances.get("bluecoins:account:1")).toBe(319);
        expect(balances.get("bluecoins:account:2")).toBe(76_000);
        const opened = snapshot.accounts.find((account) => account.uid === "bluecoins:account:1");
        expect(opened?.openingBalance).toBe(100);
        expect(opened?.openingDay).toBe("2026-01-05");
        expect(snapshot.entries.some((entry) => entry.uid === "bluecoins:tx:4")).toBeFalsy();
    });

    it("nests child categories, maps the system category to none and keeps a parenthesized user one", () => {
        const snapshot = readSample();
        expect(
            snapshot.categories.map((category) => [category.uid, category.parentUid, category.income])
        ).toStrictEqual([
            ["bluecoins:parent:5", null, false],
            ["bluecoins:parent:6", null, true],
            ["bluecoins:parent:7", null, false],
            ["bluecoins:category:12", "bluecoins:parent:5", false],
            ["bluecoins:category:13", "bluecoins:parent:5", false],
            ["bluecoins:category:14", "bluecoins:parent:6", true],
            ["bluecoins:category:15", "bluecoins:parent:7", false],
        ]);
        const uncategorized = snapshot.entries.find((entry) => entry.uid === "bluecoins:tx:33");
        expect(uncategorized?.categoryUid).toBeNull();
    });

    it("reads a positive expense as income and drops the category that does not match", () => {
        const db = newDatabase();
        usdAccount(db);
        insert(db, "PARENTCATEGORYTABLE", {
            categoryGroupID: 3,
            parentCategoryName: "Food",
            parentCategoryTableID: 5,
        });
        insert(db, "CHILDCATEGORYTABLE", {
            categoryTableID: 12,
            childCategoryName: "Groceries",
            parentCategoryID: 5,
        });
        insert(
            db,
            "TRANSACTIONSTABLE",
            transactionRow({ accountID: 1, amount: 30 * UNIT, categoryID: 12, transactionsTableID: 1 })
        );
        const result = read(db);
        expect(result.ok).toBeTruthy();
        if (!result.ok) {
            throw new Error("backup did not read");
        }
        expect(result.snapshot.entries[0]).toMatchObject({ categoryUid: null, income: true });
    });

    it("reads each transfer leg in its account's currency", () => {
        const db = newDatabase();
        usdAccount(db);
        insert(db, "ACCOUNTSTABLE", {
            accountConversionRateNew: 36.5,
            accountCurrency: "VES",
            accountHidden: 0,
            accountName: "Bolivares",
            accountsTableID: 2,
            accountTypeID: 1,
        });
        insert(
            db,
            "TRANSACTIONSTABLE",
            transactionRow({
                accountID: 1,
                amount: -10 * UNIT,
                conversionRateNew: 36.5,
                transactionCurrency: "VES",
                transactionTypeID: 5,
                transactionsTableID: 40,
                uidPairID: 41,
            })
        );
        insert(
            db,
            "TRANSACTIONSTABLE",
            transactionRow({
                accountID: 2,
                amount: 10 * UNIT,
                conversionRateNew: 36.5,
                transactionCurrency: "VES",
                transactionTypeID: 5,
                transactionsTableID: 41,
                uidPairID: 40,
            })
        );
        const result = read(db);
        expect(result.ok).toBeTruthy();
        if (!result.ok) {
            throw new Error("backup did not read");
        }
        expect(result.snapshot.transfers[0]).toMatchObject({
            fromAmount: 10,
            fromCurrency: "USD",
            toAmount: 365,
            toCurrency: "VES",
        });
    });

    it("parses the local date text as local time", () => {
        const db = newDatabase();
        usdAccount(db);
        insert(
            db,
            "TRANSACTIONSTABLE",
            transactionRow({
                accountID: 1,
                amount: -1 * UNIT,
                date: "2022-11-10 16:59:14",
                transactionsTableID: 14,
            })
        );
        const result = read(db);
        expect(result.ok).toBeTruthy();
        if (!result.ok) {
            throw new Error("backup did not read");
        }
        expect(result.snapshot.entries[0]?.createdAt).toBe(new Date(2022, 10, 10, 16, 59, 14).getTime() + 14);
    });
});

describe("isSqliteFile", () => {
    it("recognizes the SQLite header and rejects anything else", () => {
        const header = new TextEncoder().encode("SQLite format 3\0");
        expect(isSqliteFile(header)).toBeTruthy();
        expect(isSqliteFile(new TextEncoder().encode("PK\u0003\u0004"))).toBeFalsy();
    });
});

describe("readBluecoinsSnapshot on other files", () => {
    it("says notExport for a SQLite database without the Bluecoins tables", () => {
        const db = new DatabaseSync(":memory:");
        db.exec("CREATE TABLE something_else (id INTEGER)");
        expect(read(db)).toStrictEqual({ error: { kind: "notExport" }, ok: false });
    });

    it("says damaged when a Bluecoins table cannot be read", () => {
        const db = new DatabaseSync(":memory:");
        db.exec(`
            CREATE TABLE ACCOUNTSTABLE (accountsTableID INTEGER, accountName TEXT);
            CREATE TABLE TRANSACTIONSTABLE (transactionsTableID INTEGER);
        `);
        expect(read(db)).toStrictEqual({ error: { kind: "damaged" }, ok: false });
    });
});

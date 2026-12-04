import { describe, expect, it } from "vite-plus/test";

import { readRialExport } from "./rial";

const HEADER =
    "Fecha,Hora,Tipo,Categoría,Subcategoría,Descripción,Cuenta,Monto (Bs),Monto (USD),Compartido,Tu parte (Bs),Tu parte (USD),Tasa,Moneda,Comprobante";

const MOVEMENTS = [
    "2026-01-05,09:30,Egreso,Alimentación,Mercado,Compra semanal ,Efectivo,1500.00,,No,,,900.00,VES,",
    "2026-01-06,20:15,Egreso,Alimentación,Comer fuera,Cena compartida,Billetera,,40.00,Sí,,25.00,910.00,USD,",
    "2026-01-07,10:00,Ingreso,Salario,,Pago freelance,Ahorros,,300.00,No,,300.00,905.00,USDT,",
    "2026-01-08,11:00,Egreso,Casa,,Bombillo,Efectivo,,15.00,No,,15.00,905.00,USD,",
    "2026-01-09,08:00,Ajuste,Casa,,Cuadre de caja,Efectivo,800.00,,No,,,905.00,VES,",
];

const FOOTER = ["Total ingresos,300.00", "Total egresos,1555.00", "Balance,-1255.00"];

const CSV = `\uFEFF${[HEADER, ...MOVEMENTS, ...FOOTER, ""].join("\r\n")}`;

function reading() {
    const result = readRialExport(CSV);
    if (!result.ok) {
        throw new Error(result.error.kind);
    }
    return result.snapshot;
}

function categoryUid(title: string): string | undefined {
    return reading().categories.find((category) => category.title === title)?.uid;
}

describe(readRialExport, () => {
    it("gives each account the currency most of its rows use", () => {
        expect(reading().accounts.map(({ title, currency, position }) => [title, currency, position])).toStrictEqual([
            ["Efectivo", "VES", 0],
            ["Billetera", "USD", 1],
            ["Ahorros", "USDT", 2],
        ]);
        expect(reading().accounts.every((account) => account.storedBalance == null && !account.hidden)).toBeTruthy();
    });

    it("keeps the subcategory under its own parent, shared across rows", () => {
        const snapshot = reading();
        const food = snapshot.categories.find((category) => category.title === "Alimentación");
        const mercado = snapshot.categories.find((category) => category.title === "Mercado");
        const eatingOut = snapshot.categories.find((category) => category.title === "Comer fuera");
        const home = snapshot.categories.find((category) => category.title === "Casa");
        expect(food?.parentUid).toBeNull();
        expect(mercado?.parentUid).toBe(food?.uid);
        expect(eatingOut?.parentUid).toBe(food?.uid);
        expect(eatingOut?.uid).not.toBe(mercado?.uid);
        expect(home?.parentUid).toBeNull();
    });

    it("reads a VES row, a shared USD row and a USDT row into the right amounts", () => {
        const snapshot = reading();
        expect(snapshot.entries).toHaveLength(4);
        expect(snapshot.entries.map((entry) => entry.uid)).toStrictEqual(["rial:1", "rial:2", "rial:3", "rial:4"]);

        const [ves, shared, usdt, converted] = snapshot.entries;
        expect(ves).toMatchObject({
            accountAmount: null,
            amount: 1500,
            currency: "VES",
            day: "2026-01-05",
            note: "Compra semanal",
        });
        expect(ves?.defaultAmount).toBeCloseTo(1500 / 900, 10);
        expect(ves?.createdAt).toBe(new Date(2026, 0, 5, 9, 30).getTime());

        expect(shared).toMatchObject({
            accountAmount: null,
            amount: 25,
            categoryUid: categoryUid("Comer fuera"),
            currency: "USD",
            defaultAmount: 25,
        });

        expect(usdt).toMatchObject({
            categoryUid: categoryUid("Salario"),
            currency: "USDT",
            defaultAmount: 300,
            income: true,
        });

        expect(converted).toMatchObject({
            accountAmount: 15 * 905,
            amount: 15,
            currency: "USD",
            defaultAmount: 15,
        });
    });

    it("counts the rows it cannot read and ignores the summary footer", () => {
        expect(reading().unreadRowCount).toBe(1);
        expect(reading()).toMatchObject({ defaultCurrency: "USD", reminderCount: 0, version: 0 });
    });

    it("rejects a CSV that is not a Rial export", () => {
        const result = readRialExport("Date,Category,Amount\n2026-01-05,Food,10.00\n");
        expect(result.ok).toBeFalsy();
        expect(result.ok ? null : result.error).toStrictEqual({ kind: "notExport" });
    });

    it("converts a shared expense from its own share on both currency sides", () => {
        const csv = `\uFEFF${[
            HEADER,
            "2026-02-01,10:00,Ingreso,Salario,,Pago,Banco,,100.00,No,,100.00,100.00,USD,",
            "2026-02-02,10:00,Egreso,Casa,Otros,Algo compartido,Banco,4000.00,40.00,Sí,2500.00,,100.00,VES,",
            "",
        ].join("\r\n")}`;
        const result = readRialExport(csv);
        if (!result.ok) {
            throw new Error(result.error.kind);
        }
        expect(result.snapshot.entries.find((entry) => entry.note === "Algo compartido")).toMatchObject({
            accountAmount: 25,
            amount: 2500,
            currency: "VES",
            defaultAmount: 25,
        });
    });

    it("derives a shared row's own amount from the other side's share when its own is empty", () => {
        const csv = `\uFEFF${[
            HEADER,
            "2026-02-01,10:00,Ingreso,Salario,,Pago,Banco,,100.00,No,,100.00,100.00,USD,",
            "2026-02-02,10:00,Egreso,Casa,Otros,Algo compartido,Banco,4000.00,,Sí,,25.00,100.00,VES,",
            "",
        ].join("\r\n")}`;
        const result = readRialExport(csv);
        if (!result.ok) {
            throw new Error(result.error.kind);
        }
        expect(result.snapshot.entries.find((entry) => entry.note === "Algo compartido")).toMatchObject({
            accountAmount: 25,
            amount: 2500,
            currency: "VES",
            defaultAmount: 25,
        });
    });

    it("derives a non-shared row's own amount from the other gross column when its own is empty", () => {
        const csv = `\uFEFF${[
            HEADER,
            "2026-02-02,10:00,Egreso,Casa,Otros,Bombillo,Banco,2500.00,,No,,,100.00,USD,",
            "2026-02-03,10:00,Egreso,Casa,Otros,Gas,Banco,,10.00,No,,,100.00,VES,",
            "",
        ].join("\r\n")}`;
        const result = readRialExport(csv);
        if (!result.ok) {
            throw new Error(result.error.kind);
        }
        expect(result.snapshot.entries.find((entry) => entry.note === "Bombillo")).toMatchObject({
            amount: 25,
            currency: "USD",
            defaultAmount: 25,
        });
        expect(result.snapshot.entries.find((entry) => entry.note === "Gas")).toMatchObject({
            amount: 1000,
            currency: "VES",
            defaultAmount: 10,
        });
        expect(result.snapshot.unreadRowCount).toBe(0);
    });

    it("rejects a Rial header with no movement it can read", () => {
        const result = readRialExport(`${HEADER}\n${MOVEMENTS[4]}\n${FOOTER.join("\n")}\n`);
        expect(result.ok).toBeFalsy();
        expect(result.ok ? null : result.error).toStrictEqual({ kind: "notExport" });
    });
});

function snapshotOf(...rows: string[]) {
    const result = readRialExport(`\uFEFF${[HEADER, ...rows, ""].join("\r\n")}`);
    if (!result.ok) {
        throw new Error(result.error.kind);
    }
    return result.snapshot;
}

function accountUid(snapshot: ReturnType<typeof snapshotOf>, title: string): string | undefined {
    return snapshot.accounts.find((account) => account.title === title)?.uid;
}

describe("Rial transfers", () => {
    it("joins the outgoing and incoming rows of one transfer across currencies", () => {
        const snapshot = snapshotOf(
            "2026-03-01,08:00,Egreso,Casa,,Gas,Banco,730.00,,No,730.00,,365.00,VES,",
            "2026-03-02,12:00,Transferencia,Transferencia,,Ahorro del mes,Banco,3650.00,,No,3650.00,,365.00,VES,",
            "2026-03-02,12:00,Transferencia,Transferencia,,Ahorro del mes,Billetera,,10.00,No,,10.00,365.00,USD,"
        );
        expect(snapshot.transfers).toStrictEqual([
            {
                createdAt: new Date(2026, 2, 2, 12, 0).getTime(),
                day: "2026-03-02",
                fromAccountUid: accountUid(snapshot, "Banco"),
                fromAmount: 3650,
                fromCurrency: "VES",
                note: "Ahorro del mes",
                toAccountUid: accountUid(snapshot, "Billetera"),
                toAmount: 10,
                toCurrency: "USD",
                uid: "rial:transfer:2",
            },
        ]);
        expect(snapshot.accounts.map(({ title, currency }) => [title, currency])).toStrictEqual([
            ["Banco", "VES"],
            ["Billetera", "USD"],
        ]);
        expect(snapshot.entries.map((entry) => entry.note)).toStrictEqual(["Gas"]);
        expect(snapshot.unreadRowCount).toBe(0);
    });

    it("takes the direction from the type wording or the sign over the row order", () => {
        const worded = snapshotOf(
            "2026-03-02,12:00,Transferencia recibida,,,Mover,Ahorros,,50.00,No,,50.00,365.00,USD,",
            "2026-03-02,12:00,Transferencia enviada,,,Mover,Billetera,,50.00,No,,50.00,365.00,USD,"
        );
        expect(worded.transfers).toMatchObject([
            { fromAccountUid: accountUid(worded, "Billetera"), toAccountUid: accountUid(worded, "Ahorros") },
        ]);

        const signed = snapshotOf(
            "2026-03-02,12:00,Transferencia,,,Mover,Ahorros,,50.00,No,,50.00,365.00,USD,",
            "2026-03-02,12:00,Transferencia,,,Mover,Billetera,,-50.00,No,,-50.00,365.00,USD,"
        );
        expect(signed.transfers).toMatchObject([
            {
                fromAccountUid: accountUid(signed, "Billetera"),
                fromAmount: 50,
                toAccountUid: accountUid(signed, "Ahorros"),
            },
        ]);
    });

    it("finds the other account of a single transfer row in its description and converts with Tasa", () => {
        const snapshot = snapshotOf(
            "2026-03-01,08:00,Ingreso,Salario,,Pago,Ahorros,,100.00,No,,100.00,365.00,USD,",
            "2026-03-02,12:00,Transferencia,Transferencia,,Transferencia a Ahorros,Banco,3650.00,,No,3650.00,,365.00,VES,"
        );
        expect(snapshot.transfers).toMatchObject([
            {
                fromAccountUid: accountUid(snapshot, "Banco"),
                fromAmount: 3650,
                fromCurrency: "VES",
                toAccountUid: accountUid(snapshot, "Ahorros"),
                toAmount: 10,
                toCurrency: "USD",
            },
        ]);
        expect(snapshot.entries).toHaveLength(1);
    });

    it("prefers the longest account named anywhere in the description", () => {
        const snapshot = snapshotOf(
            "2026-03-01,08:00,Ingreso,Salario,,Pago,Ahorros,,100.00,No,,100.00,365.00,USD,",
            "2026-03-01,09:00,Ingreso,Salario,,Pago,Banco Ahorros,,100.00,No,,100.00,365.00,USD,",
            "2026-03-02,12:00,Transferencia,,,Transferencia a Banco Ahorros para abril,Billetera,,20.00,No,,20.00,365.00,USD,"
        );
        expect(snapshot.transfers).toMatchObject([
            { toAccountUid: accountUid(snapshot, "Banco Ahorros"), toAmount: 20 },
        ]);
    });

    it("ignores a shorter account named inside the row's own account name", () => {
        const snapshot = snapshotOf(
            "2026-03-01,08:00,Ingreso,Salario,,Pago,Ahorros,,100.00,No,,100.00,365.00,USD,",
            "2026-03-01,09:00,Ingreso,Salario,,Pago,Banco Ahorros USD,,100.00,No,,100.00,365.00,USD,",
            "2026-03-02,12:00,Transferencia,,,Banco Ahorros Banco Ahorros,Banco Ahorros,,20.00,No,,20.00,365.00,USD,",
            "2026-03-03,12:00,Transferencia,,,Desde Banco Ahorros a Banco Ahorros USD,Banco Ahorros,,30.00,No,,30.00,365.00,USD,"
        );
        expect(snapshot.transfers).toMatchObject([
            { toAccountUid: accountUid(snapshot, "Banco Ahorros USD"), toAmount: 30 },
        ]);
        expect(snapshot.entries.map((entry) => entry.note)).toContain("Banco Ahorros Banco Ahorros");
    });

    it("reads a transfer row with no other side as a plain expense or income", () => {
        const snapshot = snapshotOf(
            "2026-03-02,12:00,Transferencia,Familia,,Envío a mamá,Banco,3650.00,,No,3650.00,,365.00,VES,",
            "2026-03-03,12:00,Transferencia recibida,,,Me devolvieron,Billetera,,20.00,No,,20.00,365.00,USD,"
        );
        expect(snapshot.transfers).toStrictEqual([]);
        expect(
            snapshot.entries.map(({ note, income, amount, currency }) => [note, income, amount, currency])
        ).toStrictEqual([
            ["Envío a mamá", false, 3650, "VES"],
            ["Me devolvieron", true, 20, "USD"],
        ]);
        expect(snapshot.entries[0]?.categoryUid).toBe(
            snapshot.categories.find((category) => category.title === "Familia")?.uid
        );
        expect(snapshot.unreadRowCount).toBe(0);
    });
});

describe("Rial row edge cases", () => {
    it("reads Moneda written as Bs, and infers a missing Moneda from the only filled Monto column", () => {
        const snapshot = snapshotOf(
            "2026-03-02,12:00,Egreso,Casa,,Agua,Banco,365.00,,No,365.00,,365.00,Bs,",
            "2026-03-03,12:00,Egreso,Casa,,Luz,Banco,730.00,,No,730.00,,365.00,,"
        );
        expect(
            snapshot.entries.map(({ note, amount, currency, defaultAmount }) => [note, amount, currency, defaultAmount])
        ).toStrictEqual([
            ["Agua", 365, "VES", 1],
            ["Luz", 730, "VES", 2],
        ]);
        expect(snapshot.unreadRowCount).toBe(0);
    });

    it("books the whole bill of a shared row whose own part is zero, even with no Tasa", () => {
        const noRate = snapshotOf("2026-03-02,12:00,Egreso,Comida,,Invité el mercado,Banco,3650.00,,Sí,,0.00,,VES,");
        expect(noRate.entries).toMatchObject([{ amount: 3650, currency: "VES", defaultAmount: null }]);

        const snapshot = snapshotOf(
            "2026-03-02,12:00,Egreso,Comida,,Invité la cena,Billetera,,30.00,Sí,,0.00,365.00,USD,"
        );
        expect(snapshot.entries).toMatchObject([{ amount: 30, currency: "USD", defaultAmount: 30 }]);
    });
});

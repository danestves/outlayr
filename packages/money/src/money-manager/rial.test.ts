import { describe, expect, it } from "vite-plus/test";

import { readRialExport } from "./rial";

const HEADER =
    "Fecha,Hora,Tipo,Categoría,Subcategoría,Descripción,Cuenta,Monto (Bs),Monto (USD),Compartido,Tu parte (Bs),Tu parte (USD),Tasa,Moneda,Comprobante";

const MOVEMENTS = [
    "2026-01-05,09:30,Egreso,Alimentación,Mercado,Compra semanal ,Efectivo,1500.00,,No,,,900.00,VES,",
    "2026-01-06,20:15,Egreso,Alimentación,Comer fuera,Cena compartida,Billetera,,40.00,Sí,,25.00,910.00,USD,",
    "2026-01-07,10:00,Ingreso,Salario,,Pago freelance,Ahorros,,300.00,No,,300.00,905.00,USDT,",
    "2026-01-08,11:00,Egreso,Casa,,Bombillo,Efectivo,,15.00,No,,15.00,905.00,USD,",
    "2026-01-09,08:00,Transferencia,Casa,,Mover plata,Efectivo,800.00,,No,,,905.00,VES,",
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
            ["Ahorros", "USD", 2],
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
            currency: "USD",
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

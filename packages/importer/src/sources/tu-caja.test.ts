import { deviceOffset } from "@outlayr/money/ledger-zone";
import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vite-plus/test";

import { analyzeSnapshot } from "../analysis";
import type { OutlayrLedgerState } from "../types";
import { guessTuCajaCurrency, readTuCajaExport, withAccountCurrency, withAccountTarget } from "./tu-caja";

const NAMESPACES =
    'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const HEADER = ["Nombre", "Monto", "Fecha", "Categoría", "Tipo", "Cuenta", "Estado"] as const;

type Cell = string | number;

function columnName(index: number): string {
    let name = "";
    let current = index + 1;
    while (current > 0) {
        const remainder = (current - 1) % 26;
        name = String.fromCodePoint(65 + remainder) + name;
        current = Math.floor((current - 1) / 26);
    }
    return name;
}

function escapeXml(text: string): string {
    return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function cellXml(reference: string, value: Cell): string {
    if (typeof value === "number") {
        return `<c r="${reference}"><v>${value}</v></c>`;
    }
    return `<c r="${reference}" t="inlineStr"><is><t>${escapeXml(value)}</t></is></c>`;
}

function rowXml(index: number, cells: readonly Cell[]): string {
    const body = cells.map((value, column) => cellXml(`${columnName(column)}${index + 1}`, value)).join("");
    return `<row r="${index + 1}">${body}</row>`;
}

function xlsx(rows: readonly (readonly Cell[])[]): Uint8Array {
    const sheetData = rows.map((cells, index) => rowXml(index, cells)).join("");
    return zipSync({
        "xl/_rels/workbook.xml.rels": strToU8(
            `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`
        ),
        "xl/workbook.xml": strToU8(
            `<?xml version="1.0" encoding="UTF-8"?><workbook ${NAMESPACES}><sheets><sheet name="Transacciones" sheetId="1" r:id="rId1"/></sheets></workbook>`
        ),
        "xl/worksheets/sheet1.xml": strToU8(
            `<?xml version="1.0" encoding="UTF-8"?><worksheet ${NAMESPACES}><sheetData>${sheetData}</sheetData></worksheet>`
        ),
    });
}

const SAMPLE: readonly (readonly Cell[])[] = [
    HEADER,
    ["Comisión", 10, "2026-12-03", "Comisión", "Gasto", "Banesco", "completed"],
    ["Alimentación", 300, "2026-12-03", "Alimentación", "Gasto", "Banesco", "completed"],
    ["Transferencia", 300, "2026-12-03", "Transferencia", "Gasto", "Payoneer", "completed"],
    ["Salario", 300, "2026-12-03", "Salario", "Ingreso", "Payoneer", "completed"],
    ["Otros Gastos", 50, "2026-12-03", "Otros Gastos", "Gasto", "Payoneer", "completed"],
    ["Café", 20, "2026-12-03", "Alimentación", "Gasto", "Banesco", "completed"],
];

function readSample() {
    const result = readTuCajaExport(xlsx(SAMPLE), "USD");
    expect(result.ok).toBeTruthy();
    if (!result.ok) {
        throw new Error("sample did not read");
    }
    return result.reading;
}

describe("readTuCajaExport", () => {
    it("reads the sample into accounts, categories and entries", () => {
        const { snapshot, currencyGuesses } = readSample();

        expect(
            snapshot.accounts.map(({ title, currency, position, uid }) => ({ currency, position, title, uid }))
        ).toStrictEqual([
            { currency: "VES", position: 0, title: "Banesco", uid: "tucaja:account:0" },
            { currency: "USD", position: 1, title: "Payoneer", uid: "tucaja:account:1" },
        ]);
        expect(currencyGuesses).toStrictEqual({ "tucaja:account:0": "VES", "tucaja:account:1": "USD" });

        expect(snapshot.entries).toHaveLength(6);
        for (const entry of snapshot.entries) {
            const account = snapshot.accounts.find((candidate) => candidate.uid === entry.accountUid);
            expect(entry.currency).toBe(account?.currency);
        }

        const salario = snapshot.categories.find((category) => category.title === "Salario");
        const alimentacion = snapshot.categories.find((category) => category.title === "Alimentación");
        expect(salario?.income).toBeTruthy();
        expect(alimentacion?.income).toBeFalsy();
        expect(salario?.uid).not.toBe(alimentacion?.uid);

        const cafe = snapshot.entries.find((entry) => entry.note === "Café");
        const comida = snapshot.entries.find((entry) => entry.amount === 300 && entry.note === "");
        expect(cafe?.categoryUid).toBe(alimentacion?.uid);
        expect(comida).toBeDefined();

        const order = [...snapshot.entries]
            .sort((left, right) => right.createdAt - left.createdAt)
            .map((entry) => entry.uid);
        expect(order).toStrictEqual([
            "tucaja:entry:0",
            "tucaja:entry:1",
            "tucaja:entry:2",
            "tucaja:entry:3",
            "tucaja:entry:4",
            "tucaja:entry:5",
        ]);
        expect(snapshot.unreadRowCount).toBe(0);
    });

    it("reads a reordered header with other case and accents", () => {
        const result = readTuCajaExport(
            xlsx([
                ["CUENTA", "fecha", "Categoria", "monto", "TIPO"],
                ["Banesco", "2026-12-03", "Alimentación", 60, "Gasto"],
            ]),
            "USD"
        );

        expect(result.ok).toBeTruthy();
        if (!result.ok) {
            return;
        }
        expect(result.reading.snapshot.entries).toHaveLength(1);
        expect(result.reading.snapshot.entries[0]?.amount).toBe(60);
        expect(result.reading.snapshot.accounts[0]?.title).toBe("Banesco");
    });

    it("skips transfer type, pending state, zero amount and an invalid date", () => {
        const result = readTuCajaExport(
            xlsx([
                HEADER,
                ["Transferencia", 10, "2026-12-03", "Otra", "Transferencia", "Banesco", "completed"],
                ["Pendiente", 10, "2026-12-03", "Alimentación", "Gasto", "Banesco", "pending"],
                ["Cero", 0, "2026-12-03", "Alimentación", "Gasto", "Banesco", "completed"],
                ["Fecha mala", 10, "2026-02-31", "Alimentación", "Gasto", "Banesco", "completed"],
                ["Buena", 10, "2026-12-03", "Alimentación", "Gasto", "Banesco", "completed"],
            ]),
            "USD"
        );

        expect(result.ok).toBeTruthy();
        if (!result.ok) {
            return;
        }
        expect(result.reading.snapshot.entries).toHaveLength(1);
        expect(result.reading.snapshot.entries[0]?.note).toBe("Buena");
        expect(result.reading.snapshot.unreadRowCount).toBe(4);
    });

    it("reads an Excel serial date and a text amount with a comma decimal", () => {
        const result = readTuCajaExport(
            xlsx([HEADER, ["Comida", "1.234,56", 46_359, "Alimentación", "Gasto", "Banesco", "completed"]]),
            "USD"
        );

        expect(result.ok).toBeTruthy();
        if (!result.ok) {
            return;
        }
        const [entry] = result.reading.snapshot.entries;
        expect(entry?.day).toBe("2026-12-03");
        expect(entry?.amount).toBe(1234.56);
    });

    it("answers notExport for unrelated headers and for CSV bytes", () => {
        expect(
            readTuCajaExport(
                xlsx([
                    ["Foo", "Bar"],
                    ["a", "b"],
                ]),
                "USD"
            )
        ).toStrictEqual({
            error: { kind: "notExport" },
            ok: false,
        });
        expect(readTuCajaExport(strToU8("Nombre,Monto\nAlimentación,60"), "USD")).toStrictEqual({
            error: { kind: "notExport" },
            ok: false,
        });
    });
});

describe("guessTuCajaCurrency", () => {
    it("matches whole words and phrases only", () => {
        expect(guessTuCajaCurrency("Efectivo")).toBeNull();
        expect(guessTuCajaCurrency("Efectivo dólares")).toBe("USD");
        expect(guessTuCajaCurrency("Cuenta Bancolombia")).toBe("COP");
        expect(guessTuCajaCurrency("Banesco $")).toBe("VES");
        expect(guessTuCajaCurrency("Zelle Banesco")).toBeNull();
    });
});

describe("withAccountCurrency", () => {
    it("rewrites one account and its entries", () => {
        const { snapshot } = readSample();
        const updated = withAccountCurrency(snapshot, "tucaja:account:1", "EUR");

        expect(updated.accounts.find((account) => account.uid === "tucaja:account:1")?.currency).toBe("EUR");
        expect(updated.accounts.find((account) => account.uid === "tucaja:account:0")?.currency).toBe("VES");
        for (const entry of updated.entries) {
            if (entry.accountUid === "tucaja:account:1") {
                expect(entry.currency).toBe("EUR");
            } else {
                expect(entry.currency).toBe("VES");
            }
        }
        expect(snapshot.accounts.find((account) => account.uid === "tucaja:account:1")?.currency).toBe("USD");
    });
});

describe("withAccountTarget", () => {
    const ledger: OutlayrLedgerState = {
        accounts: [],
        budgetCategoryIds: [],
        categories: [],
        currency: "USD",
        currencyChosen: true,
        entries: [],
        offsetAt: deviceOffset,
        presetLabel: (preset) => preset,
    };

    it("gives accounts merged into a changed destination their own account back", () => {
        const { snapshot } = readSample();
        const analysis = analyzeSnapshot(snapshot, ledger);
        const merged = {
            "tucaja:account:0": { accountKind: "asset", kind: "new" },
            "tucaja:account:1": { intoUid: "tucaja:account:0", kind: "merge" },
        } as const;

        const left = withAccountTarget(merged, "tucaja:account:0", { kind: "skip" }, null, analysis);
        const moved = withAccountTarget(merged, "tucaja:account:0", merged["tucaja:account:0"], "EUR", analysis);
        const same = withAccountTarget(merged, "tucaja:account:0", merged["tucaja:account:0"], "VES", analysis);

        expect(left["tucaja:account:1"]?.kind).toBe("new");
        expect(moved["tucaja:account:1"]?.kind).toBe("new");
        expect(same["tucaja:account:1"]?.kind).toBe("merge");
    });
});

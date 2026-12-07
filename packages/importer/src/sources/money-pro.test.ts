import { strToU8, zlibSync } from "fflate";
import { describe, expect, it } from "vite-plus/test";

import { readMoneyProReport } from "./money-pro";

type Font = "F1" | "F2";

type PageOp =
    | { kind: "line"; x0: number; x1: number; y: number }
    | { kind: "rect"; h: number; w: number; x: number; y: number }
    | { font: Font; kind: "text"; text: string; x: number; y: number };

interface PdfObject {
    body: string;
    data: Uint8Array | null;
}

const MAC_ROMAN: Readonly<Record<string, number>> = {
    Á: 0xe7,
    É: 0x83,
    Í: 0xea,
    Ó: 0xee,
    Ú: 0xf2,
    Ñ: 0x84,
    á: 0x87,
    é: 0x8e,
    í: 0x92,
    ó: 0x97,
    ú: 0x9c,
    ñ: 0x96,
    ü: 0x9f,
    "…": 0xc9,
};

const WIN_ANSI: Readonly<Record<string, number>> = {
    $: 0x21,
    "…": 0x85,
    "·": 0xb7,
};

function bytesOf(value: string, font: Font): number[] {
    return [...value].map((character) => {
        if (font === "F2") {
            return MAC_ROMAN[character] ?? character.codePointAt(0) ?? 63;
        }
        return WIN_ANSI[character] ?? character.codePointAt(0) ?? 63;
    });
}

function hexOf(bytes: readonly number[]): string {
    return bytes.map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function contentOf(ops: readonly PageOp[]): Uint8Array {
    const lines = ["q", "1 0 0 -1 0 792 cm"];
    for (const op of ops) {
        if (op.kind === "text") {
            lines.push(`BT /${op.font} 10 Tf 1 0 0 1 ${op.x} ${op.y} Tm <${hexOf(bytesOf(op.text, op.font))}> Tj ET`);
        } else if (op.kind === "line") {
            lines.push(`${op.x0} ${op.y} m ${op.x1} ${op.y} l S`);
        } else {
            lines.push(`${op.x} ${op.y} ${op.w} ${op.h} re f`);
        }
    }
    lines.push("Q");
    return strToU8(lines.join("\n"));
}

function serialize(objects: readonly PdfObject[]): Uint8Array {
    const parts: Uint8Array[] = [strToU8("%PDF-1.4\n")];
    for (const [index, object] of objects.entries()) {
        parts.push(strToU8(`${index + 1} 0 obj\n${object.body}`));
        if (object.data != null) {
            parts.push(strToU8("\nstream\n"), object.data, strToU8("\nendstream"));
        }
        parts.push(strToU8("\nendobj\n"));
    }
    parts.push(strToU8(`trailer\n<< /Root 1 0 R /Size ${objects.length + 1} >>\n%%EOF\n`));
    const total = parts.reduce((length, part) => length + part.length, 0);
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const part of parts) {
        bytes.set(part, offset);
        offset += part.length;
    }
    return bytes;
}

type StreamKind = "corrupt" | "flate" | "raw";

function buildPdf(pages: readonly (readonly PageOp[])[], kinds: readonly StreamKind[] = []): Uint8Array {
    const objects: PdfObject[] = [];
    const addText = (body: string): number => {
        objects.push({ body, data: null });
        return objects.length;
    };
    const addStream = (data: Uint8Array, kind: StreamKind = "flate"): number => {
        if (kind === "raw") {
            objects.push({ body: `<< /Length ${data.length} >>`, data });
            return objects.length;
        }
        if (kind === "corrupt") {
            const bad = strToU8("not a deflate stream");
            objects.push({ body: `<< /Length ${bad.length} /Filter /FlateDecode >>`, data: bad });
            return objects.length;
        }
        const packed = zlibSync(data);
        objects.push({ body: `<< /Length ${packed.length} /Filter /FlateDecode >>`, data: packed });
        return objects.length;
    };

    addText("");
    addText("");
    const cmap = [
        "/CIDInit /ProcSet findresource begin",
        "12 dict begin",
        "begincmap",
        "/CMapName /MoneyProTest def",
        "/CMapType 2 def",
        "1 begincodespacerange",
        "<00> <FF>",
        "endcodespacerange",
        "1 beginbfchar",
        "<21> <0024>",
        "endbfchar",
        "endcmap",
        "CMapName currentdict /CMap defineresource pop",
        "end",
        "end",
    ].join("\n");
    const cmapNumber = addStream(strToU8(cmap));
    const winAnsi = addText(
        `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding /ToUnicode ${cmapNumber} 0 R >>`
    );
    const macRoman = addText("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /MacRomanEncoding >>");
    const contents = pages.map((ops, index) => addStream(contentOf(ops), kinds[index] ?? "flate"));
    const pageNumbers = pages.map((_, index) =>
        addText(
            `<< /Type /Page /Parent 2 0 R /Contents ${contents[index]} 0 R /Resources << /Font << /F1 ${winAnsi} 0 R /F2 ${macRoman} 0 R >> >> >>`
        )
    );
    objects[0] = { body: "<< /Type /Catalog /Pages 2 0 R >>", data: null };
    objects[1] = {
        body: `<< /Type /Pages /Kids [${pageNumbers.map((number) => `${number} 0 R`).join(" ")}] /Count ${pages.length} /MediaBox [0 0 612 792] >>`,
        data: null,
    };
    return serialize(objects);
}

const LEFT = 36;
const RIGHT = 576;
const TRANSFER_ACCOUNT_X = 380;

function text(x: number, y: number, value: string, font: Font = "F1"): PageOp {
    return { font, kind: "text", text: value, x, y };
}

function rule(y: number): PageOp {
    return { kind: "line", x0: LEFT, x1: RIGHT, y };
}

function partialRule(y: number): PageOp {
    return { kind: "line", x0: TRANSFER_ACCOUNT_X, x1: RIGHT, y };
}

function ruleAt(x0: number, y: number): PageOp {
    return { kind: "line", x0, x1: x0 + RIGHT - LEFT, y };
}

function shifted(ops: readonly PageOp[], by: number): PageOp[] {
    return ops.map((op) => (op.kind === "text" ? { ...op, x: op.x + by } : op));
}

function entryRow(
    y: number,
    values: { account: string; amount: string; category: string; date: string; description: string; note: string },
    by = 0
): PageOp[] {
    return [
        text(36 + by, y, values.date),
        text(90 + by, y, values.note),
        text(110 + by, y, "Agente"),
        text(200 + by, y, values.category),
        text(300 + by, y, values.description),
        text(400 + by, y, values.account),
        text(500 + by, y, values.amount),
    ];
}

const ENTRY_COLUMNS = [36, 90, 110, 200, 300, 400] as const;
const TRANSFER_COLUMNS = [36, 90, 110, 300, 380] as const;

function header(kind: "entry" | "transfer", y: number): PageOp[] {
    if (kind === "transfer") {
        const cells = ["Fecha", "#", "Agente", "Descripción", "Cuenta", "Cantidad"];
        return cells.map((cell, index) => text(TRANSFER_COLUMNS[index] ?? 540, y, cell));
    }
    const cells = ["Fecha", "#", "Agente", "Categoría", "Descripción", "Cuenta", "Cantidad"];
    return cells.map((cell, index) => text(ENTRY_COLUMNS[index] ?? 540, y, cell));
}

const SAMPLE_PAGES: readonly (readonly PageOp[])[] = [
    [
        text(36, 40, "01/02/2026 - 28/02/2026"),
        text(280, 60, "Gasto"),
        ...header("entry", 80),
        rule(90),
        text(36, 104, "03/04/2026"),
        text(90, 104, "1"),
        text(110, 104, "María", "F2"),
        text(200, 104, "Alimentación", "F2"),
        text(300, 104, "Café", "F2"),
        text(400, 104, "Banco Central"),
        text(500, 104, "VES 4.200"),
        rule(120),
        text(36, 134, "03/04/2026"),
        text(90, 134, "2"),
        text(200, 134, "Comida"),
        text(300, 134, "Cena con"),
        text(300, 146, "amigos"),
        text(400, 134, "Banco Central"),
        text(500, 134, "VES 11.231,92"),
        rule(160),
        text(400, 180, "TOTAL"),
        text(500, 180, "VES 15.431,92"),
        text(280, 220, "Ingreso"),
        ...header("entry", 240),
        rule(250),
        text(36, 264, "03/03/2026"),
        text(90, 264, "3"),
        text(110, 264, "Acme"),
        text(200, 264, "Salario"),
        text(300, 264, "Salario"),
        text(400, 264, "Cuenta USD"),
        text(500, 264, "$1,234.50"),
        rule(280),
        text(280, 720, "Transferencia de dinero"),
    ],
    [
        ...header("transfer", 60),
        rule(70),
        text(110, 82, "María", "F2"),
        text(300, 82, "Ahorro"),
        text(TRANSFER_ACCOUNT_X, 82, "Banco Centr…"),
        text(500, 82, "VES 4.200"),
        partialRule(90),
        text(36, 94, "03/03/2026"),
        text(TRANSFER_ACCOUNT_X, 106, "Cuenta USD"),
        text(500, 106, "$ 20,00"),
        rule(118),
        text(TRANSFER_ACCOUNT_X, 132, "Ahorros USD"),
        text(500, 132, "USD 50,00"),
        partialRule(140),
        text(36, 144, "03/03/2026"),
        text(TRANSFER_ACCOUNT_X, 156, "Ahorros USD"),
        text(500, 156, "USD 50,00"),
        rule(168),
        text(280, 720, "Gasto"),
    ],
    [
        ...header("entry", 60),
        rule(70),
        text(36, 84, "03/02/2026"),
        text(90, 84, "4"),
        text(200, 84, "Transporte"),
        text(300, 84, "Metro"),
        text(400, 84, "Banco Central"),
        text(500, 84, "VES 100"),
        rule(100),
        text(36, 114, "03/02/2026"),
        text(90, 114, "4"),
        text(200, 114, "Transporte"),
        text(300, 114, "Metro"),
        text(400, 114, "Banco Central"),
        text(500, 114, "VES 100"),
        rule(130),
    ],
];

const SAMPLE = buildPdf(SAMPLE_PAGES);

function readSample(fallbackCurrency = "VES") {
    const result = readMoneyProReport(SAMPLE, fallbackCurrency);
    expect(result.ok).toBeTruthy();
    if (!result.ok) {
        throw new Error("sample did not read");
    }
    return result.snapshot;
}

describe("readMoneyProReport", () => {
    it("reads expenses, income and a cross-currency transfer across pages", () => {
        const snapshot = readSample();

        expect(
            snapshot.accounts.map(({ title, currency, position, uid }) => ({ currency, position, title, uid }))
        ).toStrictEqual([
            { currency: "VES", position: 0, title: "Banco Central", uid: "moneypro:account:0" },
            { currency: "USD", position: 1, title: "Cuenta USD", uid: "moneypro:account:1" },
        ]);
        expect(snapshot.entries).toHaveLength(5);
        expect(snapshot.unreadRowCount).toBe(1);
        expect(snapshot.defaultCurrency).toBe("VES");

        const cafe = snapshot.entries.find((entry) => entry.note === "María · Café");
        expect(cafe).toMatchObject({
            accountAmount: 4200,
            amount: 4200,
            currency: "VES",
            day: "2026-04-03",
            income: false,
        });
        const cena = snapshot.entries.find((entry) => entry.note === "Cena con amigos");
        expect(cena?.amount).toBe(11_231.92);
        expect(cena?.day).toBe("2026-04-03");
        const salario = snapshot.entries.find((entry) => entry.note === "Acme");
        expect(salario).toMatchObject({ amount: 1234.5, currency: "USD", day: "2026-03-03", income: true });
        expect(salario?.categoryUid).toBe("moneypro:category:income:0");

        const metro = snapshot.entries.filter((entry) => entry.note === "Metro");
        expect(metro).toHaveLength(2);
        expect(metro[0]?.amount).toBe(100);
        expect(metro[0]?.day).toBe("2026-02-03");

        expect(snapshot.categories.map(({ title, income }) => ({ income, title }))).toStrictEqual([
            { income: false, title: "Alimentación" },
            { income: false, title: "Comida" },
            { income: true, title: "Salario" },
            { income: false, title: "Transporte" },
        ]);

        expect(snapshot.transfers).toHaveLength(1);
        expect(snapshot.transfers[0]).toMatchObject({
            fromAccountUid: "moneypro:account:0",
            fromAmount: 4200,
            fromCurrency: "VES",
            note: "María · Ahorro",
            toAccountUid: "moneypro:account:1",
            toAmount: 20,
            toCurrency: "USD",
        });
    });

    it("keeps the report's newest-first order inside a day", () => {
        const snapshot = readSample();
        const metro = snapshot.entries.filter((entry) => entry.note === "Metro");
        expect(metro[0]?.createdAt).toBeGreaterThan(metro[1]?.createdAt ?? 0);
    });

    it("values bolivars at the middle of the nearest dollar transfers, not one mistyped leg", () => {
        const ops: PageOp[] = [
            text(36, 40, "01/01/2026 - 31/03/2026"),
            text(280, 60, "Gasto"),
            ...header("entry", 80),
            rule(90),
            ...entryRow(104, {
                account: "Banco Prueba",
                amount: "VES 5.000,00",
                category: "Comida",
                date: "20/01/2026",
                description: "Cena",
                note: "1",
            }),
            rule(118),
            text(280, 140, "Transferencia de dinero"),
            ...header("transfer", 160),
            rule(170),
        ];
        const legs = [
            ["19/01/2026", "VES 500,00"],
            ["20/01/2026", "VES 50.000,00"],
            ["22/01/2026", "VES 490,00"],
            ["25/03/2026", "VES 900,00"],
        ] as const;
        for (const [index, [date, bolivars]] of legs.entries()) {
            const y = 184 + index * 44;
            ops.push(
                text(36, y, date),
                text(90, y, String(index + 1)),
                text(300, y, "Cambio"),
                text(TRANSFER_ACCOUNT_X, y, "Caja"),
                text(500, y, "USD 1,00"),
                partialRule(y + 12),
                text(TRANSFER_ACCOUNT_X, y + 22, "Banco Prueba"),
                text(500, y + 22, bolivars),
                rule(y + 34)
            );
        }

        const result = readMoneyProReport(buildPdf([ops]), "USD");

        expect(result.ok && result.snapshot.entries.map((entry) => entry.defaultAmount)).toStrictEqual([10]);
    });

    it("uses month-first dates when day-first is impossible", () => {
        const pdf = buildPdf([
            [
                text(280, 60, "Gasto"),
                ...header("entry", 80),
                rule(90),
                text(36, 104, "12/25/2026"),
                text(90, 104, "1"),
                text(200, 104, "Regalo"),
                text(300, 104, "Pavo"),
                text(400, 104, "Banco Central"),
                text(500, 104, "VES 10"),
                rule(120),
            ],
        ]);
        const result = readMoneyProReport(pdf, "VES");
        expect(result.ok).toBeTruthy();
        if (!result.ok) {
            return;
        }
        expect(result.snapshot.entries[0]?.day).toBe("2026-12-25");
    });

    it("answers notExport for a PDF that is not a Money Pro report", () => {
        const pdf = buildPdf([[text(36, 100, "Hola mundo"), rule(120)]]);
        expect(readMoneyProReport(pdf, "VES")).toStrictEqual({ error: { kind: "notExport" }, ok: false });
    });

    it("refuses a report cut short anywhere, even after its last page", () => {
        for (const length of [200, SAMPLE.length - "%%EOF\n".length]) {
            expect(readMoneyProReport(SAMPLE.slice(0, length), "VES").ok).toBeFalsy();
        }
    });

    it("keeps an account ending in a digit out of the amount", () => {
        const pdf = buildPdf([
            [
                text(280, 60, "Gasto"),
                ...header("entry", 80),
                rule(90),
                text(36, 104, "03/04/2026"),
                text(90, 104, "1"),
                text(200, 104, "Comida"),
                text(300, 104, "Cena"),
                text(400, 104, "Savings"),
                text(412, 104, "2"),
                text(500, 104, "VES 15"),
                rule(120),
            ],
        ]);
        const result = readMoneyProReport(pdf, "VES");
        expect(result.ok).toBeTruthy();
        if (!result.ok) {
            return;
        }
        expect(result.snapshot.entries).toHaveLength(1);
        expect(result.snapshot.entries[0]).toMatchObject({ amount: 15, currency: "VES" });
        expect(result.snapshot.accounts[0]?.title).toBe("Savings 2");
    });

    it("reads a currency set in a run of its own, and skips one it can't resolve", () => {
        const row = { account: "Savings", category: "Comida", date: "03/04/2026", description: "Cena" };
        const pdf = buildPdf([
            [
                text(280, 60, "Gasto"),
                ...header("entry", 80),
                rule(90),
                ...entryRow(104, { ...row, amount: "USD", note: "1" }),
                text(530, 104, "15"),
                rule(120),
                ...entryRow(134, { ...row, amount: "\u00A3", note: "2" }),
                text(530, 134, "40"),
                rule(150),
            ],
        ]);
        const result = readMoneyProReport(pdf, "VES");
        expect(result.ok && result.snapshot.entries).toMatchObject([{ amount: 15, currency: "USD" }]);
        expect(result.ok && result.snapshot.accounts).toMatchObject([{ title: "Savings" }]);
        expect(result.ok && result.snapshot.unreadRowCount).toBe(1);
    });

    it("breaks an ambiguous date-order tie with the report's first line", () => {
        const pdf = buildPdf([
            [
                text(36, 40, "Jan 1, 2026 - Dec 31, 2026"),
                text(280, 60, "Expenses"),
                ...header("entry", 80),
                rule(90),
                ...entryRow(104, {
                    account: "Banco Central",
                    amount: "VES 10",
                    category: "Comida",
                    date: "03/04/2026",
                    description: "Cafe",
                    note: "1",
                }),
                rule(120),
                ...entryRow(134, {
                    account: "Banco Central",
                    amount: "VES 20",
                    category: "Comida",
                    date: "03/05/2026",
                    description: "Cena",
                    note: "2",
                }),
                rule(150),
            ],
        ]);
        const result = readMoneyProReport(pdf, "VES");
        expect(result.ok).toBeTruthy();
        if (!result.ok) {
            return;
        }
        expect(result.snapshot.entries.map((entry) => entry.day)).toStrictEqual(["2026-03-04", "2026-03-05"]);
    });

    it("uses each page's own margins for its rules", () => {
        const pdf = buildPdf([
            [
                text(280, 60, "Gasto"),
                ...header("entry", 80),
                rule(90),
                ...entryRow(104, {
                    account: "Banco Central",
                    amount: "VES 10",
                    category: "Comida",
                    date: "03/04/2026",
                    description: "Cafe",
                    note: "1",
                }),
                rule(120),
            ],
            [
                ...shifted(header("entry", 60), 24),
                ruleAt(LEFT + 24, 70),
                ...entryRow(
                    84,
                    {
                        account: "Banco Central",
                        amount: "VES 20",
                        category: "Comida",
                        date: "03/04/2026",
                        description: "Cena",
                        note: "2",
                    },
                    24
                ),
                ruleAt(LEFT + 24, 100),
                ...entryRow(
                    114,
                    {
                        account: "Banco Central",
                        amount: "VES 30",
                        category: "Comida",
                        date: "03/04/2026",
                        description: "Postre",
                        note: "3",
                    },
                    24
                ),
                ruleAt(LEFT + 24, 130),
            ],
        ]);
        const result = readMoneyProReport(pdf, "VES");
        expect(result.ok).toBeTruthy();
        if (!result.ok) {
            return;
        }
        expect(result.snapshot.entries.map((entry) => entry.amount)).toStrictEqual([10, 20, 30]);
    });

    it("reads a page whose content stream is not compressed", () => {
        const pdf = buildPdf(
            [
                [
                    text(280, 60, "Gasto"),
                    ...header("entry", 80),
                    rule(90),
                    ...entryRow(104, {
                        account: "Banco Central",
                        amount: "VES 10",
                        category: "Comida",
                        date: "03/04/2026",
                        description: "Cafe",
                        note: "1",
                    }),
                    rule(120),
                ],
            ],
            ["raw"]
        );
        const result = readMoneyProReport(pdf, "VES");
        expect(result.ok).toBeTruthy();
        if (!result.ok) {
            return;
        }
        expect(result.snapshot.entries).toHaveLength(1);
    });

    it("answers damaged when a page's content stream cannot be decoded", () => {
        const row = {
            account: "Banco Central",
            amount: "VES 10",
            category: "Comida",
            date: "03/04/2026",
            description: "Cafe",
            note: "1",
        };
        const pdf = buildPdf(
            [
                [text(280, 60, "Gasto"), ...header("entry", 80), rule(90), ...entryRow(104, row), rule(120)],
                [...header("entry", 60), rule(70), ...entryRow(84, row), rule(100)],
            ],
            ["flate", "corrupt"]
        );
        expect(readMoneyProReport(pdf, "VES")).toStrictEqual({ error: { kind: "damaged" }, ok: false });
    });

    it("reads a bare dollar as USD when the fallback's ISO code appears in the report", () => {
        const pdf = buildPdf([
            [
                text(280, 60, "Gasto"),
                ...header("entry", 80),
                rule(90),
                ...entryRow(104, {
                    account: "Cuenta USD",
                    amount: "USD 20",
                    category: "Comida",
                    date: "03/04/2026",
                    description: "Cafe",
                    note: "1",
                }),
                rule(120),
                ...entryRow(134, {
                    account: "Cuenta USD",
                    amount: "$5",
                    category: "Comida",
                    date: "03/04/2026",
                    description: "Propina",
                    note: "2",
                }),
                rule(150),
                ...entryRow(164, {
                    account: "Cuenta ARS",
                    amount: "ARS 100",
                    category: "Comida",
                    date: "03/04/2026",
                    description: "Factura",
                    note: "3",
                }),
                rule(180),
            ],
        ]);
        const result = readMoneyProReport(pdf, "ARS");
        expect(result.ok).toBeTruthy();
        if (!result.ok) {
            return;
        }
        expect(result.snapshot.entries.map((entry) => entry.currency)).toStrictEqual(["USD", "USD", "ARS"]);
    });
});

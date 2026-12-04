import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vite-plus/test";

import { readFirstXlsxSheet } from "./xlsx-read";

const NAMESPACES =
    'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';

function xlsx(files: Record<string, string>): Uint8Array {
    return zipSync(Object.fromEntries(Object.entries(files).map(([path, content]) => [path, strToU8(content)])));
}

function workbook(name: string, relationshipId: string): string {
    return `<?xml version="1.0" encoding="UTF-8"?><workbook ${NAMESPACES}><sheets><sheet name="${name}" sheetId="1" r:id="${relationshipId}"/></sheets></workbook>`;
}

function relationships(target: string): string {
    return `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="${target}"/></Relationships>`;
}

function sharedStrings(items: readonly string[]): string {
    return `<?xml version="1.0" encoding="UTF-8"?><sst ${NAMESPACES}>${items.map((item) => `<si>${item}</si>`).join("")}</sst>`;
}

function sheet(rowXml: string): string {
    return `<?xml version="1.0" encoding="UTF-8"?><worksheet ${NAMESPACES}><sheetData>${rowXml}</sheetData></worksheet>`;
}

function sharedCell(reference: string, index: number): string {
    return `<c r="${reference}" t="s"><v>${index}</v></c>`;
}

function inlineCell(reference: string, text: string): string {
    return `<c r="${reference}" t="inlineStr"><is><t>${text}</t></is></c>`;
}

describe("readFirstXlsxSheet", () => {
    it("reads plain and rich-text shared strings", () => {
        const bytes = xlsx({
            "xl/_rels/workbook.xml.rels": relationships("worksheets/sheet1.xml"),
            "xl/sharedStrings.xml": sharedStrings([
                "<t>Alimentación</t>",
                "<r><t>Ali</t></r><r><t>mentación</t></r>",
                '<t xml:space="preserve">  dos  </t>',
                "<r><t/></r><r><t>tres</t></r>",
            ]),
            "xl/workbook.xml": workbook("Transacciones", "rId1"),
            "xl/worksheets/sheet1.xml": sheet(
                `<row r="1">${sharedCell("A1", 0)}${sharedCell("B1", 1)}${sharedCell("C1", 2)}${sharedCell("D1", 3)}</row>`
            ),
        });

        expect(readFirstXlsxSheet(bytes)).toStrictEqual({
            ok: true,
            sheet: {
                name: "Transacciones",
                numericRows: [[false, false, false, false]],
                rows: [["Alimentación", "Alimentación", "  dos  ", "tres"]],
            },
        });
    });

    it("keeps shared string indexes after an empty item", () => {
        const bytes = xlsx({
            "xl/_rels/workbook.xml.rels": relationships("worksheets/sheet1.xml"),
            "xl/sharedStrings.xml": `<sst ${NAMESPACES}><si/><si><t>Gasto</t></si></sst>`,
            "xl/workbook.xml": workbook("Transacciones", "rId1"),
            "xl/worksheets/sheet1.xml": sheet(`<row r="1">${sharedCell("A1", 1)}</row>`),
        });

        expect(readFirstXlsxSheet(bytes)).toStrictEqual({
            ok: true,
            sheet: { name: "Transacciones", numericRows: [[false]], rows: [["Gasto"]] },
        });
    });

    it("reads inline strings, including rich text runs", () => {
        const bytes = xlsx({
            "xl/_rels/workbook.xml.rels": relationships("worksheets/sheet1.xml"),
            "xl/workbook.xml": workbook("Transacciones", "rId1"),
            "xl/worksheets/sheet1.xml": sheet(
                `<row r="1">${inlineCell("A1", "Payoneer")}<c r="B1" t="inlineStr"><is><r><t>Ali</t></r><r><t>mentación</t></r></is></c></row>`
            ),
        });

        expect(readFirstXlsxSheet(bytes)).toStrictEqual({
            ok: true,
            sheet: { name: "Transacciones", numericRows: [[false, false]], rows: [["Payoneer", "Alimentación"]] },
        });
    });

    it("decodes named and numeric entities", () => {
        const bytes = xlsx({
            "xl/_rels/workbook.xml.rels": relationships("worksheets/sheet1.xml"),
            "xl/sharedStrings.xml": sharedStrings([
                "<t>Categor&#237;a &amp; m&#xE1;s</t>",
                "<t>&lt;tag&gt; &quot;x&quot; &apos;y&apos;</t>",
            ]),
            "xl/workbook.xml": workbook("Transacciones", "rId1"),
            "xl/worksheets/sheet1.xml": sheet(`<row r="1">${sharedCell("A1", 0)}${sharedCell("B1", 1)}</row>`),
        });

        expect(readFirstXlsxSheet(bytes)).toStrictEqual({
            ok: true,
            sheet: {
                name: "Transacciones",
                numericRows: [[false, false]],
                rows: [["Categoría & más", `<tag> "x" 'y'`]],
            },
        });
    });

    it("places sparse cells by reference and keeps row order", () => {
        const bytes = xlsx({
            "xl/_rels/workbook.xml.rels": relationships("worksheets/sheet1.xml"),
            "xl/workbook.xml": workbook("Transacciones", "rId1"),
            "xl/worksheets/sheet1.xml": sheet(
                `<row r="1">${inlineCell("C1", "tercero")}${inlineCell("AA1", "veintisiete")}</row><row r="3">${inlineCell("A3", "fila tres")}</row>`
            ),
        });

        const result = readFirstXlsxSheet(bytes);
        expect(result.ok).toBeTruthy();
        if (!result.ok) {
            return;
        }
        expect(result.sheet.rows).toHaveLength(2);
        expect(result.sheet.rows[0]).toHaveLength(27);
        expect(result.sheet.rows[0]?.[2]).toBe("tercero");
        expect(result.sheet.rows[0]?.[26]).toBe("veintisiete");
        expect(result.sheet.rows[1]).toStrictEqual(["fila tres"]);
    });

    it("follows the workbook relationship to a sheet that is not sheet1", () => {
        const bytes = xlsx({
            "xl/_rels/workbook.xml.rels": relationships("/xl/worksheets/datos.xml"),
            "xl/workbook.xml": workbook("Datos", "rId1"),
            "xl/worksheets/datos.xml": sheet(`<row r="1">${inlineCell("A1", "desde datos")}</row>`),
        });

        expect(readFirstXlsxSheet(bytes)).toStrictEqual({
            ok: true,
            sheet: { name: "Datos", numericRows: [[false]], rows: [["desde datos"]] },
        });
    });

    it("answers notXlsx for plain bytes", () => {
        expect(readFirstXlsxSheet(strToU8("Nombre,Monto\nAlimentación,60"))).toStrictEqual({
            ok: false,
            reason: "notXlsx",
        });
    });

    it("answers damaged when the referenced sheet is missing", () => {
        const bytes = xlsx({
            "xl/_rels/workbook.xml.rels": relationships("worksheets/missing.xml"),
            "xl/workbook.xml": workbook("Transacciones", "rId1"),
        });

        expect(readFirstXlsxSheet(bytes)).toStrictEqual({ ok: false, reason: "damaged" });
    });

    it("answers damaged for a cell past Excel's last column instead of padding the row to it", () => {
        const bytes = xlsx({
            "xl/_rels/workbook.xml.rels": relationships("worksheets/sheet1.xml"),
            "xl/workbook.xml": workbook("Transacciones", "rId1"),
            "xl/worksheets/sheet1.xml": sheet(`<row r="1">${inlineCell("XFE1", "x")}</row>`),
        });
        const last = xlsx({
            "xl/_rels/workbook.xml.rels": relationships("worksheets/sheet1.xml"),
            "xl/workbook.xml": workbook("Transacciones", "rId1"),
            "xl/worksheets/sheet1.xml": sheet(`<row r="1">${inlineCell("XFD1", "x")}</row>`),
        });

        expect(readFirstXlsxSheet(bytes)).toStrictEqual({ ok: false, reason: "damaged" });
        expect(readFirstXlsxSheet(last)).toMatchObject({ ok: true });
    });

    it("reads the Tu Caja header and a row with a numeric amount", () => {
        const bytes = xlsx({
            "xl/_rels/workbook.xml.rels": relationships("worksheets/sheet1.xml"),
            "xl/sharedStrings.xml": sharedStrings([
                "<t>Nombre</t>",
                "<t>Monto</t>",
                "<t>Fecha</t>",
                "<t>Categoría</t>",
                "<t>Tipo</t>",
                "<t>Cuenta</t>",
                "<t>Estado</t>",
                "<t>Alimentación</t>",
                "<t>2026-12-03</t>",
                "<t>Alimentación</t>",
                "<t>Gasto</t>",
                "<t>Payoneer</t>",
                "<t>completed</t>",
            ]),
            "xl/workbook.xml": workbook("Transacciones", "rId1"),
            "xl/worksheets/sheet1.xml": sheet(
                `<row r="1">${["A", "B", "C", "D", "E", "F", "G"].map((column, index) => sharedCell(`${column}1`, index)).join("")}</row><row r="2">${sharedCell("A2", 7)}<c r="B2" s="2"><v>60</v></c>${sharedCell("C2", 8)}${sharedCell("D2", 9)}${sharedCell("E2", 10)}${sharedCell("F2", 11)}${sharedCell("G2", 12)}</row>`
            ),
        });

        expect(readFirstXlsxSheet(bytes)).toStrictEqual({
            ok: true,
            sheet: {
                name: "Transacciones",
                numericRows: [
                    [false, false, false, false, false, false, false],
                    [false, true, false, false, false, false, false],
                ],
                rows: [
                    ["Nombre", "Monto", "Fecha", "Categoría", "Tipo", "Cuenta", "Estado"],
                    ["Alimentación", "60", "2026-12-03", "Alimentación", "Gasto", "Payoneer", "completed"],
                ],
            },
        });
    });
});

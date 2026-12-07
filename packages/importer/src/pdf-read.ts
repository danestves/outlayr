import { inflateSync, unzlibSync } from "fflate";

export interface PdfRun {
    x: number;
    y: number;
    text: string;
}

export interface PdfRule {
    x0: number;
    x1: number;
    y: number;
}

export interface PdfPage {
    runs: PdfRun[];
    rules: PdfRule[];
}

export type PdfReadResult = { ok: true; pages: PdfPage[] } | { ok: false; reason: "notPdf" | "damaged" | "tooLarge" };

type PdfValue =
    | { kind: "array"; items: PdfValue[] }
    | { kind: "boolean"; value: boolean }
    | { kind: "dict"; entries: Map<string, PdfValue> }
    | { kind: "name"; value: string }
    | { kind: "null" }
    | { kind: "number"; value: number }
    | { kind: "ref"; num: number }
    | { kind: "string"; bytes: Uint8Array };

interface PdfObject {
    stream: Uint8Array | null;
    value: PdfValue;
}

interface Matrix {
    a: number;
    b: number;
    c: number;
    d: number;
    e: number;
    f: number;
}

interface Point {
    x: number;
    y: number;
}

interface StreamSlice {
    data: Uint8Array;
    end: number;
}

interface FontDecoder {
    decode: (bytes: Uint8Array) => string;
}

const MAX_INFLATED_BYTES = 50 * 1024 * 1024;
const CHUNK = 0x20_00;
const NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)$/u;
const OBJECT_HEADER = /(\d+)[\0\t\n\f\r ]+(\d+)[\0\t\n\f\r ]+obj\b/gu;
const ARRAY_PAIR = /<\s*([\da-f]+)\s*>\s*<\s*([\da-f]+)\s*>/giu;
const RANGE_ENTRY = /<\s*([\da-f]+)\s*>\s*<\s*([\da-f]+)\s*>\s*(?:<\s*([\da-f]+)\s*>|\[([\s\S]*?)\])/giu;
const RANGE_TARGET = /<\s*([\da-f]+)\s*>/giu;
const HEX = /^[\da-f]$/iu;

const IDENTITY: Matrix = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };

function isWhite(code: number): boolean {
    return code === 0 || code === 9 || code === 10 || code === 12 || code === 13 || code === 32;
}

function isDelimiter(code: number): boolean {
    return (
        code === 0x28 ||
        code === 0x29 ||
        code === 0x3c ||
        code === 0x3e ||
        code === 0x5b ||
        code === 0x5d ||
        code === 0x7b ||
        code === 0x7d ||
        code === 0x2f ||
        code === 0x25
    );
}

function codeAt(text: string, index: number): number {
    return text.codePointAt(index) ?? 0;
}

function latin1(bytes: Uint8Array): string {
    if (bytes.length <= CHUNK) {
        return String.fromCodePoint(...bytes);
    }
    let text = "";
    for (let index = 0; index < bytes.length; index += CHUNK) {
        text += String.fromCodePoint(...bytes.subarray(index, index + CHUNK));
    }
    return text;
}

function bytesOf(text: string): Uint8Array {
    const bytes = new Uint8Array(text.length);
    for (let index = 0; index < text.length; index += 1) {
        bytes[index] = codeAt(text, index);
    }
    return bytes;
}

function hexBytes(hex: string): Uint8Array {
    const digits: number[] = [];
    for (const character of hex) {
        if (HEX.test(character)) {
            digits.push(Number.parseInt(character, 16));
        }
    }
    if (digits.length % 2 === 1) {
        digits.push(0);
    }
    const bytes = new Uint8Array(digits.length / 2);
    for (let index = 0; index < digits.length; index += 2) {
        bytes[index / 2] = (digits[index] ?? 0) * 16 + (digits[index + 1] ?? 0);
    }
    return bytes;
}

function utf16be(bytes: Uint8Array): string {
    if (bytes.length === 1) {
        return String.fromCodePoint(bytes[0] ?? 0);
    }
    let text = "";
    for (let index = 0; index + 1 < bytes.length; index += 2) {
        text += String.fromCodePoint((bytes[index] ?? 0) * 256 + (bytes[index + 1] ?? 0));
    }
    return text;
}

class ValueReader {
    pos: number;
    private readonly text: string;

    constructor(text: string, pos: number) {
        this.text = text;
        this.pos = pos;
    }

    skip(): void {
        const { text } = this;
        while (this.pos < text.length) {
            const code = codeAt(text, this.pos);
            if (isWhite(code)) {
                this.pos += 1;
            } else if (code === 0x25) {
                while (this.pos < text.length && codeAt(text, this.pos) !== 10) {
                    this.pos += 1;
                }
            } else {
                return;
            }
        }
    }

    read(): PdfValue | null {
        this.skip();
        const { text } = this;
        if (this.pos >= text.length) {
            return null;
        }
        const code = codeAt(text, this.pos);
        if (code === 0x2f) {
            return { kind: "name", value: this.readName() };
        }
        if (code === 0x28) {
            return { kind: "string", bytes: this.readLiteral() };
        }
        if (code === 0x5b) {
            return { kind: "array", items: this.readArray() };
        }
        if (code === 0x3c) {
            return codeAt(text, this.pos + 1) === 0x3c
                ? { entries: this.readDict(), kind: "dict" }
                : { bytes: this.readHex(), kind: "string" };
        }
        const start = this.pos;
        while (this.pos < text.length) {
            const next = codeAt(text, this.pos);
            if (isWhite(next) || isDelimiter(next)) {
                break;
            }
            this.pos += 1;
        }
        if (start === this.pos) {
            this.pos += 1;
            return null;
        }
        const token = text.slice(start, this.pos);
        if (token === "true") {
            return { kind: "boolean", value: true };
        }
        if (token === "false") {
            return { kind: "boolean", value: false };
        }
        if (token === "null") {
            return { kind: "null" };
        }
        if (!NUMBER.test(token)) {
            return null;
        }
        const value = Number(token);
        if (!Number.isInteger(value)) {
            return { kind: "number", value };
        }
        const after = this.pos;
        const second = this.readInteger();
        if (second != null) {
            this.skip();
            if (codeAt(text, this.pos) === 0x52 && !this.isRegular(this.pos + 1)) {
                this.pos += 1;
                return { kind: "ref", num: value };
            }
        }
        this.pos = after;
        return { kind: "number", value };
    }

    private isRegular(at: number): boolean {
        if (at >= this.text.length) {
            return false;
        }
        const code = codeAt(this.text, at);
        return !isWhite(code) && !isDelimiter(code);
    }

    private readInteger(): number | null {
        this.skip();
        const start = this.pos;
        if (codeAt(this.text, start) === 0x2d) {
            this.pos += 1;
        }
        while (
            this.pos < this.text.length &&
            codeAt(this.text, this.pos) >= 0x30 &&
            codeAt(this.text, this.pos) <= 0x39
        ) {
            this.pos += 1;
        }
        if (this.pos === start) {
            return null;
        }
        return Number(this.text.slice(start, this.pos));
    }

    private readName(): string {
        this.pos += 1;
        let name = "";
        while (this.pos < this.text.length) {
            const code = codeAt(this.text, this.pos);
            if (isWhite(code) || isDelimiter(code)) {
                break;
            }
            if (code === 0x23 && this.pos + 2 < this.text.length) {
                const hex = this.text.slice(this.pos + 1, this.pos + 3);
                if (/^[\da-f]{2}$/iu.test(hex)) {
                    name += String.fromCodePoint(Number.parseInt(hex, 16));
                    this.pos += 3;
                    continue;
                }
            }
            name += this.text.charAt(this.pos);
            this.pos += 1;
        }
        return name;
    }

    private readLiteral(): Uint8Array {
        this.pos += 1;
        const bytes: number[] = [];
        let depth = 1;
        while (this.pos < this.text.length) {
            const code = codeAt(this.text, this.pos);
            this.pos += 1;
            if (code === 0x5c) {
                const escaped = codeAt(this.text, this.pos);
                this.pos += 1;
                if (escaped === 0x6e) {
                    bytes.push(10);
                } else if (escaped === 0x72) {
                    bytes.push(13);
                } else if (escaped === 0x74) {
                    bytes.push(9);
                } else if (escaped === 0x62) {
                    bytes.push(8);
                } else if (escaped === 0x66) {
                    bytes.push(12);
                } else if (escaped === 0x0d) {
                    if (codeAt(this.text, this.pos) === 0x0a) {
                        this.pos += 1;
                    }
                } else if (escaped === 0x0a) {
                    continue;
                } else if (escaped >= 0x30 && escaped <= 0x37) {
                    let octal = escaped - 0x30;
                    for (let count = 1; count < 3; count += 1) {
                        const digit = codeAt(this.text, this.pos);
                        if (digit < 0x30 || digit > 0x37) {
                            break;
                        }
                        octal = octal * 8 + (digit - 0x30);
                        this.pos += 1;
                    }
                    bytes.push(octal % 256);
                } else {
                    bytes.push(escaped);
                }
                continue;
            }
            if (code === 0x28) {
                depth += 1;
            } else if (code === 0x29) {
                depth -= 1;
                if (depth === 0) {
                    break;
                }
            }
            bytes.push(code);
        }
        return Uint8Array.from(bytes);
    }

    private readHex(): Uint8Array {
        this.pos += 1;
        const start = this.pos;
        while (this.pos < this.text.length && codeAt(this.text, this.pos) !== 0x3e) {
            this.pos += 1;
        }
        const body = this.text.slice(start, this.pos);
        if (this.pos < this.text.length) {
            this.pos += 1;
        }
        return hexBytes(body);
    }

    private readArray(): PdfValue[] {
        this.pos += 1;
        const items: PdfValue[] = [];
        while (this.pos < this.text.length) {
            this.skip();
            if (codeAt(this.text, this.pos) === 0x5d) {
                this.pos += 1;
                break;
            }
            const value = this.read();
            if (value == null) {
                if (this.pos >= this.text.length) {
                    break;
                }
                continue;
            }
            items.push(value);
        }
        return items;
    }

    private readDict(): Map<string, PdfValue> {
        this.pos += 2;
        const entries = new Map<string, PdfValue>();
        while (this.pos < this.text.length) {
            this.skip();
            if (this.text.startsWith(">>", this.pos)) {
                this.pos += 2;
                break;
            }
            const key = this.read();
            if (key?.kind !== "name") {
                if (key == null) {
                    this.pos += 1;
                    continue;
                }
                break;
            }
            const value = this.read();
            if (value == null) {
                break;
            }
            entries.set(key.value, value);
        }
        return entries;
    }
}

function skipWhitespace(text: string, from: number): number {
    let pos = from;
    while (pos < text.length && isWhite(codeAt(text, pos))) {
        pos += 1;
    }
    return pos;
}

function dictGet(value: PdfValue | undefined, key: string): PdfValue | undefined {
    return value?.kind === "dict" ? value.entries.get(key) : undefined;
}

function nameOf(value: PdfValue | undefined): string | null {
    return value?.kind === "name" ? value.value : null;
}

function numberOf(value: PdfValue | undefined): number | null {
    return value?.kind === "number" && Number.isFinite(value.value) ? value.value : null;
}

function concat(first: Matrix, second: Matrix): Matrix {
    return {
        a: first.a * second.a + first.b * second.c,
        b: first.a * second.b + first.b * second.d,
        c: first.c * second.a + first.d * second.c,
        d: first.c * second.b + first.d * second.d,
        e: first.e * second.a + first.f * second.c + second.e,
        f: first.e * second.b + first.f * second.d + second.f,
    };
}

function apply(matrix: Matrix, x: number, y: number): Point {
    return { x: matrix.a * x + matrix.c * y + matrix.e, y: matrix.b * x + matrix.d * y + matrix.f };
}

function translate(x: number, y: number): Matrix {
    return { a: 1, b: 0, c: 0, d: 1, e: x, f: y };
}

const EM_DASH = String.fromCodePoint(0x20_14);

const WIN_ANSI_SPECIALS = [
    "\u20AC",
    "\uFFFD",
    "\u201A",
    "\u0192",
    "\u201E",
    "\u2026",
    "\u2020",
    "\u2021",
    "\u02C6",
    "\u2030",
    "\u0160",
    "\u2039",
    "\u0152",
    "\uFFFD",
    "\u017D",
    "\uFFFD",
    "\uFFFD",
    "\u2018",
    "\u2019",
    "\u201C",
    "\u201D",
    "\u2022",
    "\u2013",
    EM_DASH,
    "\u02DC",
    "\u2122",
    "\u0161",
    "\u203A",
    "\u0153",
    "\uFFFD",
    "\u017E",
    "\u0178",
] as const;

const MAC_ROMAN_UPPER =
    `\u00C4\u00C5\u00C7\u00C9\u00D1\u00D6\u00DC\u00E1` +
    `\u00E0\u00E2\u00E4\u00E3\u00E5\u00E7\u00E9\u00E8` +
    `\u00EA\u00EB\u00ED\u00EC\u00EE\u00EF\u00F1\u00F3` +
    `\u00F2\u00F4\u00F6\u00F5\u00FA\u00F9\u00FB\u00FC` +
    `\u2020\u00B0\u00A2\u00A3\u00A7\u2022\u00B6\u00DF` +
    `\u00AE\u00A9\u2122\u00B4\u00A8\u2260\u00C6\u00D8` +
    `\u221E\u00B1\u2264\u2265\u00A5\u00B5\u2202\u2211` +
    `\u220F\u03C0\u222B\u00AA\u00BA\u03A9\u00E6\u00F8` +
    `\u00BF\u00A1\u00AC\u221A\u0192\u2248\u2206\u00AB` +
    `\u00BB\u2026\u00A0\u00C0\u00C3\u00D5\u0152\u0153` +
    `\u2013${EM_DASH}\u201C\u201D\u2018\u2019\u00F7\u25CA` +
    `\u00FF\u0178\u2044\u20AC\u2039\u203A\uFB01\uFB02` +
    `\u2021\u00B7\u201A\u201E\u2030\u00C2\u00CA\u00C1` +
    `\u00CB\u00C8\u00CD\u00CE\u00CF\u00CC\u00D3\u00D4` +
    `\uF8FF\u00D2\u00DA\u00DB\u00D9\u0131\u02C6\u02DC` +
    `\u00AF\u02D8\u02D9\u02DA\u00B8\u02DD\u02DB\u02C7`;

const WIN_ANSI: readonly string[] = Array.from({ length: 256 }, (_, code) => {
    if (code >= 0x20 && code < 0x7f) {
        return String.fromCodePoint(code);
    }
    if (code >= 0x80 && code < 0xa0) {
        return WIN_ANSI_SPECIALS[code - 0x80] ?? "\uFFFD";
    }
    if (code >= 0xa0) {
        return String.fromCodePoint(code);
    }
    return "\uFFFD";
});

const MAC_ROMAN: readonly string[] = Array.from({ length: 256 }, (_, code) => {
    if (code >= 0x20 && code < 0x7f) {
        return String.fromCodePoint(code);
    }
    if (code >= 0x80) {
        return MAC_ROMAN_UPPER.at(code - 0x80) ?? "\uFFFD";
    }
    return "\uFFFD";
});

const DEFAULT_FONT: FontDecoder = {
    decode: (bytes) => {
        let text = "";
        for (const byte of bytes) {
            text += WIN_ANSI[byte] ?? "\uFFFD";
        }
        return text;
    },
};

const MAX_CMAP_ENTRIES = 65_536;

function parseCMap(text: string): Map<number, string> {
    const map = new Map<number, string>();
    for (const block of text.matchAll(/beginbfchar([\s\S]*?)endbfchar/gu)) {
        for (const mapping of (block[1] ?? "").matchAll(ARRAY_PAIR)) {
            if (map.size >= MAX_CMAP_ENTRIES) {
                break;
            }
            const source = hexBytes(mapping[1] ?? "");
            const target = hexBytes(mapping[2] ?? "");
            if (source.length === 0) {
                continue;
            }
            const code = source.length >= 2 ? (source[0] ?? 0) * 256 + (source[1] ?? 0) : (source[0] ?? 0);
            map.set(code, utf16be(target));
        }
    }
    for (const block of text.matchAll(/beginbfrange([\s\S]*?)endbfrange/gu)) {
        for (const entry of (block[1] ?? "").matchAll(RANGE_ENTRY)) {
            const startBytes = hexBytes(entry[1] ?? "");
            const endBytes = hexBytes(entry[2] ?? "");
            if (startBytes.length === 0 || endBytes.length === 0) {
                continue;
            }
            const start =
                startBytes.length >= 2 ? (startBytes[0] ?? 0) * 256 + (startBytes[1] ?? 0) : (startBytes[0] ?? 0);
            const end = endBytes.length >= 2 ? (endBytes[0] ?? 0) * 256 + (endBytes[1] ?? 0) : (endBytes[0] ?? 0);
            const last = Math.min(end, start + MAX_CMAP_ENTRIES - 1);
            const arrayBody = entry.at(4);
            if (arrayBody != null) {
                const targets = [...arrayBody.matchAll(RANGE_TARGET)].map((match) => utf16be(hexBytes(match[1] ?? "")));
                for (let code = start; code <= last; code += 1) {
                    if (map.size >= MAX_CMAP_ENTRIES) {
                        break;
                    }
                    const target = targets[code - start];
                    if (target != null) {
                        map.set(code, target);
                    }
                }
                continue;
            }
            const base = utf16be(hexBytes(entry[3] ?? ""));
            for (let code = start; code <= last; code += 1) {
                if (map.size >= MAX_CMAP_ENTRIES) {
                    break;
                }
                map.set(code, increment(base, code - start));
            }
        }
    }
    return map;
}

function increment(text: string, delta: number): string {
    if (text.length === 0) {
        return text;
    }
    const last = codeAt(text, text.length - 1);
    return text.slice(0, -1) + String.fromCodePoint(last + delta);
}

function singleLetter(name: string): string | null {
    if (name.length === 1 && /[A-Za-z]/u.test(name)) {
        return name;
    }
    const match = /^uni([\dA-Fa-f]{4})$/u.exec(name);
    return match == null ? null : String.fromCodePoint(Number.parseInt(match[1] ?? "0", 16));
}

class PdfSource {
    private readonly text: string;
    private readonly objects = new Map<number, PdfObject>();
    private readonly fontCache = new Map<PdfValue, FontDecoder>();
    private inflatedBytes = 0;
    private tooLarge = false;
    private damaged = false;
    private encrypted = false;

    constructor(text: string) {
        this.text = text;
    }

    scan(): void {
        let cursor = 0;
        while (cursor < this.text.length) {
            OBJECT_HEADER.lastIndex = cursor;
            const header = OBJECT_HEADER.exec(this.text);
            if (header == null) {
                return;
            }
            const objectNumber = Number(header[1]);
            const reader = new ValueReader(this.text, OBJECT_HEADER.lastIndex);
            const value = reader.read();
            if (value == null) {
                cursor = OBJECT_HEADER.lastIndex;
                continue;
            }
            let stream: Uint8Array | null = null;
            let end = reader.pos;
            const afterValue = skipWhitespace(this.text, reader.pos);
            if (this.text.startsWith("stream", afterValue)) {
                const read = this.readStream(value, afterValue + 6);
                const { data, end: streamEnd } = read;
                stream = data;
                end = streamEnd;
            }
            this.objects.set(objectNumber, { stream, value });
            if (value.kind === "dict" && value.entries.has("Encrypt")) {
                this.encrypted = true;
            }
            cursor = end;
        }
    }

    expandObjectStreams(): void {
        for (const object of this.objects.values()) {
            const type = nameOf(dictGet(object.value, "Type"));
            if (type !== "ObjStm") {
                continue;
            }
            const data = this.decode(object);
            if (data == null || data === "tooLarge") {
                continue;
            }
            const text = latin1(data);
            const count = numberOf(dictGet(object.value, "N"));
            const first = numberOf(dictGet(object.value, "First"));
            if (count == null || first == null) {
                continue;
            }
            const reader = new ValueReader(text, 0);
            const offsets: number[] = [];
            for (let index = 0; index < count; index += 1) {
                const number = reader.read();
                const offset = reader.read();
                if (number?.kind !== "number" || offset?.kind !== "number") {
                    break;
                }
                offsets.push(number.value, offset.value);
            }
            for (let index = 0; index < offsets.length; index += 2) {
                const objectNumber = offsets[index];
                const offset = offsets[index + 1];
                if (objectNumber == null || offset == null || this.objects.has(objectNumber)) {
                    continue;
                }
                const value = new ValueReader(text, first + offset).read();
                if (value != null) {
                    this.objects.set(objectNumber, { stream: null, value });
                }
            }
        }
    }

    pages(): PdfPage[] {
        const catalog = this.catalog();
        if (catalog == null) {
            return [];
        }
        const pages: PdfPage[] = [];
        const visited = new Set<number>();
        const inherited: Inherited = {};
        const pagesValue = dictGet(catalog, "Pages");
        if (pagesValue != null) {
            this.walkPages(pagesValue, inherited, visited, pages);
        }
        return pages;
    }

    get isEncrypted(): boolean {
        return this.encrypted || /trailer[\s\S]{0,8192}?\/Encrypt\b/u.test(this.text);
    }

    get overflowed(): boolean {
        return this.tooLarge;
    }

    get broken(): boolean {
        return this.damaged;
    }

    private catalog(): PdfValue | null {
        for (const object of this.objects.values()) {
            if (nameOf(dictGet(object.value, "Type")) === "Catalog") {
                return object.value;
            }
        }
        return null;
    }

    private resolve(value: PdfValue | undefined): PdfValue | undefined {
        return value?.kind === "ref" ? this.objects.get(value.num)?.value : value;
    }

    private resolveArray(value: PdfValue | undefined): PdfValue[] {
        const resolved = this.resolve(value);
        return resolved?.kind === "array" ? resolved.items : [];
    }

    private walkPages(value: PdfValue, inherited: Inherited, visited: Set<number>, pages: PdfPage[]): void {
        let node = value;
        if (node.kind === "ref") {
            if (visited.has(node.num)) {
                return;
            }
            visited.add(node.num);
            const resolved = this.resolve(node);
            if (resolved == null) {
                return;
            }
            node = resolved;
        }
        if (node.kind !== "dict") {
            return;
        }
        const next: Inherited = {
            mediaBox: dictGet(node, "MediaBox") ?? inherited.mediaBox,
            resources: dictGet(node, "Resources") ?? inherited.resources,
        };
        const type = nameOf(dictGet(node, "Type"));
        const kids = dictGet(node, "Kids");
        if (type === "Pages" || (type !== "Page" && kids != null)) {
            for (const kid of this.resolveArray(kids)) {
                this.walkPages(kid, next, visited, pages);
            }
            return;
        }
        pages.push(this.renderPage(node, next));
    }

    private renderPage(page: PdfValue, inherited: Inherited): PdfPage {
        const box = this.resolveArray(inherited.mediaBox).flatMap((item) => {
            const resolved = this.resolve(item);
            return resolved?.kind === "number" ? [resolved.value] : [];
        });
        const top = box.length >= 4 ? (box[3] ?? 792) : 792;
        const resources = this.resolve(inherited.resources);
        const fontEntries = dictGet(resources ?? undefined, "Font");
        const contents = dictGet(page, "Contents");
        let parts: PdfValue[] = [];
        if (contents?.kind === "array") {
            parts = contents.items;
        } else if (contents != null) {
            parts = [contents];
        }
        const chunks: Uint8Array[] = [];
        for (const part of parts) {
            const stream = this.contentOf(part);
            if (stream === "tooLarge") {
                this.tooLarge = true;
                return { rules: [], runs: [] };
            }
            if (stream === "damaged") {
                this.damaged = true;
                return { rules: [], runs: [] };
            }
            chunks.push(stream);
        }
        const joined = new Uint8Array(chunks.reduce((total, chunk) => total + chunk.length + 1, 0));
        let offset = 0;
        for (const chunk of chunks) {
            joined.set(chunk, offset);
            offset += chunk.length;
            joined[offset] = 10;
            offset += 1;
        }
        return this.interpret(latin1(joined), fontEntries, top);
    }

    private streamOf(value: PdfValue | undefined): Uint8Array | null {
        const resolved = value?.kind === "ref" ? this.objects.get(value.num) : undefined;
        const object = resolved ?? (value == null ? undefined : { stream: null, value });
        if (object == null) {
            return null;
        }
        const decoded = this.decode(object);
        return decoded == null || decoded === "tooLarge" ? null : decoded;
    }

    private readStream(dict: PdfValue, afterKeyword: number): StreamSlice {
        let start = afterKeyword;
        if (codeAt(this.text, start) === 0x0d) {
            start += 1;
        }
        if (codeAt(this.text, start) === 0x0a) {
            start += 1;
        }
        let length: number | null = null;
        const declared = dictGet(dict, "Length");
        if (declared?.kind === "number") {
            length = Math.floor(declared.value);
        } else if (declared?.kind === "ref") {
            length = numberOf(this.objects.get(declared.num)?.value) ?? null;
            if (length != null) {
                length = Math.floor(length);
            }
        }
        if (length != null && length >= 0) {
            const afterData = skipWhitespace(this.text, start + length);
            if (this.text.startsWith("endstream", afterData)) {
                return {
                    data: bytesOf(this.text.slice(start, start + length)),
                    end: Math.min(afterData + 9, this.text.length),
                };
            }
        }
        let found = this.text.indexOf("endstream", start);
        if (found === -1) {
            found = this.text.length;
        }
        let dataEnd = found;
        if (codeAt(this.text, dataEnd - 1) === 0x0a) {
            dataEnd -= 1;
        }
        if (codeAt(this.text, dataEnd - 1) === 0x0d) {
            dataEnd -= 1;
        }
        return {
            data: bytesOf(this.text.slice(start, dataEnd)),
            end: Math.min(found + 9, this.text.length),
        };
    }

    private decode(object: PdfObject): Uint8Array | "tooLarge" | null {
        if (object.stream == null) {
            return null;
        }
        const filter = this.resolve(dictGet(object.value, "Filter"));
        let filters: string[] = [];
        if (filter?.kind === "name") {
            filters = [filter.value];
        } else if (filter?.kind === "array") {
            filters = filter.items.flatMap((item) => {
                const resolved = this.resolve(item);
                return resolved?.kind === "name" ? [resolved.value] : [];
            });
        }
        const remaining = MAX_INFLATED_BYTES - this.inflatedBytes;
        if (filters.length === 0) {
            if (object.stream.length > remaining) {
                this.tooLarge = true;
                return "tooLarge";
            }
            this.inflatedBytes += object.stream.length;
            return object.stream;
        }
        for (const name of filters) {
            if (name !== "FlateDecode" && name !== "Fl") {
                return null;
            }
        }
        if (remaining <= 0) {
            this.tooLarge = true;
            return "tooLarge";
        }
        let capacity = Math.min(remaining + 1, Math.max(0x1_00_00, object.stream.length * 6));
        for (;;) {
            const out = new Uint8Array(capacity);
            let result: Uint8Array;
            try {
                result = unzlibSync(object.stream, { out });
            } catch {
                try {
                    result = inflateSync(object.stream, { out });
                } catch {
                    return null;
                }
            }
            if (result.length < capacity) {
                if (result.length > remaining) {
                    this.tooLarge = true;
                    return "tooLarge";
                }
                this.inflatedBytes += result.length;
                return result;
            }
            if (capacity > remaining) {
                this.tooLarge = true;
                return "tooLarge";
            }
            capacity = Math.min(remaining + 1, capacity * 4);
        }
    }

    private contentOf(value: PdfValue | undefined): Uint8Array | "tooLarge" | "damaged" {
        const resolved = value?.kind === "ref" ? this.objects.get(value.num) : undefined;
        const object = resolved ?? (value == null ? undefined : { stream: null, value });
        if (object == null) {
            return "damaged";
        }
        const decoded = this.decode(object);
        if (decoded === "tooLarge") {
            return "tooLarge";
        }
        return decoded ?? "damaged";
    }

    private fontFor(value: PdfValue | undefined): FontDecoder {
        const font = this.resolve(value);
        if (font?.kind !== "dict") {
            return DEFAULT_FONT;
        }
        const cached = this.fontCache.get(font);
        if (cached != null) {
            return cached;
        }
        const decoder = this.buildFont(font);
        this.fontCache.set(font, decoder);
        return decoder;
    }

    private buildFont(font: PdfValue): FontDecoder {
        const twoByte = nameOf(dictGet(font, "Subtype")) === "Type0";
        const unicode = new Map<number, string>();
        const toUnicode = dictGet(font, "ToUnicode");
        if (toUnicode != null) {
            const stream = this.streamOf(toUnicode);
            if (stream != null) {
                for (const [code, text] of parseCMap(latin1(stream))) {
                    unicode.set(code, text);
                }
            }
        }
        const encoding = this.resolve(dictGet(font, "Encoding"));
        let base = "WinAnsiEncoding";
        const differences = new Map<number, string>();
        if (encoding?.kind === "name") {
            base = encoding.value;
        } else if (encoding?.kind === "dict") {
            base = nameOf(dictGet(encoding, "BaseEncoding")) ?? base;
            const list = this.resolveArray(dictGet(encoding, "Differences"));
            let code = 0;
            for (const item of list) {
                if (item.kind === "number") {
                    code = item.value;
                } else if (item.kind === "name") {
                    const mapped = singleLetter(item.value);
                    if (mapped != null) {
                        differences.set(code, mapped);
                    }
                    code += 1;
                }
            }
        }
        const table = base === "MacRomanEncoding" ? MAC_ROMAN : WIN_ANSI;
        return {
            decode: (bytes) => {
                let text = "";
                if (twoByte) {
                    for (let index = 0; index + 1 < bytes.length; index += 2) {
                        const code = (bytes[index] ?? 0) * 256 + (bytes[index + 1] ?? 0);
                        text += unicode.get(code) ?? "\uFFFD";
                    }
                    return text;
                }
                for (const byte of bytes) {
                    text += unicode.get(byte) ?? differences.get(byte) ?? table[byte] ?? "\uFFFD";
                }
                return text;
            },
        };
    }

    private interpret(content: string, fontEntries: PdfValue | undefined, top: number): PdfPage {
        const fonts = this.resolve(fontEntries);
        const runs: PdfRun[] = [];
        const rules: PdfRule[] = [];
        const stack: { ctm: Matrix; font: FontDecoder; leading: number }[] = [];
        let ctm = IDENTITY;
        let font: FontDecoder = DEFAULT_FONT;
        let leading = 0;
        let tm = IDENTITY;
        let tlm = IDENTITY;
        let positioned = true;
        let operands: PdfValue[] = [];
        let lines: { x0: number; x1: number; y0: number; y1: number }[] = [];
        let rects: { h: number; w: number; x: number; y: number }[] = [];
        let point: { x: number; y: number } | null = null;
        let start: { x: number; y: number } | null = null;

        const emitLines = () => {
            for (const line of lines) {
                const from = apply(ctm, line.x0, line.y0);
                const to = apply(ctm, line.x1, line.y1);
                if (Math.abs(from.y - to.y) <= 0.5 && Math.abs(from.x - to.x) > 0.5) {
                    rules.push({
                        x0: Math.min(from.x, to.x),
                        x1: Math.max(from.x, to.x),
                        y: top - from.y,
                    });
                }
            }
        };
        const emitRects = () => {
            for (const rect of rects) {
                const corners = [
                    apply(ctm, rect.x, rect.y),
                    apply(ctm, rect.x + rect.w, rect.y),
                    apply(ctm, rect.x, rect.y + rect.h),
                    apply(ctm, rect.x + rect.w, rect.y + rect.h),
                ];
                const xs = corners.map((corner) => corner.x);
                const ys = corners.map((corner) => corner.y);
                const minX = Math.min(...xs);
                const maxX = Math.max(...xs);
                const minY = Math.min(...ys);
                const maxY = Math.max(...ys);
                if (maxY - minY <= 2 && maxX - minX > 0.5) {
                    rules.push({ x0: minX, x1: maxX, y: top - (minY + maxY) / 2 });
                }
            }
        };
        const clearPath = () => {
            lines = [];
            rects = [];
            point = null;
            start = null;
        };
        const show = (bytes: Uint8Array) => {
            const text = font.decode(bytes);
            if (text === "") {
                return;
            }
            const current = positioned ? null : runs.at(-1);
            if (current == null) {
                const origin = apply(ctm, tm.e, tm.f);
                runs.push({ text, x: origin.x, y: top - origin.y });
                positioned = false;
                return;
            }
            current.text += text;
        };
        const showLast = () => {
            const value = operands.at(-1);
            if (value?.kind === "string") {
                show(value.bytes);
            }
        };
        const stroke = () => {
            emitLines();
            clearPath();
        };
        const fill = () => {
            emitRects();
            clearPath();
        };
        const paint = () => {
            emitLines();
            emitRects();
            clearPath();
        };
        const nextLine = () => {
            tlm = concat(translate(0, -leading), tlm);
            tm = tlm;
            positioned = true;
        };
        const handlers = new Map<string, () => void>(
            Object.entries({
                q: () => {
                    stack.push({ ctm, font, leading });
                },
                Q: () => {
                    const saved = stack.pop();
                    if (saved != null) {
                        const { ctm: savedCtm, font: savedFont, leading: savedLeading } = saved;
                        ctm = savedCtm;
                        font = savedFont;
                        leading = savedLeading;
                    }
                },
                cm: () => {
                    const values = six(operands);
                    if (values != null) {
                        const [a, b, c, d, e, f] = values;
                        ctm = concat({ a, b, c, d, e, f }, ctm);
                    }
                },
                BT: () => {
                    tm = IDENTITY;
                    tlm = IDENTITY;
                    positioned = true;
                },
                Tm: () => {
                    const values = six(operands);
                    if (values != null) {
                        const [a, b, c, d, e, f] = values;
                        tm = { a, b, c, d, e, f };
                        tlm = tm;
                        positioned = true;
                    }
                },
                Td: () => {
                    const values = pairOf(operands);
                    if (values != null) {
                        tlm = concat(translate(values[0], values[1]), tlm);
                        tm = tlm;
                        positioned = true;
                    }
                },
                TD: () => {
                    const values = pairOf(operands);
                    if (values != null) {
                        leading = -values[1];
                        tlm = concat(translate(values[0], values[1]), tlm);
                        tm = tlm;
                        positioned = true;
                    }
                },
                "T*": nextLine,
                TL: () => {
                    const value = lastNumber(operands);
                    if (value != null) {
                        leading = value;
                    }
                },
                Tf: () => {
                    const name = operands.at(-2);
                    const size = operands.at(-1);
                    if (name?.kind === "name" && size?.kind === "number") {
                        font = this.fontFor(dictGet(fonts, name.value));
                    }
                },
                Tj: showLast,
                TJ: () => {
                    const value = operands.at(-1);
                    if (value?.kind !== "array") {
                        return;
                    }
                    for (const item of value.items) {
                        if (item.kind === "string") {
                            show(item.bytes);
                        } else if (item.kind === "number" && item.value < -250) {
                            const current = positioned ? null : runs.at(-1);
                            if (current != null && current.text !== "" && !current.text.endsWith(" ")) {
                                current.text += " ";
                            }
                        }
                    }
                },
                "'": () => {
                    nextLine();
                    showLast();
                },
                '"': () => {
                    nextLine();
                    showLast();
                },
                m: () => {
                    const values = pairOf(operands);
                    if (values != null) {
                        point = { x: values[0], y: values[1] };
                        start = point;
                    }
                },
                l: () => {
                    const values = pairOf(operands);
                    if (values != null && point != null) {
                        lines.push({ x0: point.x, x1: values[0], y0: point.y, y1: values[1] });
                        point = { x: values[0], y: values[1] };
                    }
                },
                h: () => {
                    if (point != null && start != null) {
                        lines.push({ x0: point.x, x1: start.x, y0: point.y, y1: start.y });
                        point = start;
                    }
                },
                re: () => {
                    const values = four(operands);
                    if (values != null) {
                        const [x, y, w, h] = values;
                        rects.push({ h, w, x, y });
                        point = { x, y };
                        start = point;
                    }
                },
                n: clearPath,
                S: stroke,
                s: stroke,
                f: fill,
                "f*": fill,
                F: fill,
                B: paint,
                "B*": paint,
                b: paint,
                "b*": paint,
            })
        );

        let pos = 0;
        while (pos < content.length) {
            const code = codeAt(content, pos);
            if (isWhite(code)) {
                pos += 1;
                continue;
            }
            if (code === 0x25) {
                while (pos < content.length && codeAt(content, pos) !== 10) {
                    pos += 1;
                }
                continue;
            }
            if (code === 0x28 || code === 0x5b || code === 0x3c || code === 0x2f) {
                const reader = new ValueReader(content, pos);
                const value = reader.read();
                if (value == null) {
                    pos = Math.max(reader.pos, pos + 1);
                    continue;
                }
                operands.push(value);
                const { pos: readerPos } = reader;
                pos = readerPos;
                continue;
            }
            const tokenStart = pos;
            while (pos < content.length) {
                const next = codeAt(content, pos);
                if (isWhite(next) || isDelimiter(next)) {
                    break;
                }
                pos += 1;
            }
            const token = content.slice(tokenStart, pos);
            if (token === "") {
                pos += 1;
                continue;
            }
            if (NUMBER.test(token)) {
                operands.push({ kind: "number", value: Number(token) });
                continue;
            }
            if (token === "true" || token === "false") {
                operands.push({ kind: "boolean", value: token === "true" });
                continue;
            }
            if (token === "null") {
                operands.push({ kind: "null" });
                continue;
            }
            if (token === "BI") {
                pos = skipInlineImage(content, pos);
                operands = [];
                continue;
            }
            handlers.get(token)?.();
            operands = [];
        }
        return { rules, runs };
    }
}

function numericTail(operands: readonly PdfValue[], count: number): number[] | null {
    if (operands.length < count) {
        return null;
    }
    const values: number[] = [];
    for (const value of operands.slice(-count)) {
        if (value.kind !== "number" || !Number.isFinite(value.value)) {
            return null;
        }
        values.push(value.value);
    }
    return values;
}

function pairOf(operands: readonly PdfValue[]): [number, number] | null {
    const values = numericTail(operands, 2);
    const [a, b] = values ?? [];
    return a == null || b == null ? null : [a, b];
}

function four(operands: readonly PdfValue[]): [number, number, number, number] | null {
    const values = numericTail(operands, 4);
    const [a, b, c, d] = values ?? [];
    return a == null || b == null || c == null || d == null ? null : [a, b, c, d];
}

function six(operands: readonly PdfValue[]): [number, number, number, number, number, number] | null {
    const values = numericTail(operands, 6);
    const [a, b, c, d, e, f] = values ?? [];
    return a == null || b == null || c == null || d == null || e == null || f == null ? null : [a, b, c, d, e, f];
}

function lastNumber(operands: readonly PdfValue[]): number | null {
    const value = operands.at(-1);
    return value?.kind === "number" && Number.isFinite(value.value) ? value.value : null;
}

interface Inherited {
    mediaBox?: PdfValue;
    resources?: PdfValue;
}

function skipInlineImage(text: string, from: number): number {
    const id = keywordAt(text, "ID", from);
    if (id === -1) {
        return text.length;
    }
    const ei = keywordAt(text, "EI", id + 2);
    return ei === -1 ? text.length : ei + 2;
}

function keywordAt(text: string, word: string, from: number): number {
    let cursor = from;
    while (cursor < text.length) {
        const at = text.indexOf(word, cursor);
        if (at === -1) {
            return -1;
        }
        const before = at === 0 ? 32 : codeAt(text, at - 1);
        const after = at + word.length >= text.length ? 32 : codeAt(text, at + word.length);
        if (isWhite(before) && isWhite(after)) {
            return at;
        }
        cursor = at + word.length;
    }
    return -1;
}

export function readPdfPages(bytes: Uint8Array): PdfReadResult {
    try {
        const head = latin1(bytes.subarray(0, Math.min(bytes.length, 1024)));
        if (!head.includes("%PDF-")) {
            return { ok: false, reason: "notPdf" };
        }
        const text = latin1(bytes);
        // A download cut short can still hold its page tree, and would import only part of the report.
        if (!text.includes("%%EOF")) {
            return { ok: false, reason: "damaged" };
        }
        const source = new PdfSource(text);
        source.scan();
        source.expandObjectStreams();
        if (source.isEncrypted) {
            return { ok: false, reason: "damaged" };
        }
        const pages = source.pages();
        if (source.overflowed) {
            return { ok: false, reason: "tooLarge" };
        }
        if (source.broken) {
            return { ok: false, reason: "damaged" };
        }
        return { ok: true, pages };
    } catch {
        return { ok: false, reason: "damaged" };
    }
}

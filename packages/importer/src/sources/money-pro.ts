import { PICKABLE_CURRENCY_CODES } from "@outlayr/money/catalog";
import { currencyDisplayFor, decimalsFor, isPickableCurrency, isUsdValued } from "@outlayr/money/currency";
import { foldText } from "@outlayr/money/merchant-key";

import { readPdfPages } from "../pdf-read";
import type { PdfPage } from "../pdf-read";
import type { ImportSnapshot, SourceAccount, SourceCategory, SourceEntry, SourceTransfer } from "../types";

export type MoneyProReadError = { kind: "notExport" } | { kind: "damaged" };

export type MoneyProReadResult = { ok: true; snapshot: ImportSnapshot } | { ok: false; error: MoneyProReadError };

type Section = "expense" | "income" | "transfer" | "unknown";

interface TextLine {
    runs: { text: string; x: number }[];
    y: number;
}

interface ParsedAmount {
    currency: string;
    value: number;
}

interface EntryDraft {
    accountTitle: string;
    agent: string;
    amount: ParsedAmount;
    category: string;
    dateText: string;
    description: string;
    index: number;
    section: "expense" | "income";
}

interface TransferDraft {
    agent: string;
    dateText: string;
    description: string;
    from: { amount: ParsedAmount; title: string };
    index: number;
    to: { amount: ParsedAmount; title: string };
}

interface ZoneSplit {
    account: string;
    amount: ParsedAmount | null;
}

interface CurrencyContext {
    explicitFallback: boolean;
    fallback: string;
}

const DATE_TEXT = /^(\d{1,4})[./-](\d{1,2})[./-](\d{1,4})$/u;
const ISO_CODE = /(?:^|[^\p{L}])([A-Z]{3})(?![\p{L}])/gu;
const DIGIT = /\d/u;
const INTEGER_GROUP = /^(?:\d+|\d{1,3}(?:[.,' ]\d{3})+)$/u;
const MILLISECONDS_PER_DAY = 86_400_000;
const NOON_UTC_MS = 12 * 60 * 60 * 1000;

const EXPENSE_TITLES = new Set([
    "gasto",
    "gastos",
    "expense",
    "expenses",
    "despesa",
    "despesas",
    "depense",
    "depenses",
    "ausgabe",
    "ausgaben",
    "spesa",
    "spese",
    "uitgave",
    "uitgaven",
]);

const INCOME_TITLES = new Set([
    "ingreso",
    "ingresos",
    "income",
    "incomes",
    "receita",
    "receitas",
    "revenu",
    "revenus",
    "einnahme",
    "einnahmen",
    "einkommen",
    "entrata",
    "entrate",
    "inkomsten",
    "inkomen",
]);

const TRANSFER_TITLES = new Set([
    "transferencia de dinero",
    "transferencias de dinero",
    "transferencia",
    "transferencias",
    "money transfer",
    "money transfers",
    "transfer",
    "transfers",
    "virement",
    "virements",
    "uberweisung",
    "uberweisungen",
    "geldtransfer",
    "geldtransfers",
    "overboeking",
    "overboekingen",
    "trasferimento",
    "trasferimenti",
]);

const SYMBOL_CODES = new Map<string, string[]>();
for (const code of PICKABLE_CURRENCY_CODES) {
    const { symbol } = currencyDisplayFor(code);
    const codes = SYMBOL_CODES.get(symbol) ?? [];
    codes.push(code);
    SYMBOL_CODES.set(symbol, codes);
}
SYMBOL_CODES.set("US$", ["USD"]);
const SYMBOLS = [...SYMBOL_CODES.keys()].sort((left, right) => right.length - left.length);

function sectionOfTitle(text: string): Section | null {
    const key = foldText(text);
    if (EXPENSE_TITLES.has(key)) {
        return "expense";
    }
    if (INCOME_TITLES.has(key)) {
        return "income";
    }
    return TRANSFER_TITLES.has(key) ? "transfer" : null;
}

function looksLikeTitle(line: TextLine): boolean {
    const text = spaceRuns(line.runs);
    if (text === "" || DIGIT.test(text)) {
        return false;
    }
    return text.split(/\s+/u).length <= 4;
}

/** Titles split across runs; a line carrying a date or an amount is never one. */
function titleOf(line: TextLine): Section | null {
    if (line.runs.some((run) => DIGIT.test(run.text))) {
        return null;
    }
    const joined = joinRuns(line.runs);
    const spaced = spaceRuns(line.runs);
    return sectionOfTitle(joined) ?? (spaced === joined ? null : sectionOfTitle(spaced));
}

function linesOf(page: PdfPage): TextLine[] {
    const sorted = [...page.runs].sort((left, right) => left.y - right.y || left.x - right.x);
    const lines: TextLine[] = [];
    for (const run of sorted) {
        const last = lines.at(-1);
        if (last != null && Math.abs(run.y - last.y) <= 2) {
            last.runs.push({ text: run.text, x: run.x });
        } else {
            lines.push({ runs: [{ text: run.text, x: run.x }], y: run.y });
        }
    }
    for (const line of lines) {
        line.runs.sort((left, right) => left.x - right.x);
    }
    return lines;
}

function isHeader(line: TextLine): boolean {
    if (line.runs.length !== 6 && line.runs.length !== 7) {
        return false;
    }
    return (line.runs[1]?.text ?? "").trim() === "#";
}

function joinRuns(runs: readonly { text: string }[]): string {
    return runs
        .map((run) => run.text)
        .join("")
        .trim();
}

function spaceRuns(runs: readonly { text: string }[]): string {
    return runs
        .map((run) => run.text)
        .join(" ")
        .trim();
}

function columnIndexAt(x: number, columns: readonly number[], limit: number): number {
    let index = 0;
    for (let position = 0; position < limit; position += 1) {
        if (x + 2 >= (columns[position] ?? Number.POSITIVE_INFINITY)) {
            index = position;
        }
    }
    return index;
}

function cellText(line: TextLine, columns: readonly number[], target: number, limit: number): string {
    const limitX = columns[limit] ?? Number.POSITIVE_INFINITY;
    const runs = line.runs.filter(
        (run) =>
            run.x + 2 >= (columns[target] ?? 0) && run.x < limitX - 2 && columnIndexAt(run.x, columns, limit) === target
    );
    return spaceRuns(runs);
}

function findIsoCode(text: string): { code: string; end: number; start: number } | null {
    for (const match of text.matchAll(ISO_CODE)) {
        const code = (match[1] ?? "").toUpperCase();
        if (!isPickableCurrency(code)) {
            continue;
        }
        const start = match.index + match[0].indexOf(match[1] ?? "");
        return { code, end: start + 3, start };
    }
    return null;
}

function isSymbolBoundary(character: string | undefined): boolean {
    return character == null || character === " " || /\d/u.test(character);
}

function symbolAt(text: string, symbol: string): number | null {
    if (text.startsWith(symbol)) {
        const after = text.charAt(symbol.length);
        if (after === "" || isSymbolBoundary(after) || after === "." || after === ",") {
            return 0;
        }
    }
    if (text.endsWith(symbol)) {
        const before = text.charAt(text.length - symbol.length - 1);
        if (before === "" || before === " " || /\d/u.test(before) || before === ")") {
            return text.length - symbol.length;
        }
    }
    const surrounded = text.indexOf(` ${symbol} `);
    return surrounded === -1 ? null : surrounded + 1;
}

function currencyForSymbol(symbol: string, context: CurrencyContext): string | null {
    if (symbol === "$" || symbol === "US$") {
        return !context.explicitFallback && currencyDisplayFor(context.fallback).symbol === symbol
            ? context.fallback
            : "USD";
    }
    if (currencyDisplayFor(context.fallback).symbol === symbol) {
        return context.fallback;
    }
    const codes = SYMBOL_CODES.get(symbol) ?? [];
    return codes.length === 1 ? (codes[0] ?? null) : null;
}

function parseValue(text: string, currency: string): number | null {
    const body = text.replaceAll(/\u00A0|\u202F/gu, " ").trim();
    if (body === "") {
        return null;
    }
    const mark = Math.max(body.lastIndexOf("."), body.lastIndexOf(","));
    let integer = body;
    let fraction = "";
    if (mark >= 0) {
        const tail = body.slice(mark + 1);
        const decimals = tail.length <= 2 || (tail.length === 3 && decimalsFor(currency) === 3);
        if (decimals && /^\d+$/u.test(tail)) {
            integer = body.slice(0, mark);
            fraction = tail;
        }
    }
    if (!INTEGER_GROUP.test(integer)) {
        return null;
    }
    const digits = integer.replaceAll(/[.,' ]/gu, "");
    const value = fraction === "" ? Number(digits) : Number(`${digits}.${fraction}`);
    return Number.isFinite(value) && value > 0 ? value : null;
}

function parseAmount(raw: string, context: CurrencyContext): ParsedAmount | null {
    let body = raw.replaceAll("\u00A0", " ").replaceAll("\u202F", " ").trim();
    if (body === "") {
        return null;
    }
    let negative = false;
    if (body.startsWith("(") && body.endsWith(")")) {
        negative = true;
        body = body.slice(1, -1).trim();
    }
    if (body.startsWith("-")) {
        negative = true;
        body = body.slice(1).trim();
    } else if (body.startsWith("+")) {
        body = body.slice(1).trim();
    } else if (body.endsWith("-")) {
        negative = true;
        body = body.slice(0, -1).trim();
    }

    let currency = context.fallback;
    let rest = body;
    const iso = findIsoCode(body);
    if (iso == null) {
        const symbol = SYMBOLS.find((candidate) => symbolAt(body, candidate) != null);
        if (symbol != null) {
            const resolved = currencyForSymbol(symbol, context);
            if (resolved == null) {
                return null;
            }
            currency = resolved;
            const at = symbolAt(body, symbol) ?? 0;
            rest = `${body.slice(0, at)}${body.slice(at + symbol.length)}`;
        }
    } else {
        currency = iso.code;
        rest = `${body.slice(0, iso.start)}${body.slice(iso.end)}`;
    }

    const value = parseValue(rest, currency);
    if (value == null) {
        return null;
    }
    return { currency, value: negative ? -value : value };
}

function splitZone(line: TextLine, accountX: number, context: CurrencyContext): ZoneSplit {
    const runs = line.runs.filter((run) => run.x >= accountX - 2);
    let last = -1;
    for (const [index, run] of runs.entries()) {
        // The account column's own runs hold the title, even when the title ends in a digit.
        if (DIGIT.test(run.text) && Math.abs(run.x - accountX) > 2) {
            last = index;
        }
    }
    const run = runs[last];
    if (run != null) {
        // A symbol the report's font lacks is its own run, so a lone number is tried last, and only beside no symbol.
        const options: { from: number; text: string }[] = [];
        const next = runs[last + 1];
        if (next != null && !DIGIT.test(next.text)) {
            options.push({ from: last, text: `${run.text} ${next.text}` });
        }
        const previous = runs[last - 1];
        if (previous != null && !DIGIT.test(previous.text) && Math.abs(previous.x - accountX) > 2) {
            options.push({ from: last - 1, text: `${previous.text} ${run.text}` });
        }
        if (![previous, next].some((beside) => beside != null && SYMBOL_CODES.has(beside.text.trim()))) {
            options.push({ from: last, text: run.text });
        }
        for (const option of options) {
            const amount = parseAmount(option.text, context);
            if (amount != null) {
                return { account: spaceRuns(runs.slice(0, option.from)), amount };
            }
        }
    }
    return { account: spaceRuns(runs), amount: null };
}

function isTotalLine(line: TextLine, accountX: number, context: CurrencyContext): boolean {
    const zone = splitZone(line, accountX, context);
    if (zone.amount != null && foldText(zone.account).startsWith("total")) {
        return true;
    }
    return foldText(joinRuns(line.runs)).startsWith("total");
}

function isoDay(year: number, month: number, day: number): string | null {
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
        return null;
    }
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

type DateOrder = "day" | "month" | "year";

const DATE_ORDERS: readonly DateOrder[] = ["day", "month", "year"];

function readDate(text: string, order: DateOrder): string | null {
    const match = DATE_TEXT.exec(text.trim());
    if (match == null) {
        return null;
    }
    const first = match[1] ?? "";
    const second = Number(match[2]);
    const third = match[3] ?? "";
    const yearPart = order === "year" ? first : third;
    if (yearPart.length !== 2 && yearPart.length !== 4) {
        return null;
    }
    const year = yearPart.length === 2 ? 2000 + Number(yearPart) : Number(yearPart);
    let month = second;
    let day = Number(first);
    if (order === "year") {
        month = second;
        day = Number(third);
    } else if (order === "month") {
        month = Number(first);
        day = second;
    }
    return isoDay(year, month, day);
}

function dayNumber(day: string): number {
    const [year, month, date] = day.split("-").map(Number);
    return Date.UTC(year ?? 1970, (month ?? 1) - 1, date ?? 1) / MILLISECONDS_PER_DAY;
}

function monotonic(values: readonly string[]): boolean {
    if (values.length < 2) {
        return true;
    }
    const numbers = values.map(dayNumber);
    let up = true;
    let down = true;
    for (let index = 1; index < numbers.length; index += 1) {
        const previous = numbers[index - 1] ?? 0;
        const current = numbers[index] ?? 0;
        if (current > previous) {
            down = false;
        }
        if (current < previous) {
            up = false;
        }
    }
    return up || down;
}

function monotonicSections(texts: readonly string[], sections: readonly Section[], order: DateOrder): boolean {
    const bySection = new Map<Section, string[]>();
    for (const [index, text] of texts.entries()) {
        const day = readDate(text, order);
        if (day == null) {
            continue;
        }
        const section = sections[index] ?? "unknown";
        const list = bySection.get(section) ?? [];
        list.push(day);
        bySection.set(section, list);
    }
    return [...bySection.values()].every(monotonic);
}

function preferredOrder(lead: string): DateOrder | null {
    const first = lead.trimStart().charAt(0);
    if (/^\p{L}/u.test(first)) {
        return "month";
    }
    return DIGIT.test(first) ? "day" : null;
}

function chooseOrder(texts: readonly string[], sections: readonly Section[], lead: string): DateOrder {
    const fits = new Map<DateOrder, number>();
    for (const order of DATE_ORDERS) {
        let count = 0;
        for (const text of texts) {
            if (readDate(text, order) != null) {
                count += 1;
            }
        }
        fits.set(order, count);
    }
    let best = 0;
    for (const count of fits.values()) {
        best = Math.max(best, count);
    }
    const candidates = DATE_ORDERS.filter((order) => fits.get(order) === best);
    const fitting = candidates.filter((order) => monotonicSections(texts, sections, order));
    const pool = fitting.length > 0 ? fitting : candidates;
    const [only] = pool;
    if (only != null && pool.length === 1) {
        return only;
    }
    const preferred = preferredOrder(lead);
    return pool.find((order) => order === preferred) ?? pool[0] ?? "day";
}

function leftmostRule(pages: readonly PdfPage[]): number | null {
    let left: number | null = null;
    for (const page of pages) {
        for (const rule of page.rules) {
            if (Number.isFinite(rule.x0) && (left == null || rule.x0 < left)) {
                left = rule.x0;
            }
        }
    }
    return left;
}

function hasExplicitIso(pages: readonly PdfPage[], code: string): boolean {
    for (const page of pages) {
        for (const run of page.runs) {
            for (const match of run.text.matchAll(ISO_CODE)) {
                if (match[1] === code) {
                    return true;
                }
            }
        }
    }
    return false;
}

function leadLineOf(pages: readonly PdfPage[]): string {
    const [page] = pages;
    if (page == null) {
        return "";
    }
    const [line] = linesOf(page);
    return line == null ? "" : spaceRuns(line.runs);
}

function isCut(title: string): boolean {
    return title.endsWith("\u2026") || title.endsWith("...");
}

function cutPrefix(title: string): string {
    return title.replace(/(?:\u2026|\.\.\.)$/u, "").trimEnd();
}

function createdAtFor(day: string, index: number): number {
    const [year, month, date] = day.split("-").map(Number);
    return Date.UTC(year ?? 1970, (month ?? 1) - 1, date ?? 1) + NOON_UTC_MS - index;
}

function noteFor(agent: string, description: string, category: string): string {
    const kept = category !== "" && foldText(description) === foldText(category) ? "" : description;
    return [agent, kept].filter((part) => part !== "").join(" \u00B7 ");
}

const RATE_SAMPLE = 3;

/** What a dollar cost around a day: the middle of the nearest transfers, so one mistyped leg cannot set it. */
function paidRates(transfers: readonly SourceTransfer[]): (currency: string, day: string) => number | null {
    const byCurrency = new Map<string, { at: number; rate: number }[]>();
    for (const { day, fromAmount, fromCurrency, toAmount, toCurrency } of transfers) {
        if (isUsdValued(fromCurrency) === isUsdValued(toCurrency) || !(fromAmount > 0 && toAmount > 0)) {
            continue;
        }
        const [currency, rate] = isUsdValued(toCurrency)
            ? [fromCurrency, fromAmount / toAmount]
            : [toCurrency, toAmount / fromAmount];
        byCurrency.set(currency, [...(byCurrency.get(currency) ?? []), { at: Date.parse(day), rate }]);
    }
    return (currency, day) => {
        const at = Date.parse(day);
        const nearest = [...(byCurrency.get(currency) ?? [])]
            .sort((left, right) => Math.abs(left.at - at) - Math.abs(right.at - at))
            .slice(0, RATE_SAMPLE)
            .map(({ rate }) => rate)
            .sort((left, right) => left - right);
        return nearest[Math.floor(nearest.length / 2)] ?? null;
    };
}

// Without a conversion, an entry older than the stored rates counts at face value: 5,000 bolivars as 5,000 dollars.
function fillDollars(entries: SourceEntry[], transfers: readonly SourceTransfer[], ledgerCurrency: string): void {
    if (!isUsdValued(ledgerCurrency)) {
        return;
    }
    const rateOn = paidRates(transfers);
    for (const entry of entries) {
        const rate = isUsdValued(entry.currency) ? null : rateOn(entry.currency, entry.day);
        entry.defaultAmount = rate == null ? null : entry.amount / rate;
    }
}

export function readMoneyProReport(bytes: Uint8Array, fallbackCurrency: string): MoneyProReadResult {
    const read = readPdfPages(bytes);
    if (!read.ok) {
        return { error: { kind: read.reason === "notPdf" ? "notExport" : "damaged" }, ok: false };
    }

    const entries: EntryDraft[] = [];
    const transfers: TransferDraft[] = [];
    let unreadRowCount = 0;
    let rowOrder = 0;
    let sawHeader = false;
    let section: Section | null = null;
    let columns: number[] | null = null;
    let accountIndex = 4;

    const ruleLeft = leftmostRule(read.pages);
    const currencyContext: CurrencyContext = {
        explicitFallback: hasExplicitIso(read.pages, fallbackCurrency),
        fallback: fallbackCurrency,
    };

    const dateTextFor = (lines: readonly TextLine[]): string | null => {
        if (columns == null) {
            return null;
        }
        for (const line of lines) {
            const text = cellText(line, columns, 0, accountIndex);
            if (DATE_TEXT.test(text)) {
                return text;
            }
        }
        return null;
    };

    const processEntry = (lines: readonly TextLine[], dateText: string): void => {
        rowOrder += 1;
        if (columns == null || section == null || section === "unknown") {
            unreadRowCount += 1;
            return;
        }
        if (section === "transfer") {
            processTransfer(lines, dateText);
            return;
        }
        const accountX = columns[accountIndex] ?? Number.POSITIVE_INFINITY;
        let amount: ParsedAmount | null = null;
        const accountParts: string[] = [];
        for (const line of lines) {
            const split = splitZone(line, accountX, currencyContext);
            if (split.account !== "") {
                accountParts.push(split.account);
            }
            amount ??= split.amount;
        }
        if (amount == null) {
            unreadRowCount += 1;
            return;
        }
        const agent = lines
            .map((line) => cellText(line, columns ?? [], 2, accountIndex))
            .filter((text) => text !== "")
            .join(" ");
        const category = lines
            .map((line) => cellText(line, columns ?? [], 3, accountIndex))
            .filter((text) => text !== "")
            .join(" ");
        const description = lines
            .map((line) => cellText(line, columns ?? [], 4, accountIndex))
            .filter((text) => text !== "")
            .join(" ");
        entries.push({
            accountTitle: accountParts.join(" ").trim(),
            agent,
            amount,
            category,
            dateText,
            description,
            index: rowOrder,
            section,
        });
    };

    const processTransfer = (lines: readonly TextLine[], dateText: string): void => {
        const accountX = columns?.[accountIndex] ?? Number.POSITIVE_INFINITY;
        const legs: { account: string; amount: ParsedAmount }[] = [];
        for (const line of lines) {
            const split = splitZone(line, accountX, currencyContext);
            if (split.amount != null && split.account !== "") {
                legs.push({ account: split.account, amount: split.amount });
            }
        }
        if (legs.length !== 2) {
            unreadRowCount += 1;
            return;
        }
        const [from, to] = legs;
        if (from == null || to == null || from.amount.value < 0 || to.amount.value < 0) {
            unreadRowCount += 1;
            return;
        }
        const agent = lines
            .map((line) => cellText(line, columns ?? [], 2, accountIndex))
            .filter((text) => text !== "")
            .join(" ");
        const description = lines
            .map((line) => cellText(line, columns ?? [], 3, accountIndex))
            .filter((text) => text !== "")
            .join(" ");
        transfers.push({
            agent,
            dateText,
            description,
            from: { amount: from.amount, title: from.account },
            index: rowOrder,
            to: { amount: to.amount, title: to.account },
        });
    };

    const classify = (lines: readonly TextLine[]): void => {
        for (const line of lines) {
            const title = titleOf(line);
            if (title != null) {
                section = title;
                return;
            }
        }
        if (columns == null) {
            return;
        }
        const accountX = columns[accountIndex] ?? Number.POSITIVE_INFINITY;
        if (lines.some((line) => isTotalLine(line, accountX, currencyContext))) {
            return;
        }
        if (lines.some((line) => splitZone(line, accountX, currencyContext).amount != null)) {
            unreadRowCount += 1;
        }
    };

    const processSegment = (lines: readonly TextLine[]): void => {
        if (lines.length === 0) {
            return;
        }
        const headerIndex = lines.findIndex(isHeader);
        if (headerIndex === -1) {
            const dateText = dateTextFor(lines);
            if (dateText == null) {
                classify(lines);
                return;
            }
            processEntry(lines, dateText);
            return;
        }
        const header = lines[headerIndex];
        if (header == null) {
            return;
        }
        columns = header.runs.map((run) => run.x);
        accountIndex = columns.length - 2;
        sawHeader = true;
        if (columns.length === 6) {
            section = "transfer";
        } else {
            let title: Section | null = null;
            let unmatched = false;
            for (const line of lines.slice(0, headerIndex).reverse()) {
                const matched = titleOf(line);
                if (matched != null) {
                    title = matched;
                    break;
                }
                if (looksLikeTitle(line)) {
                    unmatched = true;
                    break;
                }
            }
            if (title != null) {
                section = title;
            } else if (unmatched) {
                section = "unknown";
            }
        }
        const below = lines.slice(headerIndex + 1);
        const dateText = dateTextFor(below);
        if (dateText == null) {
            classify(below);
            return;
        }
        processEntry(below, dateText);
    };

    let lastLeft: number | null = null;
    for (const page of read.pages) {
        const lines = linesOf(page);
        const headerLine = lines.find(isHeader);
        const headerLeft = headerLine?.runs[0]?.x;
        const pageLeft = headerLeft ?? lastLeft ?? ruleLeft;
        if (headerLeft != null) {
            lastLeft = headerLeft;
        }
        const rules = [...page.rules].sort((left, right) => left.y - right.y);
        let segment: TextLine[] = [];
        let lineIndex = 0;
        let ruleIndex = 0;
        while (lineIndex < lines.length || ruleIndex < rules.length) {
            const line = lines[lineIndex];
            const rule = rules[ruleIndex];
            if (line != null && (rule == null || line.y < rule.y)) {
                segment.push(line);
                lineIndex += 1;
                continue;
            }
            if (rule == null) {
                break;
            }
            ruleIndex += 1;
            if (pageLeft == null || Math.abs(rule.x0 - pageLeft) <= 2) {
                processSegment(segment);
                segment = [];
            }
        }
        processSegment(segment);
    }

    if (!sawHeader) {
        return { error: { kind: "notExport" }, ok: false };
    }

    const drafts: (EntryDraft | TransferDraft)[] = [...entries, ...transfers].sort(
        (left, right) => left.index - right.index
    );
    const dateTexts = drafts.map((draft) => draft.dateText);
    const sections = drafts.map((draft) => ("section" in draft ? draft.section : "transfer"));
    const order = chooseOrder(dateTexts, sections, leadLineOf(read.pages));

    const fullTitles = new Map<string, string[]>();
    const noteTitle = (title: string, currency: string): void => {
        if (title === "" || isCut(title)) {
            return;
        }
        const titles = fullTitles.get(currency) ?? [];
        if (!titles.includes(title)) {
            titles.push(title);
            fullTitles.set(currency, titles);
        }
    };
    for (const draft of drafts) {
        if ("section" in draft) {
            noteTitle(draft.accountTitle, draft.amount.currency);
        } else {
            noteTitle(draft.from.title, draft.from.amount.currency);
            noteTitle(draft.to.title, draft.to.amount.currency);
        }
    }
    const resolveTitle = (title: string, currency: string): string => {
        if (!isCut(title)) {
            return title;
        }
        const prefix = cutPrefix(title);
        const candidates = (fullTitles.get(currency) ?? []).filter((candidate) => candidate.startsWith(prefix));
        return candidates.length === 1 ? (candidates[0] ?? title) : title;
    };

    const usable: { day: string; draft: EntryDraft | TransferDraft }[] = [];
    for (const draft of drafts) {
        const day = readDate(draft.dateText, order);
        if (day == null) {
            unreadRowCount += 1;
            continue;
        }
        if (!("section" in draft)) {
            const fromTitle = resolveTitle(draft.from.title, draft.from.amount.currency);
            const toTitle = resolveTitle(draft.to.title, draft.to.amount.currency);
            if (draft.from.title === "" || draft.to.title === "") {
                unreadRowCount += 1;
                continue;
            }
            if (fromTitle === toTitle && draft.from.amount.currency === draft.to.amount.currency) {
                unreadRowCount += 1;
                continue;
            }
        }
        usable.push({ day, draft });
    }

    const accounts: SourceAccount[] = [];
    const accountUidByKey = new Map<string, string>();
    const accountUid = (title: string, currency: string): string => {
        const resolved = resolveTitle(title, currency);
        const key = `${resolved}\u0000${currency}`;
        const known = accountUidByKey.get(key);
        if (known != null) {
            return known;
        }
        const uid = `moneypro:account:${accounts.length}`;
        accounts.push({
            currency,
            hidden: false,
            mmColor: null,
            mmIcon: null,
            position: accounts.length,
            removed: false,
            storedBalance: null,
            title: resolved,
            uid,
        });
        accountUidByKey.set(key, uid);
        return uid;
    };

    const categories: SourceCategory[] = [];
    const categoryUidByKey = new Map<string, string>();
    const categoryCounts = { expense: 0, income: 0 };
    const categoryUid = (title: string, income: boolean): string => {
        const direction = income ? "income" : "expense";
        const key = `${direction}\u0000${foldText(title)}`;
        const known = categoryUidByKey.get(key);
        if (known != null) {
            return known;
        }
        const uid = `moneypro:category:${direction}:${categoryCounts[direction]}`;
        categoryCounts[direction] += 1;
        categories.push({
            income,
            limit: null,
            mmColor: null,
            mmIcon: null,
            parentUid: null,
            position: categories.length,
            removed: false,
            title,
            uid,
        });
        categoryUidByKey.set(key, uid);
        return uid;
    };

    const sourceEntries: SourceEntry[] = [];
    const sourceTransfers: SourceTransfer[] = [];
    for (const { day, draft } of usable) {
        if ("section" in draft) {
            const flipped = draft.amount.value < 0;
            const income = flipped ? draft.section !== "income" : draft.section === "income";
            const amount = Math.abs(draft.amount.value);
            const account = draft.accountTitle === "" ? null : accountUid(draft.accountTitle, draft.amount.currency);
            const category = flipped || draft.category === "" ? null : categoryUid(draft.category, income);
            sourceEntries.push({
                accountAmount: amount,
                accountUid: account,
                amount,
                categoryUid: category,
                createdAt: createdAtFor(day, draft.index),
                currency: draft.amount.currency,
                day,
                defaultAmount: null,
                income,
                note: noteFor(draft.agent, draft.description, draft.category),
                uid: `moneypro:entry:${sourceEntries.length}`,
            });
            continue;
        }
        sourceTransfers.push({
            createdAt: createdAtFor(day, draft.index),
            day,
            fromAccountUid: accountUid(draft.from.title, draft.from.amount.currency),
            fromAmount: draft.from.amount.value,
            fromCurrency: draft.from.amount.currency,
            note: noteFor(draft.agent, draft.description, ""),
            toAccountUid: accountUid(draft.to.title, draft.to.amount.currency),
            toAmount: draft.to.amount.value,
            toCurrency: draft.to.amount.currency,
            uid: `moneypro:transfer:${sourceTransfers.length}`,
        });
    }

    fillDollars(sourceEntries, sourceTransfers, fallbackCurrency);

    if (sourceEntries.length === 0 && sourceTransfers.length === 0) {
        return { error: { kind: "notExport" }, ok: false };
    }

    return {
        ok: true,
        snapshot: {
            accounts,
            categories,
            defaultCurrency: fallbackCurrency,
            entries: sourceEntries,
            reminderCount: 0,
            removedEntryCount: 0,
            transfers: sourceTransfers,
            unreadRowCount,
            version: 1,
        },
    };
}

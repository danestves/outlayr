import { describe, expect, it } from "vite-plus/test";

import {
    ENGLISH_FIELD_WORDS,
    dayLexicon,
    parseClock,
    parseDay,
    parseDayTime,
    parseRange,
    readClockDraft,
    readDayDraft,
} from "./typed-day";

const today = "2026-12-03";

const contextFor = (locale: string, of = "of") => {
    const lexicon = dayLexicon(locale, { ...ENGLISH_FIELD_WORDS, of });
    return { lexicon, today };
};

const en = contextFor("en");
const es = contextFor("es", "de");
const de = contextFor("de", "von");
const esClock = {
    lexicon: dayLexicon("es", { ...ENGLISH_FIELD_WORDS, am: ["a. m.", "am", "a"], pm: ["p. m.", "pm", "p"] }),
    today,
};

describe("parseDay", () => {
    it("resolves a month and day by lean", () => {
        expect(parseDay("jun 3", { ...en, lean: "past" })).toEqual({ kind: "day", day: "2026-06-03" });
        expect(parseDay("jun 3", { ...en, lean: "future" })).toEqual({ kind: "day", day: "2027-06-03" });
    });

    it("resolves a bare weekday by lean and a named one strictly", () => {
        expect(parseDay("fri", { ...en, lean: "past" })).toEqual({ kind: "day", day: "2026-11-27" });
        expect(parseDay("next thu", { ...en, lean: "past" })).toEqual({ kind: "day", day: "2026-12-10" });
    });

    it("rolls over days and clamps month math", () => {
        expect(parseDay("-3", { ...en, lean: "past", today: "2026-01-02" })).toEqual({
            kind: "day",
            day: "2025-12-30",
        });
        expect(parseDay("in 1m", { ...en, lean: "past", today: "2026-01-31" })).toEqual({
            kind: "day",
            day: "2026-02-28",
        });
    });

    it("separates an impossible day, an ambiguous prefix and a bound", () => {
        expect(parseDay("feb 30", { ...en, lean: "past" })).toEqual({ kind: "invalid", reason: "noSuchDay" });
        expect(parseDay("ma", { ...en, lean: "past" })).toEqual({ kind: "invalid", reason: "unreadable" });
        expect(parseDay("2026-12-04", { ...en, lean: "past", max: today })).toEqual({
            kind: "invalid",
            reason: "outOfBounds",
        });
    });

    it("reads numeric dates in the locale order", () => {
        expect(parseDay("03/06", { ...en, lean: "past" })).toEqual({ kind: "day", day: "2026-03-06" });
        expect(parseDay("03/06", { ...es, lean: "past" })).toEqual({ kind: "day", day: "2026-06-03" });
        expect(parseDay("03/06", { ...de, lean: "past" })).toEqual({ kind: "day", day: "2026-06-03" });
        expect(parseDay("2026-06-03", { ...en, lean: "past" })).toEqual({ kind: "day", day: "2026-06-03" });
        expect(parseDay("2026-06-03", { ...es, lean: "past" })).toEqual({ kind: "day", day: "2026-06-03" });
    });

    it("accepts the locale's own relative and month words", () => {
        expect(parseDay("ayer", { ...es, lean: "past" })).toEqual({ kind: "day", day: "2026-12-02" });
        expect(parseDay("3 de junio", { ...es, lean: "past" })).toEqual({ kind: "day", day: "2026-06-03" });
        expect(parseDay("gestern", { ...de, lean: "past" })).toEqual({ kind: "day", day: "2026-12-02" });
        expect(parseDay("3. Juni", { ...de, lean: "past" })).toEqual({ kind: "day", day: "2026-06-03" });
    });

    it("resolves an exact localized month name below the abbreviation length", () => {
        expect(parseDay("6月 3", { ...contextFor("ja"), lean: "past" })).toEqual({
            kind: "day",
            day: "2026-06-03",
        });
    });

    it("refuses years the calendar and period math cannot carry", () => {
        expect(parseDay("0001-01-15", { ...en, lean: "past" })).toEqual({
            kind: "invalid",
            reason: "outOfBounds",
        });
        expect(parseDay("1899-12-31", { ...en, lean: "past" })).toEqual({
            kind: "invalid",
            reason: "outOfBounds",
        });
        expect(parseDay("1900-01-01", { ...en, lean: "past" })).toEqual({
            kind: "day",
            day: "1900-01-01",
        });
        expect(parseDay("2100-12-31", { ...en, lean: "past" })).toEqual({
            kind: "day",
            day: "2100-12-31",
        });
        expect(parseDay("2101-01-01", { ...en, lean: "past" })).toEqual({
            kind: "invalid",
            reason: "outOfBounds",
        });
        expect(parseDay("6/3/0001", { ...en, lean: "past" })).toEqual({
            kind: "invalid",
            reason: "outOfBounds",
        });
        expect(parseDay("jun 3 0001", { ...en, lean: "past" })).toEqual({
            kind: "invalid",
            reason: "outOfBounds",
        });
        expect(parseDay("6/3/26", { ...en, lean: "past" })).toEqual({
            kind: "day",
            day: "2026-06-03",
        });
    });

    it("keeps English phrases available in other locales", () => {
        expect(parseDay("tod", { ...es, lean: "past" })).toEqual({ kind: "day", day: "2026-12-03" });
        expect(parseDay("yest", { ...es, lean: "past" })).toEqual({ kind: "day", day: "2026-12-02" });
        expect(parseDay("tmr", { ...es, lean: "past" })).toEqual({ kind: "day", day: "2026-12-04" });
        expect(parseDay("start of month", { ...es, lean: "past" })).toEqual({
            kind: "day",
            day: "2026-12-01",
        });
    });

    it("refuses offsets too large to format", () => {
        expect(parseDay("+99999999999d", { ...en, lean: "past" })).toEqual({
            kind: "invalid",
            reason: "outOfBounds",
        });
        expect(parseDay("+3000000d", { ...en, lean: "past" })).toEqual({
            kind: "invalid",
            reason: "outOfBounds",
        });
    });
});

describe("parseClock", () => {
    it("reads 12 and 24 hour forms", () => {
        expect(parseClock("9:40p", en.lexicon)).toBe(1300);
        expect(parseClock("0940", en.lexicon)).toBe(580);
        expect(parseClock("12a", en.lexicon)).toBe(0);
    });

    it("refuses an impossible time", () => {
        expect(parseClock("24:00", en.lexicon)).toBeNull();
        expect(parseClock("13pm", en.lexicon)).toBeNull();
        expect(parseClock("9:60", en.lexicon)).toBeNull();
    });
});

describe("readClockDraft", () => {
    it("reads what a time field may commit", () => {
        expect(readClockDraft("9:40p", en.lexicon, true)).toEqual({ kind: "minute", minute: 1300 });
        expect(readClockDraft("now", en.lexicon, true)).toEqual({ kind: "now" });
        expect(readClockDraft("now", en.lexicon, false)).toEqual({ kind: "invalid" });
    });

    it("never commits a blank or impossible time", () => {
        expect(readClockDraft("   ", en.lexicon, true)).toEqual({ kind: "empty" });
        expect(readClockDraft("24:00", en.lexicon, true)).toEqual({ kind: "invalid" });
        expect(readClockDraft("9:60", en.lexicon, true)).toEqual({ kind: "invalid" });
    });
});

describe("readDayDraft", () => {
    const context = { lexicon: en.lexicon, lean: "past" as const, today };

    it("commits a day and time typed into the popover", () => {
        expect(readDayDraft("2026-12-01 at 09:30", { allowsTime: true, context, optional: false })).toEqual({
            day: "2026-12-01",
            kind: "commit",
            minute: 570,
        });
        expect(readDayDraft("2026-12-01", { allowsTime: true, context, optional: false })).toEqual({
            day: "2026-12-01",
            kind: "commit",
            minute: null,
        });
        expect(readDayDraft("2026-12-01", { allowsTime: false, context, optional: false })).toEqual({
            day: "2026-12-01",
            kind: "commit",
            minute: null,
        });
    });

    it("refuses an unreadable or impossible date", () => {
        expect(readDayDraft("feb 30", { allowsTime: false, context, optional: false })).toEqual({
            kind: "invalid",
            reason: "noSuchDay",
        });
        expect(readDayDraft("nope", { allowsTime: true, context, optional: false })).toEqual({
            kind: "invalid",
            reason: "unreadable",
        });
    });

    it("treats blank as a clear only for an optional field", () => {
        expect(readDayDraft("", { allowsTime: false, context, optional: true })).toEqual({ kind: "empty" });
        expect(readDayDraft("", { allowsTime: false, context, optional: false })).toEqual({
            kind: "invalid",
            reason: "required",
        });
    });
});

describe("parseRange and parseDayTime", () => {
    it("reads a rolling range", () => {
        expect(parseRange("last 3 months", { ...en, lean: "past" })).toEqual({
            kind: "range",
            from: "2026-09-03",
            single: false,
            to: "2026-12-03",
        });
    });

    it("covers the whole calendar period, including days after today", () => {
        expect(parseRange("this month", { ...en, lean: "past", max: today })).toEqual({
            kind: "range",
            from: "2026-12-01",
            single: false,
            to: "2026-12-31",
        });
        expect(parseRange("this year", { ...en, lean: "past", max: today })).toEqual({
            kind: "range",
            from: "2026-01-01",
            single: false,
            to: "2026-12-31",
        });
        expect(parseRange("all time", { ...en, lean: "past", min: "2020-01-15", max: today })).toEqual({
            kind: "range",
            from: "",
            single: false,
            to: "",
        });
        expect(parseRange("this month", { ...es, lean: "past", max: today })).toEqual({
            kind: "range",
            from: "2026-12-01",
            single: false,
            to: "2026-12-31",
        });
    });

    it("tells an explicit one-day range from a single day", () => {
        expect(parseRange("today to today", { ...en, lean: "past" })).toEqual({
            kind: "range",
            from: today,
            single: false,
            to: today,
        });
        expect(parseRange("today", { ...en, lean: "past" })).toEqual({
            kind: "range",
            from: today,
            single: true,
            to: today,
        });
    });

    it("keeps a reversed range in the order it was typed", () => {
        expect(parseRange("2026-12-03 to 2026-12-01", { ...en, lean: "past" })).toEqual({
            kind: "range",
            from: "2026-12-03",
            reversed: true,
            single: false,
            to: "2026-12-01",
        });
        expect(parseRange("today to yesterday", { ...en, lean: "past" })).toEqual({
            kind: "range",
            from: today,
            reversed: true,
            single: false,
            to: "2026-12-02",
        });
    });

    it("refuses a rolling range too large to format", () => {
        expect(parseRange("last 99999999999 days", { ...en, lean: "past" })).toEqual({
            kind: "invalid",
            reason: "outOfBounds",
        });
    });

    it("reads a day and its time", () => {
        expect(parseDayTime("yesterday 7:40p", { ...en, lean: "past" })).toEqual({
            kind: "dayTime",
            day: "2026-12-02",
            minute: 1180,
        });
        expect(parseDayTime("yest 7:40p", { ...en, lean: "past" })).toEqual({
            kind: "dayTime",
            day: "2026-12-02",
            minute: 1180,
        });
        expect(parseDayTime("yest 7pm", { ...en, lean: "past" })).toEqual({
            kind: "dayTime",
            day: "2026-12-02",
            minute: 1140,
        });
        expect(parseDayTime("yest 7:40 pm", { ...en, lean: "past" })).toEqual({
            kind: "dayTime",
            day: "2026-12-02",
            minute: 1180,
        });
        expect(parseDayTime("yest 740pm", { ...en, lean: "past" })).toEqual({
            kind: "dayTime",
            day: "2026-12-02",
            minute: 1180,
        });
        expect(parseDayTime("yest 7 p.m.", { ...en, lean: "past" })).toEqual({
            kind: "dayTime",
            day: "2026-12-02",
            minute: 1140,
        });
        expect(parseDayTime("ayer 7 p m", { ...esClock, lean: "past" })).toEqual({
            kind: "dayTime",
            day: "2026-12-02",
            minute: 1140,
        });
    });

    it("prefers a complete date over a trailing number and accepts a bare hour", () => {
        expect(parseDayTime("june 3 2025", { ...en, lean: "past" })).toEqual({
            kind: "dayTime",
            day: "2025-06-03",
            minute: null,
        });
        expect(parseDayTime("yesterday 7", { ...en, lean: "past" })).toEqual({
            kind: "dayTime",
            day: "2026-12-02",
            minute: 420,
        });
    });
});

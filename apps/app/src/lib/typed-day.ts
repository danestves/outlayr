import { LANGUAGES } from "@outlayr/shared/i18n";

export type Lean = "past" | "future";

export type DayParse =
    | { kind: "day"; day: string }
    | { kind: "empty" }
    | { kind: "invalid"; reason: "unreadable" | "noSuchDay" | "outOfBounds" };

export type RangeParse =
    | { kind: "range"; from: string; reversed?: true; single: boolean; to: string }
    | { kind: "empty" }
    | { kind: "invalid"; reason: "unreadable" | "noSuchDay" | "outOfBounds" };

export type DayTimeParse =
    | { kind: "dayTime"; day: string; minute: number | null }
    | { kind: "empty" }
    | { kind: "invalid"; reason: "unreadable" | "noSuchDay" | "outOfBounds" };

export interface FieldWords {
    ago: string;
    allTime: string;
    am: readonly string[];
    at: string;
    clear: string;
    clockError: string;
    custom: string;
    addTime: string;
    dateLabel: string;
    endBeforeStart: string;
    endOf: string;
    from: string;
    hint: string;
    inWord: string;
    last: string;
    lastMonth: string;
    lastYear: string;
    missingTime: string;
    next: string;
    noDate: string;
    noSuchDay: string;
    now: string;
    of: string;
    outOfBounds: string;
    pm: readonly string[];
    presets: {
        endOfNextYear: string;
        in3Months: string;
        in6Months: string;
        lastFriday: string;
        lastPayday: string;
        noDate: string;
        startOfMonth: string;
        today: string;
        yesterday: string;
    };
    required: string;
    startOf: string;
    thisMonth: string;
    thisYear: string;
    timeHint: string;
    timeLabel: string;
    to: string;
    unreadable: string;
    units: {
        day: readonly string[];
        month: readonly string[];
        week: readonly string[];
        year: readonly string[];
    };
    until: string;
}

interface NamedIndex {
    index: number;
    names: readonly string[];
}

interface UnitWord {
    unit: "d" | "w" | "m" | "y";
    word: string;
}

export interface DayLexicon {
    connective: {
        ago: readonly string[];
        at: readonly string[];
        endOf: readonly string[];
        inWord: readonly string[];
        last: readonly string[];
        next: readonly string[];
        of: readonly string[];
        startOf: readonly string[];
        to: readonly string[];
    };
    dateLocale: string;
    months: readonly NamedIndex[];
    numericOrder: readonly ("d" | "m" | "y")[];
    relative: ReadonlyMap<string, number>;
    unitWords: readonly UnitWord[];
    weekdays: readonly NamedIndex[];
    words: FieldWords;
}

export interface DayContext {
    lexicon: DayLexicon;
    lean: Lean;
    max?: string;
    min?: string;
    today: string;
}

const DAY_MS = 86_400_000;
const WEEK = 7;
const MONTHS = 12;
const MIN_YEAR = 1900;
const MAX_YEAR = 2100;
const MAX_SHIFT_DAYS = 3_650_000;
const MAX_SHIFT_MONTHS = 120_000;
const RELATIVE_ALIASES: readonly (readonly [string, number])[] = [
    ["tod", 0],
    ["yest", -1],
    ["yday", -1],
    ["tmr", 1],
];

const pad = (value: number) => String(value).padStart(2, "0");

const dateLocaleOf = (locale: string) => {
    // SAFETY: locale is one of the app's declared locales; an unknown one falls back to en-US below.
    const language = LANGUAGES[locale as keyof typeof LANGUAGES];
    const date = language?.date ?? "en-US";
    return date === "en-GB" ? "en-US" : date;
};

export const normalizeTyped = (text: string) =>
    text
        .normalize("NFD")
        .replaceAll(/\p{Diacritic}/gu, "")
        .toLowerCase()
        .replaceAll(/[.,]/g, " ")
        .replaceAll(/\s+/g, " ")
        .trim();

const isoOf = (year: number, month: number, day: number) =>
    `${String(year).padStart(4, "0")}-${pad(month)}-${pad(day)}`;
const splitDay = (day: string) => {
    const [year = 0, month = 1, date = 1] = day.split("-").map(Number);
    return { date, month, year };
};
const weekdayOf = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();
const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();
const validDay = (year: number, month: number, day: number) =>
    year >= 1 && year <= 9999 && month >= 1 && month <= MONTHS && day >= 1 && day <= daysInMonth(year, month);

export const addDayStrings = (day: string, amount: number) =>
    new Date(new Date(`${day}T12:00:00Z`).getTime() + amount * DAY_MS).toISOString().slice(0, 10);

export function addMonthsClamped(day: string, amount: number) {
    const { date, month, year } = splitDay(day);
    const total = year * MONTHS + (month - 1) + amount;
    const nextYear = Math.floor(total / MONTHS);
    const nextMonth = (total % MONTHS) + 1;
    return isoOf(nextYear, nextMonth, Math.min(date, daysInMonth(nextYear, nextMonth)));
}

const withinCalendar = (day: string) => {
    const year = /^(\d{4})-\d{2}-\d{2}$/.exec(day)?.[1];
    return year !== undefined && Number(year) >= 1 ? day : null;
};

const shiftDays = (day: string, amount: number) =>
    Number.isSafeInteger(amount) && Math.abs(amount) <= MAX_SHIFT_DAYS
        ? withinCalendar(addDayStrings(day, amount))
        : null;

const shiftMonths = (day: string, amount: number) =>
    Number.isSafeInteger(amount) && Math.abs(amount) <= MAX_SHIFT_MONTHS
        ? withinCalendar(addMonthsClamped(day, amount))
        : null;

const clampDay = (year: number, month: number, day: number) =>
    isoOf(year, month, Math.min(day, daysInMonth(year, month)));

const normalizeList = (values: readonly string[]) => values.map(normalizeTyped).filter(Boolean);

const unique = (values: readonly string[]) => [...new Set(values)];

const metasOf = (locale: string) => {
    const dateLocale = dateLocaleOf(locale);
    const months = Array.from({ length: MONTHS }, (_, index) => {
        const long = new Intl.DateTimeFormat(dateLocale, { month: "long", timeZone: "UTC" }).format(
            Date.UTC(2026, index, 15)
        );
        const short = new Intl.DateTimeFormat(dateLocale, { month: "short", timeZone: "UTC" }).format(
            Date.UTC(2026, index, 15)
        );
        return { index, names: unique([normalizeTyped(long), normalizeTyped(short)]) };
    });
    const sunday = Date.UTC(2023, 11, 31, 12);
    const weekdays = Array.from({ length: WEEK }, (_, index) => {
        const at = sunday + index * DAY_MS;
        const long = new Intl.DateTimeFormat(dateLocale, { timeZone: "UTC", weekday: "long" }).format(at);
        const short = new Intl.DateTimeFormat(dateLocale, { timeZone: "UTC", weekday: "short" }).format(at);
        return { index, names: unique([normalizeTyped(long), normalizeTyped(short)]) };
    });
    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
    const relative = new Map<string, number>([
        [normalizeTyped(rtf.format(0, "day")), 0],
        [normalizeTyped(rtf.format(-1, "day")), -1],
        [normalizeTyped(rtf.format(1, "day")), 1],
    ]);
    for (const [word, offset] of RELATIVE_ALIASES) {
        relative.set(word, offset);
    }
    const order = new Intl.DateTimeFormat(dateLocale, {
        day: "numeric",
        month: "numeric",
        timeZone: "UTC",
        year: "numeric",
    })
        .formatToParts(Date.UTC(2026, 5, 3))
        .flatMap((part) => {
            if (part.type === "day") {
                return ["d" as const];
            }
            if (part.type === "month") {
                return ["m" as const];
            }
            if (part.type === "year") {
                return ["y" as const];
            }
            return [];
        });
    return { months, numericOrder: order, relative, weekdays };
};

export const ENGLISH_FIELD_WORDS: FieldWords = {
    addTime: "Add a time",
    ago: "ago",
    allTime: "all time",
    am: ["am", "a"],
    at: "at",
    clear: "Clear",
    clockError: "Use a time like 9:30 PM or 21:30",
    custom: "Custom",
    dateLabel: "Date",
    endBeforeStart: "Ends before it starts",
    endOf: "end of",
    from: "From",
    hint: "MM/DD/YYYY",
    inWord: "in",
    last: "last",
    lastMonth: "last month",
    lastYear: "last year",
    missingTime: "This time doesn't exist on that day",
    next: "next",
    noDate: "No date",
    noSuchDay: "No such day",
    now: "now",
    of: "of",
    outOfBounds: "Outside the allowed range",
    pm: ["pm", "p"],
    presets: {
        endOfNextYear: "End of next year",
        in3Months: "In 3 months",
        in6Months: "In 6 months",
        lastFriday: "Last Friday",
        lastPayday: "Last payday",
        noDate: "No date",
        startOfMonth: "Start of month",
        today: "Today",
        yesterday: "Yesterday",
    },
    required: "Pick a date first",
    startOf: "start of",
    thisMonth: "this month",
    thisYear: "this year",
    timeHint: "Type any time, 21:40 or 9:40p",
    timeLabel: "Time",
    to: "to",
    unreadable: "Unreadable date",
    units: {
        day: ["day", "days"],
        month: ["month", "months"],
        week: ["week", "weeks"],
        year: ["year", "years"],
    },
    until: "Until",
};

const unitWordsOf = (words: FieldWords): UnitWord[] => {
    const groups: readonly [UnitWord["unit"], readonly string[]][] = [
        ["d", ["d", ...words.units.day]],
        ["w", ["w", ...words.units.week]],
        ["m", ["m", ...words.units.month]],
        ["y", ["y", ...words.units.year]],
    ];
    return groups.flatMap(([unit, values]) => normalizeList(values).map((word) => ({ unit, word })));
};

const mergeNamed = (local: readonly NamedIndex[], english: readonly NamedIndex[]) =>
    local.map((entry) => ({
        index: entry.index,
        names: unique([...entry.names, ...(english[entry.index]?.names ?? [])]),
    }));

function compile(locale: string, words: FieldWords): DayLexicon {
    const metas = metasOf(locale);
    const connective = {
        ago: normalizeList([words.ago]),
        at: normalizeList([words.at, "@"]),
        endOf: normalizeList([words.endOf]),
        inWord: normalizeList([words.inWord]),
        last: normalizeList([words.last]),
        next: normalizeList([words.next]),
        of: normalizeList([words.of]),
        startOf: normalizeList([words.startOf]),
        to: normalizeList([words.to]),
    };
    return {
        connective,
        dateLocale: dateLocaleOf(locale),
        months: metas.months,
        numericOrder: metas.numericOrder,
        relative: metas.relative,
        unitWords: unitWordsOf(words),
        weekdays: metas.weekdays,
        words,
    };
}

const ENGLISH_LEXICON = compile("en", ENGLISH_FIELD_WORDS);

export function dayLexicon(locale: string, words: FieldWords): DayLexicon {
    const local = compile(locale, words);
    const relative = new Map(ENGLISH_LEXICON.relative);
    for (const [word, offset] of local.relative) {
        relative.set(word, offset);
    }
    const mergeWords = (key: keyof DayLexicon["connective"]) =>
        unique([...local.connective[key], ...ENGLISH_LEXICON.connective[key]]);
    return {
        connective: {
            ago: mergeWords("ago"),
            at: mergeWords("at"),
            endOf: mergeWords("endOf"),
            inWord: mergeWords("inWord"),
            last: mergeWords("last"),
            next: mergeWords("next"),
            of: mergeWords("of"),
            startOf: mergeWords("startOf"),
            to: mergeWords("to"),
        },
        dateLocale: local.dateLocale,
        months: mergeNamed(local.months, ENGLISH_LEXICON.months),
        numericOrder: local.numericOrder,
        relative,
        unitWords: [...local.unitWords, ...ENGLISH_LEXICON.unitWords].toSorted(
            (left, right) => right.word.length - left.word.length
        ),
        weekdays: mergeNamed(local.weekdays, ENGLISH_LEXICON.weekdays),
        words,
    };
}

const inBounds = (day: string, context: Pick<DayContext, "min" | "max">) =>
    (context.min === undefined || day >= context.min) && (context.max === undefined || day <= context.max);

const result = (day: string, context: Pick<DayContext, "min" | "max">): DayParse => {
    const { date, month, year } = splitDay(day);
    if (!validDay(year, month, date)) {
        return { kind: "invalid", reason: "noSuchDay" };
    }
    if (year < MIN_YEAR || year > MAX_YEAR) {
        return { kind: "invalid", reason: "outOfBounds" };
    }
    return inBounds(day, context) ? { kind: "day", day } : { kind: "invalid", reason: "outOfBounds" };
};

const matchNamed = (token: string, entries: readonly NamedIndex[], minimum: number) => {
    const exact = entries.filter((entry) => entry.names.includes(token));
    if (exact.length > 0) {
        return exact.length === 1 ? (exact[0]?.index ?? null) : "ambiguous";
    }
    if (token.length < minimum) {
        return null;
    }
    const found = entries.filter((entry) => entry.names.some((name) => name.startsWith(token)));
    const indexes = unique(found.map((entry) => String(entry.index)));
    if (indexes.length === 0) {
        return null;
    }
    return indexes.length === 1 ? (found[0]?.index ?? null) : "ambiguous";
};

const matchMonth = (token: string, lexicon: DayLexicon) => matchNamed(token, lexicon.months, 3);
const matchWeekday = (token: string, lexicon: DayLexicon) => matchNamed(token, lexicon.weekdays, 2);

const stripAffix = (text: string, phrases: readonly string[]) => {
    for (const phrase of phrases.toSorted((left, right) => right.length - left.length)) {
        if (text.startsWith(`${phrase} `)) {
            return { hit: true, text: text.slice(phrase.length + 1).trim() };
        }
        if (text.endsWith(` ${phrase}`)) {
            return { hit: true, text: text.slice(0, -(phrase.length + 1)).trim() };
        }
    }
    return { hit: false, text };
};

const unitPattern = (lexicon: DayLexicon) =>
    lexicon.unitWords
        .map((entry) => entry.word.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&"))
        .toSorted((left, right) => right.length - left.length)
        .join("|");

const parseOffset = (text: string, context: DayContext): DayParse | null => {
    const ago = stripAffix(text, context.lexicon.connective.ago);
    const forward = stripAffix(ago.text, context.lexicon.connective.inWord);
    const body = forward.text;
    if (body === "") {
        return null;
    }
    const signed = /^([+-]\d+)$/.exec(body);
    const withUnit = new RegExp(`^([+-]?\\d+)\\s*(${unitPattern(context.lexicon)})$`).exec(body);
    if (signed === null && withUnit === null) {
        return null;
    }
    const amount = Number((signed ?? withUnit)?.[1] ?? 0);
    const rawUnit = withUnit?.[2] ?? "d";
    const unit = context.lexicon.unitWords.find((entry) => entry.word === rawUnit)?.unit ?? "d";
    const direction = ago.hit ? -1 : 1;
    const delta = amount < 0 ? amount : amount * direction;
    let day: string | null;
    if (unit === "m") {
        day = shiftMonths(context.today, delta);
    } else if (unit === "y") {
        day = shiftMonths(context.today, delta * MONTHS);
    } else {
        day = shiftDays(context.today, unit === "w" ? delta * WEEK : delta);
    }
    return day === null ? { kind: "invalid", reason: "outOfBounds" } : result(day, context);
};

const parseMonthPhrase = (text: string, context: DayContext): DayParse | null => {
    const { connective, words } = context.lexicon;
    const monthWord = normalizeTyped(words.units.month[0] ?? "");
    const englishMonth = normalizeTyped(ENGLISH_FIELD_WORDS.units.month[0] ?? "");
    const start = unique([
        ...connective.startOf.map((word) => `${word} ${monthWord}`),
        ...ENGLISH_LEXICON.connective.startOf.map((word) => `${word} ${englishMonth}`),
        "som",
    ]);
    const end = unique([
        ...connective.endOf.map((word) => `${word} ${monthWord}`),
        ...ENGLISH_LEXICON.connective.endOf.map((word) => `${word} ${englishMonth}`),
        "eom",
    ]);
    const { month, year } = splitDay(context.today);
    if (start.includes(text)) {
        return result(isoOf(year, month, 1), context);
    }
    if (end.includes(text)) {
        return result(isoOf(year, month, daysInMonth(year, month)), context);
    }
    const last = unique([
        ...connective.last.flatMap((word) => [`${word} ${monthWord}`, `${word} mo`]),
        ...ENGLISH_LEXICON.connective.last.map((word) => `${word} ${englishMonth}`),
    ]);
    if (last.includes(text)) {
        const previous = addMonthsClamped(isoOf(year, month, 1), -1);
        return result(previous, context);
    }
    return null;
};

const parseWeekday = (text: string, context: DayContext): DayParse | null => {
    const tokens = text.split(" ");
    const { connective } = context.lexicon;
    let direction: "last" | "next" | "bare" | null = null;
    if (tokens.length > 1 && connective.last.includes(tokens[0] ?? "")) {
        direction = "last";
    } else if (tokens.length > 1 && connective.next.includes(tokens[0] ?? "")) {
        direction = "next";
    } else if (tokens.length === 1) {
        direction = "bare";
    }
    if (direction === null) {
        return null;
    }
    const token = tokens.at(-1) ?? "";
    const weekday = matchWeekday(token, context.lexicon);
    if (weekday === null || weekday === "ambiguous") {
        return null;
    }
    const current = weekdayOf(context.today);
    const gap = (current - weekday + WEEK) % WEEK;
    const ahead = (weekday - current + WEEK) % WEEK;
    let step = ahead;
    if (direction === "last") {
        step = gap === 0 ? -WEEK : -gap;
    } else if (direction === "next") {
        step = ahead === 0 ? WEEK : ahead;
    } else if (context.lean === "past") {
        step = -gap;
    }
    return result(addDayStrings(context.today, step), context);
};

const resolveMonthDay = (month: number, date: number | null, year: number | null, context: DayContext) => {
    const today = splitDay(context.today);
    if (year !== null) {
        if (!validDay(year, month, date ?? 1)) {
            return { kind: "invalid", reason: "noSuchDay" } as const;
        }
        if (date !== null) {
            return result(isoOf(year, month, date), context);
        }
        return result(isoOf(year, month, context.lean === "past" ? 1 : daysInMonth(year, month)), context);
    }
    if (date !== null) {
        const candidate = isoOf(today.year, month, date);
        if (!validDay(today.year, month, date)) {
            return { kind: "invalid", reason: "noSuchDay" } as const;
        }
        if (context.lean === "past") {
            return result(candidate <= context.today ? candidate : isoOf(today.year - 1, month, date), context);
        }
        return result(candidate >= context.today ? candidate : isoOf(today.year + 1, month, date), context);
    }
    if (context.lean === "past") {
        const first = isoOf(today.year, month, 1);
        return result(first <= context.today ? first : isoOf(today.year - 1, month, 1), context);
    }
    const last = isoOf(today.year, month, daysInMonth(today.year, month));
    return result(
        last >= context.today ? last : isoOf(today.year + 1, month, daysInMonth(today.year + 1, month)),
        context
    );
};

const asYear = (value: number, digits: number) => (digits === 2 ? 2000 + value : value);

const parseMonthDay = (text: string, context: DayContext): DayParse | null => {
    const tokens = text.split(" ").filter((token) => token !== "");
    const fillers = new Set(context.lexicon.connective.of);
    const months: number[] = [];
    for (const token of tokens) {
        const month = matchMonth(token, context.lexicon);
        if (month === "ambiguous") {
            return { kind: "invalid", reason: "unreadable" };
        }
        if (month !== null) {
            months.push(month);
        }
    }
    if (months.length !== 1) {
        return null;
    }
    const [month] = months;
    if (month === undefined) {
        return null;
    }
    const rest = tokens.filter(
        (token) => token !== "" && !fillers.has(token) && matchMonth(token, context.lexicon) === null
    );
    if (rest.some((token) => !/^\d+$/.test(token))) {
        return { kind: "invalid", reason: "unreadable" };
    }
    const numbers = rest.map(Number);
    if (numbers.length > 2) {
        return { kind: "invalid", reason: "unreadable" };
    }
    let date: number | null = null;
    let year: number | null = null;
    if (numbers.length === 1) {
        const [value = 0] = numbers;
        if (value >= 32) {
            year = asYear(value, (rest[0] ?? "").length);
        } else {
            date = value;
        }
    } else if (numbers.length === 2) {
        const [first = 0, second = 0] = numbers;
        if (first > 31) {
            year = asYear(first, (rest[0] ?? "").length);
            date = second;
        } else {
            date = first;
            year = asYear(second, (rest[1] ?? "").length);
        }
    }
    if (date !== null && (date < 1 || date > 31)) {
        return { kind: "invalid", reason: "noSuchDay" };
    }
    return resolveMonthDay(month + 1, date, year, context);
};

const parseNumeric = (text: string, context: DayContext): DayParse | null => {
    const match = /^(\d{1,4})[/.\-\s](\d{1,2})(?:[/.\-\s](\d{1,4}))?$/.exec(text);
    if (match === null) {
        return null;
    }
    const values = [match[1] ?? "", match[2] ?? "", match[3]].filter((value): value is string => value !== undefined);
    const numbers = values.map(Number);
    const order = context.lexicon.numericOrder;
    const slots = numbers.length === 2 && order[0] === "y" ? order.slice(1, 3) : order.slice(0, numbers.length);
    if (slots.length !== numbers.length) {
        return null;
    }
    const read = (unit: "d" | "m" | "y") => numbers[slots.indexOf(unit)];
    const month = read("m");
    const date = read("d");
    const rawYear = read("y");
    const year = rawYear === undefined ? null : asYear(rawYear, (values[slots.indexOf("y")] ?? "").length);
    if (month === undefined || date === undefined) {
        return null;
    }
    if (month < 1 || month > MONTHS || date < 1 || date > 31) {
        return { kind: "invalid", reason: "noSuchDay" };
    }
    return resolveMonthDay(month, date, year, context);
};

const parseRelative = (text: string, context: DayContext) => {
    const offset = context.lexicon.relative.get(text);
    if (offset === undefined) {
        return null;
    }
    return result(addDayStrings(context.today, offset), context);
};

const parseBareNumber = (text: string, context: DayContext): DayParse | null => {
    if (!/^\d{1,2}$/.test(text)) {
        return null;
    }
    const value = Number(text);
    if (value < 1 || value > 31) {
        return null;
    }
    const today = splitDay(context.today);
    if (context.lean === "past") {
        return result(
            value <= today.date
                ? clampDay(today.year, today.month, value)
                : addMonthsClamped(isoOf(today.year, today.month, value), -1),
            context
        );
    }
    return result(
        value >= today.date
            ? clampDay(today.year, today.month, value)
            : addMonthsClamped(isoOf(today.year, today.month, value), 1),
        context
    );
};

function parseIso(text: string, context: DayContext): DayParse | null {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
        return null;
    }
    return result(text, context);
}

export function parseDay(text: string, context: DayContext): DayParse {
    const normalized = normalizeTyped(text);
    if (normalized === "") {
        return { kind: "empty" };
    }
    return (
        parseIso(normalized, context) ??
        parseRelative(normalized, context) ??
        parseOffset(normalized, context) ??
        parseMonthPhrase(normalized, context) ??
        parseWeekday(normalized, context) ??
        parseMonthDay(normalized, context) ??
        parseNumeric(normalized, context) ??
        parseBareNumber(normalized, context) ?? { kind: "invalid", reason: "unreadable" }
    );
}

const rangeOf = (from: string, to: string): RangeParse => ({ kind: "range", from, single: false, to });

const rangeSpecial = (text: string, context: DayContext): RangeParse | null => {
    const { words } = context.lexicon;
    const today = splitDay(context.today);
    const monthStart = isoOf(today.year, today.month, 1);
    const monthEnd = isoOf(today.year, today.month, daysInMonth(today.year, today.month));
    const previousMonthStart = addMonthsClamped(monthStart, -1);
    const previousMonthEnd = addDayStrings(monthStart, -1);
    const yearStart = isoOf(today.year, 1, 1);
    const yearEnd = isoOf(today.year, MONTHS, 31);
    const previousYearStart = isoOf(today.year - 1, 1, 1);
    const previousYearEnd = isoOf(today.year - 1, MONTHS, 31);
    const phrase = (local: string, english: string) =>
        text === normalizeTyped(local) || text === normalizeTyped(english);
    if (phrase(words.allTime, ENGLISH_FIELD_WORDS.allTime)) {
        return rangeOf("", "");
    }
    if (phrase(words.thisMonth, ENGLISH_FIELD_WORDS.thisMonth)) {
        return rangeOf(monthStart, monthEnd);
    }
    if (phrase(words.lastMonth, ENGLISH_FIELD_WORDS.lastMonth)) {
        return rangeOf(previousMonthStart, previousMonthEnd);
    }
    if (phrase(words.thisYear, ENGLISH_FIELD_WORDS.thisYear)) {
        return rangeOf(yearStart, yearEnd);
    }
    if (phrase(words.lastYear, ENGLISH_FIELD_WORDS.lastYear)) {
        return rangeOf(previousYearStart, previousYearEnd);
    }
    const lastWord = context.lexicon.connective.last.join("|");
    const units = unitPattern(context.lexicon);
    const lastMatch =
        new RegExp(`^(?:${lastWord})\\s+(\\d+)\\s*(${units})$`).exec(text) ??
        new RegExp(`^(${units})\\s+(\\d+)\\s+(?:${lastWord})$`).exec(text);
    if (lastMatch !== null) {
        const swapped = new RegExp(`^(${units})\\s+(\\d+)`).test(text);
        const amount = Number(swapped ? lastMatch[2] : lastMatch[1]);
        const rawUnit = swapped ? lastMatch[1] : lastMatch[2];
        const unit = context.lexicon.unitWords.find((entry) => entry.word === rawUnit)?.unit ?? "d";
        let from: string | null;
        if (unit === "m") {
            from = shiftMonths(context.today, -amount);
        } else if (unit === "y") {
            from = shiftMonths(context.today, -amount * MONTHS);
        } else {
            from = shiftDays(context.today, unit === "w" ? -amount * WEEK : -amount);
        }
        return from === null ? { kind: "invalid", reason: "outOfBounds" } : rangeOf(from, context.today);
    }
    return null;
};

export function parseRange(text: string, context: DayContext): RangeParse {
    const normalized = normalizeTyped(text);
    if (normalized === "") {
        return { kind: "empty" };
    }
    const special = rangeSpecial(normalized, context);
    if (special !== null) {
        return special;
    }
    const connectors = unique([...context.lexicon.connective.to, ...ENGLISH_LEXICON.connective.to])
        .filter(Boolean)
        .toSorted((left, right) => right.length - left.length);
    const splitAt = (connector: string) => {
        const at = normalized.indexOf(` ${connector} `);
        return at === -1 ? null : ([normalized.slice(0, at), normalized.slice(at + connector.length + 2)] as const);
    };
    const dash = normalized.split(" - ");
    const fromDash: [string, string] | null = dash.length === 2 ? [dash[0] ?? "", dash[1] ?? ""] : null;
    const parts = connectors.map(splitAt).find((part) => part !== null) ?? fromDash;
    if (parts !== null) {
        const [left, right] = parts;
        const from = parseDay(left, context);
        if (from.kind !== "day") {
            return from.kind === "empty" ? { kind: "empty" } : from;
        }
        const to = parseDay(right, context);
        if (to.kind !== "day") {
            return to.kind === "empty" ? { kind: "empty" } : to;
        }
        return from.day <= to.day
            ? { kind: "range", from: from.day, single: false, to: to.day }
            : { kind: "range", from: from.day, reversed: true, single: false, to: to.day };
    }
    const day = parseDay(normalized, context);
    return day.kind === "day" ? { kind: "range", from: day.day, single: true, to: day.day } : day;
}

interface ClockMark {
    mode: "am" | "pm";
    word: string;
}

const clockMarks = (lexicon: DayLexicon): ClockMark[] =>
    [
        ...lexicon.words.am.map((word) => ({ mode: "am" as const, word: normalizeTyped(word) })),
        ...lexicon.words.pm.map((word) => ({ mode: "pm" as const, word: normalizeTyped(word) })),
    ].filter((entry) => entry.word !== "");

const markAtEnd = (text: string, marks: readonly ClockMark[]) => {
    for (const mark of marks.toSorted((left, right) => right.word.length - left.word.length)) {
        if (text.endsWith(` ${mark.word}`)) {
            return { mode: mark.mode, text: text.slice(0, -(mark.word.length + 1)).trim() };
        }
        if (text.endsWith(mark.word)) {
            return { mode: mark.mode, text: text.slice(0, -mark.word.length).trim() };
        }
    }
    return null;
};

const markAtStart = (text: string, marks: readonly ClockMark[]) => {
    for (const mark of marks.toSorted((left, right) => right.word.length - left.word.length)) {
        if (text.startsWith(`${mark.word} `)) {
            return { mode: mark.mode, text: text.slice(mark.word.length + 1).trim() };
        }
        if (text.startsWith(mark.word)) {
            return { mode: mark.mode, text: text.slice(mark.word.length).trim() };
        }
    }
    return null;
};

// "7 p m" is what "7 p.m." normalizes to, and both parsers need it read as "7 pm".
const compactMarks = (text: string) => text.replace(/\b([ap]) m$/, "$1m");

export function parseClock(text: string, lexicon: DayLexicon): number | null {
    const normalized = compactMarks(normalizeTyped(text));
    if (normalized === "" || normalized === normalizeTyped(lexicon.words.now)) {
        return null;
    }
    const marks = clockMarks(lexicon);
    const suffix = markAtEnd(normalized, marks);
    let body = suffix?.text ?? normalized;
    let period = suffix?.mode ?? null;
    if (period === null) {
        const prefix = markAtStart(body, marks);
        if (prefix !== null) {
            period = prefix.mode;
            body = prefix.text;
        }
    }
    const withColon = /^(\d{1,2}):(\d{1,2})$/.exec(body);
    const digits = /^\d{1,4}$/.exec(body);
    let hours: number;
    let minutes: number;
    if (withColon !== null) {
        hours = Number(withColon[1]);
        minutes = Number(withColon[2]);
    } else if (digits === null) {
        return null;
    } else {
        const value = digits[0] ?? "";
        if (value.length <= 2) {
            hours = Number(value);
            minutes = 0;
        } else if (value.length === 3) {
            hours = Number(value.slice(0, 1));
            minutes = Number(value.slice(1));
        } else {
            hours = Number(value.slice(0, 2));
            minutes = Number(value.slice(2));
        }
    }
    if (minutes > 59) {
        return null;
    }
    if (period === null) {
        return hours <= 23 ? hours * 60 + minutes : null;
    }
    if (hours < 1 || hours > 12) {
        return null;
    }
    const hour = hours === 12 ? 0 : hours;
    return (period === "pm" ? hour + 12 : hour) * 60 + minutes;
}

export type ClockDraftRead =
    | { kind: "empty" }
    | { kind: "invalid" }
    | { kind: "minute"; minute: number }
    | { kind: "now" };

/** What a time field's visible text means: an empty clock is never a value. */
export function readClockDraft(text: string, lexicon: DayLexicon, canNow: boolean): ClockDraftRead {
    const normalized = normalizeTyped(text);
    if (normalized === "") {
        return { kind: "empty" };
    }
    if (normalized === normalizeTyped(lexicon.words.now)) {
        return canNow ? { kind: "now" } : { kind: "invalid" };
    }
    const minute = parseClock(text, lexicon);
    return minute === null ? { kind: "invalid" } : { kind: "minute", minute };
}

const clockLike = (text: string, lexicon: DayLexicon) => {
    const normalized = compactMarks(text);
    if (normalized.includes(":")) {
        return true;
    }
    const marks = clockMarks(lexicon);
    const suffix = markAtEnd(normalized, marks);
    if (suffix !== null && /^\d{1,4}$/.test(suffix.text)) {
        return true;
    }
    const prefix = markAtStart(normalized, marks);
    return prefix !== null && /^\d{1,4}$/.test(prefix.text);
};

export function parseDayTime(text: string, context: DayContext): DayTimeParse {
    const normalized = normalizeTyped(text);
    if (normalized === "") {
        return { kind: "empty" };
    }
    const atWords = unique([...context.lexicon.connective.at, ...ENGLISH_LEXICON.connective.at]);
    const [withAt] = atWords
        .map((word) => normalized.lastIndexOf(` ${word} `))
        .filter((index) => index >= 0)
        .toSorted((left, right) => right - left);
    const candidates: { clock: string; day: string }[] = [];
    if (withAt !== undefined) {
        const word = atWords.find((entry) => normalized.slice(withAt, withAt + entry.length + 2).includes(entry)) ?? "";
        candidates.push({
            clock: normalized.slice(withAt + word.length + 2),
            day: normalized.slice(0, withAt),
        });
    }
    const tokens = normalized.split(" ");
    for (let index = tokens.length - 1; index > 0; index -= 1) {
        const clock = tokens.slice(index).join(" ");
        if (clockLike(clock, context.lexicon)) {
            candidates.push({ clock, day: tokens.slice(0, index).join(" ") });
        }
    }
    let invalid: DayTimeParse | null = null;
    for (const candidate of candidates) {
        const day = parseDay(candidate.day, context);
        if (day.kind === "invalid") {
            invalid ??= day;
            continue;
        }
        if (day.kind !== "day") {
            continue;
        }
        const minute = parseClock(candidate.clock, context.lexicon);
        if (minute !== null) {
            return { kind: "dayTime", day: day.day, minute };
        }
    }
    const day = parseDay(normalized, context);
    if (day.kind === "day") {
        return { kind: "dayTime", day: day.day, minute: null };
    }
    const hour = tokens.at(-1) ?? "";
    if (/^\d{1,2}$/.test(hour)) {
        const head = parseDay(tokens.slice(0, -1).join(" "), context);
        const minute = parseClock(hour, context.lexicon);
        if (head.kind === "day" && minute !== null) {
            return { kind: "dayTime", day: head.day, minute };
        }
    }
    return invalid ?? day;
}

export type DayDraftRead =
    | { day: string; kind: "commit"; minute: number | null }
    | { kind: "empty" }
    | { kind: "invalid"; reason: "noSuchDay" | "outOfBounds" | "required" | "unreadable" };

/** What a date field's visible text means: blank is a clear only when the field is optional. */
export function readDayDraft(
    text: string,
    {
        allowsTime,
        context,
        optional,
    }: {
        allowsTime: boolean;
        context: DayContext;
        optional: boolean;
    }
): DayDraftRead {
    if (normalizeTyped(text) === "") {
        return optional ? { kind: "empty" } : { kind: "invalid", reason: "required" };
    }
    if (allowsTime) {
        const parsed = parseDayTime(text, context);
        if (parsed.kind === "dayTime") {
            return { day: parsed.day, kind: "commit", minute: parsed.minute };
        }
        return { kind: "invalid", reason: parsed.kind === "invalid" ? parsed.reason : "unreadable" };
    }
    const parsed = parseDay(text, context);
    if (parsed.kind === "day") {
        return { day: parsed.day, kind: "commit", minute: null };
    }
    return { kind: "invalid", reason: parsed.kind === "invalid" ? parsed.reason : "unreadable" };
}

export interface DayPreset {
    day: string | null;
    key:
        | "today"
        | "yesterday"
        | "lastFriday"
        | "startOfMonth"
        | "lastPayday"
        | "noDate"
        | "in3Months"
        | "in6Months"
        | "endOfNextYear";
}

export function dayPresets({
    firstDayOfMonth,
    lean,
    max,
    min,
    optional,
    today,
}: {
    firstDayOfMonth: number;
    lean: Lean;
    max?: string;
    min?: string;
    optional: boolean;
    today: string;
}): DayPreset[] {
    const todayParts = splitDay(today);
    const lastFriday = addDayStrings(today, -((weekdayOf(today) - 5 + WEEK) % WEEK || WEEK));
    const monthStart = isoOf(todayParts.year, todayParts.month, 1);
    const payday = clampDay(todayParts.year, todayParts.month, firstDayOfMonth);
    const lastPayday = payday <= today ? payday : addMonthsClamped(payday, -1);
    const allowed = (day: string | null) =>
        day === null || ((min === undefined || day >= min) && (max === undefined || day <= max));
    const presets: DayPreset[] =
        lean === "future"
            ? [
                  ...(optional ? [{ day: null, key: "noDate" as const }] : []),
                  { day: addMonthsClamped(today, 3), key: "in3Months" },
                  { day: addMonthsClamped(today, 6), key: "in6Months" },
                  { day: isoOf(todayParts.year + 1, 12, 31), key: "endOfNextYear" },
              ]
            : [
                  { day: today, key: "today" },
                  { day: addDayStrings(today, -1), key: "yesterday" },
                  { day: lastFriday, key: "lastFriday" },
                  { day: monthStart, key: "startOfMonth" },
                  ...(firstDayOfMonth === 1 ? [] : [{ day: lastPayday, key: "lastPayday" as const }]),
              ];
    return presets.filter((preset) => allowed(preset.day));
}

const orderText = (day: string, order: readonly ("d" | "m" | "y")[]) => {
    const { date, month, year } = splitDay(day);
    return order.map((unit) => (unit === "y" ? String(year) : pad(unit === "m" ? month : date))).join("/");
};

export const formatDayInput = (day: string, lexicon: DayLexicon) => orderText(day, lexicon.numericOrder);

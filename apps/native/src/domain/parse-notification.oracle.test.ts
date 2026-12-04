/** Owns `parseNotification`'s printed amount, named merchant, money direction, and its no-charge drop. */
import { differs, oracleProperty, pass, violation } from "@tanstack/oracles";
import type { Observation, Verdict } from "@tanstack/oracles";
import * as fc from "fast-check";

import { hasChargeAmount, NOTIFICATION_PATTERNS, parseNotification } from "./parse-notification";

const observed = (observations: readonly Observation[], checkpoint: string): unknown =>
    observations.find((observation) => observation.checkpoint === checkpoint)?.value;

const errorOf = (error: unknown): { error: string } => ({
    error: error instanceof Error ? error.message : String(error),
});

function readAmount(text: string): unknown {
    try {
        const read = parseNotification(text);
        return read === null ? null : { amount: read.amount, amountText: read.amountText };
    } catch (error) {
        return errorOf(error);
    }
}

function readMerchant(text: string): unknown {
    try {
        const read = parseNotification(text);
        return read === null ? null : { income: read.income, merchant: read.merchant };
    } catch (error) {
        return errorOf(error);
    }
}

function readGate(text: string): unknown {
    try {
        return { gate: hasChargeAmount(text), read: parseNotification(text) };
    } catch (error) {
        return errorOf(error);
    }
}

function readNull(text: string): unknown {
    try {
        return parseNotification(text);
    } catch (error) {
        return errorOf(error);
    }
}

// Amount: the figure as printed.

interface Unit {
    after: string;
    before: string;
    dinar?: true;
}

const UNITS: readonly Unit[] = [
    { after: "", before: "$" },
    { after: "", before: "€" },
    { after: "", before: "Bs. " },
    { after: "", before: "Bs " },
    { after: "", before: "USD " },
    { after: "", before: "US$ " },
    { after: "", before: "RD$ " },
    { after: " USD", before: "" },
    { after: " EUR", before: "" },
    { after: " €", before: "" },
    { after: "", before: "KWD ", dinar: true },
    { after: " KWD", before: "", dinar: true },
];

const SENTENCES: readonly ((figure: string) => string)[] = [
    (figure) => `You spent ${figure} at STARBUCKS.`,
    (figure) => `Compra aprobada por ${figure} en FARMATODO con tarjeta terminada en 1234`,
    (figure) => `Paid ${figure} to Wolt Hungary`,
    (figure) => `Purchase alert\nYou made a ${figure} purchase at STARBUCKS with your card ending in 4321.`,
];

const BALANCES = [
    "",
    " Available balance $180.00",
    ". Available balance: $1,180.50",
    " Saldo disponible Bs. 1.234,56",
    "\nSaldo disponible: 999,99",
] as const;

interface FigureHistory {
    balance: number;
    decimals: 0 | 1 | 2;
    digits: string;
    group: boolean;
    int: number;
    sentence: number;
    style: "en" | "es";
    unit: number;
}

const figureHistory: fc.Arbitrary<FigureHistory> = fc.record({
    balance: fc.nat(BALANCES.length - 1),
    decimals: fc.constantFrom<0 | 1 | 2>(0, 1, 2),
    digits: fc.stringMatching(/^\d{3}$/),
    group: fc.boolean(),
    int: fc.oneof(
        fc.integer({ max: 999, min: 1 }),
        fc.integer({ max: 99_999, min: 1 }),
        fc.integer({ max: 99_999_999, min: 1 })
    ),
    sentence: fc.nat(SENTENCES.length - 1),
    style: fc.constantFrom<"en" | "es">("en", "es"),
    unit: fc.nat(UNITS.length - 1),
});

const groupDigits = (digits: number, separator: string): string =>
    String(digits).replaceAll(/\B(?=(?:\d{3})+(?!\d))/g, separator);

function printedFigure(history: FigureHistory): { amount: number; text: string } {
    const unit = UNITS[history.unit];
    if (unit === undefined) {
        throw new Error("unit index out of range");
    }
    const frac =
        unit.dinar === true && history.decimals > 0 ? history.digits : history.digits.slice(0, history.decimals);
    const [group, decimal] = history.style === "en" ? [",", "."] : [".", ","];
    const lone = unit.dinar === true && frac === "" && history.int < 1_000_000;
    const whole = history.group && !lone ? groupDigits(history.int, group) : String(history.int);
    const number = frac === "" ? whole : `${whole}${decimal}${frac}`;
    return { amount: Number(`${history.int}.${frac || "0"}`), text: `${unit.before}${number}${unit.after}` };
}

oracleProperty({
    calibrations: [
        {
            corrupt: (trace) =>
                trace.map((observation) =>
                    observation.checkpoint === "read"
                        ? { ...observation, value: { amount: 1, amountText: "1" } }
                        : observation
                ),
            history: { fixed: "a grouped European figure before a balance" },
            law: "amount as printed",
            name: "a reader that returns the wrong amount is rejected",
        },
    ],
    check: (plan, observations, expected) =>
        differs("read", "amount as printed", observed(observations, "read"), expected) ?? pass,
    driver: (plan, observe) => {
        const { text } = printedFigure(plan);
        const sentence = SENTENCES[plan.sentence];
        observe("read", readAmount(`${sentence?.(text) ?? ""}${BALANCES[plan.balance] ?? ""}`));
    },
    histories: {
        arbitrary: figureHistory,
        constructed: [
            {
                build: (generated): FigureHistory => ({
                    ...generated,
                    decimals: 2,
                    digits: "500",
                    group: true,
                    int: 1250,
                    style: "es",
                    unit: 2,
                }),
                enters: ["european grouping"],
                name: "a European grouped figure",
            },
            {
                build: (generated): FigureHistory => ({
                    ...generated,
                    decimals: 1,
                    digits: "250",
                    group: true,
                    int: 1,
                    unit: 10,
                }),
                enters: ["dinar"],
                name: "a three-decimal dinar",
            },
            {
                build: (generated): FigureHistory => ({
                    ...generated,
                    decimals: 0,
                    group: true,
                    int: 1_250_500,
                    unit: 10,
                }),
                enters: ["dinar whole"],
                name: "a dinar figure with grouped whole units",
            },
            {
                build: (generated): FigureHistory => ({
                    ...generated,
                    balance: 2,
                    decimals: 2,
                    digits: "400",
                    int: 20,
                    style: "en",
                }),
                enters: ["balance"],
                name: "a balance after the purchase",
            },
        ],
        fixed: [
            {
                enters: ["european grouping", "balance"],
                history: {
                    balance: 3,
                    decimals: 2,
                    digits: "000",
                    group: true,
                    int: 1_250_000,
                    sentence: 1,
                    style: "es",
                    unit: 2,
                },
                name: "a grouped European figure before a balance",
            },
        ],
        fixedSeeds: [1],
        runs: 300,
        states: ["european grouping", "dinar", "dinar whole", "balance"],
    },
    id: "parseNotification reads the printed amount",
    law: {
        authority:
            "parse-notification.test.ts:115 'reads a Spanish bank push with European grouping and a code'; :131 'reads a dot that groups thousands with no decimals, as Colombian and Chilean pesos print' (KWD 1.250 is 1.25); :160 'takes the amount when the unit trails the number'; :374 'keeps a purchase that a discount or a balance shares the text with'; parse-notification.ts:225 comment 'One kind of separator that repeats, or that leaves three digits, is grouping ... A three-decimal dinar keeps its decimals'",
        limits: "up to two decimals, or three for KWD or none with grouped whole units, with a space, symbol or code unit; space and apostrophe grouping are their own law, no Indian grouping, no negative figure, no figure longer than eight digits; the integer part is at least 1",
        statement:
            "For every positive amount printed with US or European grouping or none, up to two decimals (three for a dinar), a symbol or code before or after, in a purchase sentence that may be followed by a balance, parseNotification returns that amount, and amountText is the figure as printed.",
    },
    model: (plan) => {
        const { amount, text } = printedFigure(plan);
        return { amount, amountText: text.trim() };
    },
    owns: ["src/domain/parse-notification.ts#parseNotification"],
    reached: (plan) => [
        ...(plan.style === "es" && plan.group && plan.int >= 1000 ? ["european grouping"] : []),
        ...(UNITS[plan.unit]?.dinar === true && plan.decimals > 0 ? ["dinar"] : []),
        ...(UNITS[plan.unit]?.dinar === true && plan.decimals === 0 && plan.int >= 1_000_000 && plan.group
            ? ["dinar whole"]
            : []),
        ...(plan.balance > 0 ? ["balance"] : []),
    ],
});

// Grouping: a space, a no-break space, a narrow no-break space or an apostrophe between groups of three.

const GROUP_SEPARATORS = [" ", "\u00A0", "\u202F", "'", "\u2019"] as const;

const GROUP_UNITS: readonly Unit[] = [
    { after: "", before: "CHF " },
    { after: " EUR", before: "" },
    { after: "", before: "USD " },
    { after: " €", before: "" },
];

const GROUP_LEADS = ["", "Card 1234 charged ", "Paid 1234 567 charged "] as const;

interface GroupedHistory {
    decimals: 0 | 1 | 2;
    digits: string;
    int: number;
    lead: number;
    separator: number;
    style: "en" | "es";
    unit: number;
}

const groupedHistory: fc.Arbitrary<GroupedHistory> = fc.record({
    decimals: fc.constantFrom<0 | 1 | 2>(0, 1, 2),
    digits: fc.stringMatching(/^\d{3}$/),
    int: fc.integer({ max: 99_999_999, min: 1 }),
    lead: fc.nat(GROUP_LEADS.length - 1),
    separator: fc.nat(GROUP_SEPARATORS.length - 1),
    style: fc.constantFrom<"en" | "es">("en", "es"),
    unit: fc.nat(GROUP_UNITS.length - 1),
});

function printedGrouped(history: GroupedHistory): { amount: number; text: string } {
    const unit = GROUP_UNITS[history.unit];
    if (unit === undefined) {
        throw new Error("unit index out of range");
    }
    const fraction = history.digits.slice(0, history.decimals);
    const decimal = history.style === "en" ? "." : ",";
    const whole =
        history.int < 1000 ? String(history.int) : groupDigits(history.int, GROUP_SEPARATORS[history.separator] ?? " ");
    const number = fraction === "" ? whole : `${whole}${decimal}${fraction}`;
    return { amount: Number(`${history.int}.${fraction || "0"}`), text: `${unit.before}${number}${unit.after}` };
}

oracleProperty({
    calibrations: [
        {
            corrupt: (trace) =>
                trace.map((observation) =>
                    observation.checkpoint === "read"
                        ? { ...observation, value: { amount: 1, amountText: "1" } }
                        : observation
                ),
            history: { fixed: "a spaced figure" },
            law: "amount grouped by a space or an apostrophe",
            name: "a reader that keeps only the last group is rejected",
        },
    ],
    check: (plan, observations, expected) =>
        differs("read", "amount grouped by a space or an apostrophe", observed(observations, "read"), expected) ?? pass,
    driver: (plan, observe) => {
        const { text } = printedGrouped(plan);
        observe("read", readAmount(`${GROUP_LEADS[plan.lead] ?? ""}${text} at STARBUCKS.`));
    },
    histories: {
        arbitrary: groupedHistory,
        constructed: [
            {
                build: (generated): GroupedHistory => ({
                    ...generated,
                    decimals: 2,
                    digits: "500",
                    int: 1250,
                    lead: 0,
                    separator: 0,
                    style: "en",
                }),
                enters: ["a space grouping"],
                name: "a space grouping",
            },
            {
                build: (generated): GroupedHistory => ({
                    ...generated,
                    decimals: 2,
                    digits: "500",
                    int: 1_250_500,
                    lead: 0,
                    separator: 4,
                    style: "en",
                }),
                enters: ["an apostrophe grouping"],
                name: "an apostrophe grouping",
            },
            {
                build: (generated): GroupedHistory => ({
                    ...generated,
                    decimals: 2,
                    digits: "500",
                    int: 56,
                    lead: 1,
                }),
                enters: ["a second number before the amount"],
                name: "a card number before the amount",
            },
        ],
        fixed: [
            {
                enters: ["a space grouping"],
                history: {
                    decimals: 2,
                    digits: "500",
                    int: 1250,
                    lead: 0,
                    separator: 0,
                    style: "en",
                    unit: 2,
                },
                name: "a spaced figure",
            },
        ],
        fixedSeeds: [1],
        runs: 200,
        states: ["a space grouping", "an apostrophe grouping", "a second number before the amount"],
    },
    id: "parseNotification reads a figure grouped by a space or an apostrophe",
    law: {
        authority:
            "parse-notification.test.ts:115 'reads a Spanish bank push with European grouping and a code'; :131 'reads a dot that groups thousands with no decimals, as Colombian and Chilean pesos print'; Decision by Daniel (GitHub danestves), 2026-12-04 design answer Q1: a space, NBSP, narrow NBSP, apostrophe or right single quote groups thousands, and the groups are three digits after the first",
        limits: "one to eight integer digits, up to two decimals, a symbol or a code before or after; a plain space groups only when the following run is exactly three digits, so a card number and the amount stay apart",
        statement:
            "For every amount grouped by a space, a no-break space, a narrow no-break space, an apostrophe or a right single quote, with groups of three digits after the first, parseNotification returns the whole printed figure and amountText is the figure as printed; two numbers separated by a space that does not form a valid group are read apart.",
    },
    model: (plan) => {
        const { amount, text } = printedGrouped(plan);
        return { amount, amountText: text.trim() };
    },
    owns: ["src/domain/parse-notification.ts#parseNotification"],
    reached: (plan) => [
        ...(plan.separator === 0 && plan.int >= 1000 ? ["a space grouping"] : []),
        ...(plan.separator === 4 && plan.int >= 1000 ? ["an apostrophe grouping"] : []),
        ...(plan.lead > 0 ? ["a second number before the amount"] : []),
    ],
});

// No charge: a decline, a reminder or a pending payment is not logged.

const DECLINES = [
    "Insufficient funds.",
    "Your payment was declined.",
    "Transaction denied.",
    "The charge failed.",
    "Purchase unsuccessful.",
    "Transacción rechazada.",
    "Compra denegada.",
    "Fondos insuficientes.",
    "Operación no aprobada.",
    "Pago fallido.",
] as const;
const REMINDERS = [
    "Payment reminder.",
    "Recordatorio de pago.",
    "Tu cuota vence hoy.",
    "Your bill is overdue.",
    "Pay today to avoid a late fee.",
    "Payment due tomorrow.",
] as const;
const PENDING_CUES = ["Your payment is on its way.", "Tu pago está en camino."] as const;
const CUES = [...DECLINES, ...REMINDERS, ...PENDING_CUES];

interface NoChargeHistory {
    cue: number;
    cueFirst: boolean;
    figure: FigureHistory;
    joiner: " " | "\n";
}

const noChargeHistory: fc.Arbitrary<NoChargeHistory> = fc.record({
    cue: fc.nat(CUES.length - 1),
    cueFirst: fc.boolean(),
    figure: figureHistory,
    joiner: fc.constantFrom<" " | "\n">(" ", "\n"),
});

function noChargeText(plan: NoChargeHistory): string {
    const body = SENTENCES[plan.figure.sentence]?.(printedFigure(plan.figure).text) ?? "";
    const cue = CUES[plan.cue] ?? "";
    return plan.cueFirst ? `${cue}${plan.joiner}${body}` : `${body}${plan.joiner}${cue}`;
}

oracleProperty({
    calibrations: [
        {
            corrupt: (trace) =>
                trace.map((observation) =>
                    observation.checkpoint === "read"
                        ? { ...observation, value: { gate: true, read: null } }
                        : observation
                ),
            history: { fixed: "a decline after a purchase" },
            law: "a charge that did not happen is not logged",
            name: "a gate that lets the text through is rejected",
        },
    ],
    check: (plan, observations, expected) =>
        differs("read", "a charge that did not happen is not logged", observed(observations, "read"), expected) ?? pass,
    driver: (plan, observe) => {
        const text = noChargeText(plan);
        observe("read", readGate(text));
    },
    histories: {
        arbitrary: noChargeHistory,
        constructed: [
            {
                build: (generated): NoChargeHistory => ({ ...generated, cue: CUES.indexOf("Tu cuota vence hoy.") }),
                enters: ["reminder"],
                name: "a payment reminder",
            },
            {
                build: (generated): NoChargeHistory => ({ ...generated, cue: 0 }),
                enters: ["decline"],
                name: "insufficient funds",
            },
            {
                build: (generated): NoChargeHistory => ({ ...generated, cue: CUES.indexOf("Tu pago está en camino.") }),
                enters: ["pending"],
                name: "a payment on its way",
            },
        ],
        fixed: [
            {
                enters: ["decline"],
                history: {
                    cue: 0,
                    cueFirst: false,
                    figure: {
                        balance: 0,
                        decimals: 2,
                        digits: "400",
                        group: false,
                        int: 12,
                        sentence: 0,
                        style: "en",
                        unit: 0,
                    },
                    joiner: " ",
                },
                name: "a decline after a purchase",
            },
        ],
        fixedSeeds: [1],
        runs: 200,
        states: ["decline", "reminder", "pending"],
    },
    id: "parseNotification drops a charge that did not happen",
    law: {
        authority:
            "parse-notification.ts:242 comment 'Null without a money token ..., when the charge did not go through, or when the text only reminds the user of one'; :71 'Payoneer announces a payment \"on its way\" and pushes again once it is deposited; only the deposit is money in'; :211 JSDoc 'The gate the AI read is behind, so a promo or a reminder never leaves the device'; parse-notification.test.ts:167 'drops a declined charge', :178 'drops a reminder of a payment due'",
        limits: "cues are the ones the tests and comments name; a decline word inside a merchant name also drops the purchase and is a design question, not generated",
        statement:
            "For every purchase text beside a decline, a payment reminder or an on-its-way cue, in either order, parseNotification is null and hasChargeAmount is false.",
    },
    model: () => ({ gate: false, read: null }),
    owns: ["src/domain/parse-notification.ts#hasChargeAmount"],
    reached: (plan) => [
        ...(CUES[plan.cue] !== undefined && (DECLINES as readonly string[]).includes(CUES[plan.cue] ?? "")
            ? ["decline"]
            : []),
        ...((REMINDERS as readonly string[]).includes(CUES[plan.cue] ?? "") ? ["reminder"] : []),
        ...((PENDING_CUES as readonly string[]).includes(CUES[plan.cue] ?? "") ? ["pending"] : []),
    ],
});

// No money: no digit, no charge.

const LETTERS = fc.constantFrom(..."abcdeñÑ éxyz $€£¥.,:;!?*()[]-_/\n\t🍕東京  ".split(""));

oracleProperty({
    check: (plan, observations, expected) =>
        differs("read", "no digit, no charge", observed(observations, "read"), expected) ?? pass,
    driver: (plan, observe) => {
        observe("read", readNull(plan.join("")));
    },
    histories: { arbitrary: fc.array(LETTERS, { maxLength: 60 }), fixedSeeds: [1], runs: 300 },
    id: "parseNotification needs a digit",
    law: {
        authority:
            "parse-notification.ts:242 comment 'Null without a money token (how \"your statement is ready\" is skipped)'; parse-notification.test.ts:440 'skips a notification with no amount'",
        limits: "texts of letters, symbols, whitespace and astral characters up to 60 long",
        statement: "For every text without a digit, parseNotification returns null.",
    },
    model: () => null,
    owns: ["src/domain/parse-notification.ts#parseNotification"],
});

// Shape: whatever the text, what comes back is a well formed read.

const FRAGMENTS = [
    "$12.50",
    "€1.234,56",
    "Bs. 1.250,00",
    "12.50 USD",
    "USD 22.99",
    "Q150.00",
    "7L",
    "12KM",
    "at",
    "en",
    "STARBUCKS",
    "con tarjeta ••1234",
    "\n",
    "refund",
    "you received",
    "declined",
    "Available balance",
    "Saldo",
    "$10 off",
    "spend",
    "más de",
    "tasa del dólar",
    "Your",
    "transaction",
    "purchase",
    "debited",
    "credited",
    "from",
    "de",
    "por",
    "(",
    "MERCADONA)",
    "SQ *",
    ",",
    ".",
    "1,5",
    "1.5",
    "0",
    "00",
    "99999",
    "🍕",
    "ñ",
    "0.00",
    "1 234,56",
    "$-5",
] as const;

function readViolation(text: string): Verdict {
    const read = parseNotification(text);
    const gate = hasChargeAmount(text);
    if (read === null) {
        return pass;
    }
    if (!Number.isFinite(read.amount) || read.amount <= 0) {
        return violation("read", `amount ${read.amount} is not finite and positive`, "a read is well formed");
    }
    if (read.amountText.trim() === "" || !text.includes(read.amountText)) {
        return violation(
            "read",
            `amountText ${JSON.stringify(read.amountText)} is not in the text`,
            "a read is well formed"
        );
    }
    if (
        read.merchant !== null &&
        (read.merchant === "" || read.merchant !== read.merchant.trim() || read.merchant.includes(","))
    ) {
        return violation(
            "read",
            `merchant ${JSON.stringify(read.merchant)} is empty, untrimmed or holds a comma`,
            "a read is well formed"
        );
    }
    return gate ? pass : violation("read", "a non-null read with hasChargeAmount false", "a read is well formed");
}

oracleProperty({
    check: (plan, observations) => {
        const verdict = observed(observations, "verdict");
        return verdict === "ok" ? pass : violation("verdict", String(verdict), "a read is well formed");
    },
    driver: (plan, observe) => {
        try {
            const verdict = readViolation(plan.join(" "));
            observe("verdict", verdict.kind === "pass" ? "ok" : verdict.difference);
        } catch (error) {
            observe("verdict", errorOf(error));
        }
    },
    histories: {
        arbitrary: fc.array(fc.constantFrom(...FRAGMENTS), { maxLength: 12 }),
        fixedSeeds: [1],
        runs: 400,
    },
    id: "parseNotification returns a well formed read",
    law: {
        authority:
            "parse-notification.ts:242 JSDoc on the amount (`amount <= 0` is no read); :426 cleanMerchant trims and returns null for an empty name; :220 'The gate the AI read is behind'",
        limits: "texts of up to twelve fragments of bank vocabulary, amounts and punctuation; amountText is checked against the text as given, not against a model of the figure",
        statement:
            "For every text, parseNotification does not throw, and when it reads a charge the amount is finite and positive, amountText appears in the text, the merchant is null or non-empty, trimmed and without a comma, and hasChargeAmount is true.",
    },
    model: () => "ok",
    owns: ["src/domain/parse-notification.ts#cleanMerchant", "src/domain/parse-notification.ts#hasChargeAmount"],
});

// Merchant and direction.

const STOP_WORDS = new Set(
    [
        "with",
        "using",
        "via",
        "on",
        "con",
        "usando",
        "por",
        "el",
        "la",
        "desde",
        "mediante",
        "for",
        "was",
        "has",
        "is",
        "exceeds",
        "view",
        "balance",
        "saldo",
        "solde",
        "credited",
        "avl",
        "a",
        "en",
        "in",
        "at",
        "to",
        "de",
        "from",
        "inc",
        "llc",
        "ltd",
        "corp",
        "co",
        "plc",
        "gmbh",
        "sa",
        "spa",
        "ag",
        "bv",
        "oy",
        "ab",
        "pty",
        "tu",
        "your",
        "card",
        "chez",
        "em",
        "local",
        "store",
        "payee",
        "merchant",
        "merch",
        "been",
        "est",
        "été",
    ].map((word) => word.toLowerCase())
);

const NAME_WORDS = [
    "STARBUCKS",
    "Zara",
    "Pizza",
    "Hut",
    "Donald's",
    "AT&T",
    "H&M",
    "Café",
    "Ñandú",
    "Casa",
    "Libro",
    "Express",
    "Market",
    "Bar",
    "Panadería",
    "Don",
    "Pan",
    "Kiosk",
    "99",
    "2",
    "7-Eleven",
    "Amazon.com",
    "🍕",
    "東京ラーメン",
    "Joe's",
    "Rosa",
    "Pollos",
    "Tienda",
    "Sol",
    "Uno",
    "Tim",
    "Hortons",
    "Lowe's",
    "Carrefour",
    "Farmatodo",
    "Spotify",
] as const;

const RANDOM_WORD = fc
    .stringMatching(/^[A-Za-zÁÉÍÓÚÑáéíóúñ]{3,8}$/)
    .filter(
        (word) =>
            !STOP_WORDS.has(word.toLowerCase()) &&
            !NOTIFICATION_PATTERNS.declined.test(word) &&
            !NOTIFICATION_PATTERNS.incoming.test(word)
    );

const nameWord = fc.oneof(fc.constantFrom(...NAME_WORDS), RANDOM_WORD);

const SPEND_SENTENCES: readonly ((name: string) => string)[] = [
    (name) => `You spent $12.50 at ${name}.`,
    (name) => `You spent $12.50 at ${name}`,
    (name) => `Compra aprobada por $12,50 en ${name} con tarjeta terminada en 1234`,
    (name) => `Purchase alert\nYou made a $12.40 purchase at ${name} with your card ending in 4321.`,
    (name) => `Paid 4,200 HUF to ${name}`,
    (name) => `Pago realizado por USD 25.00 en ${name}.`,
];
const INCOME_SENTENCES: readonly ((name: string) => string)[] = [
    (name) => `Refund of $12.40 from ${name}`,
    (name) => `You received $500.00 from ${name}`,
    (name) => `Reembolso de $20,00 de ${name}`,
];

interface MerchantHistory {
    income: boolean;
    sentence: number;
    words: string[];
}

const merchantHistory: fc.Arbitrary<MerchantHistory> = fc.record({
    income: fc.boolean(),
    sentence: fc.nat(5),
    words: fc.array(nameWord, { maxLength: 4, minLength: 1 }),
});

const sentenceOf = (plan: MerchantHistory): ((name: string) => string) | undefined =>
    plan.income ? INCOME_SENTENCES[plan.sentence % INCOME_SENTENCES.length] : SPEND_SENTENCES[plan.sentence];

oracleProperty({
    calibrations: [
        {
            corrupt: (trace) =>
                trace.map((observation) =>
                    observation.checkpoint === "read"
                        ? { ...observation, value: { income: true, merchant: null } }
                        : observation
                ),
            history: { fixed: "a spend at a plain name" },
            law: "the merchant and the direction",
            name: "a read that flips the direction and drops the name is rejected",
        },
    ],
    check: (plan, observations, expected) =>
        differs("read", "the merchant and the direction", observed(observations, "read"), expected) ?? pass,
    driver: (plan, observe) => {
        observe("read", readMerchant(sentenceOf(plan)?.(plan.words.join(" ")) ?? ""));
    },
    histories: {
        arbitrary: merchantHistory,
        constructed: [
            {
                build: (generated): MerchantHistory => ({ ...generated, income: true }),
                enters: ["income"],
                name: "money coming in",
            },
            {
                build: (generated): MerchantHistory => ({
                    ...generated,
                    income: false,
                    words: ["Pizza", "99", "7-Eleven", "🍕"],
                }),
                enters: ["digits and emoji"],
                name: "a name with digits and an emoji",
            },
        ],
        fixed: [
            {
                enters: ["spend"],
                history: { income: false, sentence: 0, words: ["STARBUCKS"] },
                name: "a spend at a plain name",
            },
        ],
        fixedSeeds: [1],
        runs: 300,
        measured: ["spend"],
        states: ["income", "digits and emoji"],
    },
    id: "parseNotification names the merchant and the direction",
    law: {
        authority:
            "parse-notification.test.ts:25 'reads an English bank push' (STARBUCKS); :115 Spanish push (FARMATODO, AMAZON); :265 'reads money coming in as income, named by who sent it' (Refund of $12.40 from STARBUCKS); parse-notification.ts:104 'A period only ends the name before whitespace or the end ... \"for\" stops only before a function word or a number'",
        limits: 'names of one to four words that are not stop words, credit words or decline words; an article, "on" or a cue word inside a name is its own law',
        statement:
            "For every merchant name of words that are not stop words, in the spend sentences the tests name, parseNotification returns that name with income false; in the refund and received sentences it returns income true named by that name.",
    },
    model: (plan) => ({ income: plan.income, merchant: plan.words.join(" ") }),
    owns: ["src/domain/parse-notification.ts#parseNotification"],
    reached: (plan) => [
        plan.income ? "income" : "spend",
        ...(plan.words.some((word) => /\d|\p{Extended_Pictographic}/u.test(word)) ? ["digits and emoji"] : []),
    ],
});

// An article or "on" inside a name is the merchant's, not a stop, unless a date or time follows it.

const ARTICLE_WORDS = [
    "Casa",
    "La",
    "Abuela",
    "El",
    "Sol",
    "On",
    "The",
    "Way",
    "Market",
    "Bar",
    "Del",
    "Puerto",
    "Route",
    "Card",
    "66",
    "14",
] as const;

const articleHistory: fc.Arbitrary<MerchantHistory> = fc.record({
    income: fc.constant(false),
    sentence: fc.nat(SPEND_SENTENCES.length - 1),
    // A payee opening "la 14" reads as a time ("a la 1"), which NOT_PAYEE refuses on purpose.
    words: fc
        .array(fc.constantFrom(...ARTICLE_WORDS), { maxLength: 4, minLength: 2 })
        .filter(([first, second]) => !(first === "La" && /^\d/.test(second ?? ""))),
});

oracleProperty({
    calibrations: [
        {
            corrupt: (trace) =>
                trace.map((observation) =>
                    observation.checkpoint === "read"
                        ? { ...observation, value: { income: false, merchant: "Casa" } }
                        : observation
                ),
            history: { fixed: "Casa La Abuela" },
            law: "the merchant name is whole",
            name: "a name cut at an article is rejected",
        },
    ],
    check: (plan, observations, expected) =>
        differs("read", "the merchant name is whole", observed(observations, "read"), expected) ?? pass,
    driver: (plan, observe) => {
        observe("read", readMerchant(SPEND_SENTENCES[plan.sentence]?.(plan.words.join(" ")) ?? ""));
    },
    histories: {
        arbitrary: articleHistory,
        constructed: [
            {
                build: (generated): MerchantHistory => ({ ...generated, words: ["Casa", "La", "Abuela"] }),
                enters: ["an article inside the name"],
                name: "a name with an article inside",
            },
            {
                build: (generated): MerchantHistory => ({ ...generated, words: ["On", "The", "Way"] }),
                enters: ["on inside the name"],
                name: "a name with on inside",
            },
            {
                build: (generated): MerchantHistory => ({ ...generated, words: ["Bar", "On", "Route", "66"] }),
                enters: ["on inside the name", "a word or number after on or an article"],
                name: "a name with on before a word and a number",
            },
            {
                build: (generated): MerchantHistory => ({ ...generated, words: ["Casa", "La", "14"] }),
                enters: ["an article inside the name", "a word or number after on or an article"],
                name: "a name with an article before a number",
            },
            {
                build: (generated): MerchantHistory => ({ ...generated, words: ["Bar", "On", "Card", "14"] }),
                enters: ["on inside the name", "a word or number after on or an article"],
                name: "a name with on card inside",
            },
        ],
        fixed: [
            {
                enters: ["an article inside the name"],
                history: { income: false, sentence: 0, words: ["Casa", "La", "Abuela"] },
                name: "Casa La Abuela",
            },
        ],
        fixedSeeds: [1],
        runs: 200,
        states: ["an article inside the name", "on inside the name", "a word or number after on or an article"],
    },
    id: "parseNotification keeps an article or on inside the merchant",
    law: {
        authority:
            "parse-notification.ts:104 'A period only ends the name before whitespace or the end'; Decision by Daniel (GitHub danestves), 2026-12-04 design answer Q7a: on, el and la cut the name only when a date or time follows",
        limits: "names of two to four words from one pool, in the spend sentences the tests name; a name that opens with la and a number (read as a time), holds another stop word, a month name, a numeric date, a time or a four-digit card number after on card is outside this law",
        statement:
            "For every merchant name built from ordinary words and short numbers, including la, el, on and card, in the spend sentences the tests name, the parsed merchant is the full name; la, el and on cut only before a numeric date, a month name with a day or a time, and on card only before ending or a card number.",
    },
    model: (plan) => ({ income: false, merchant: plan.words.join(" ") }),
    owns: ["src/domain/parse-notification.ts#parseNotification"],
    reached: (plan) => [
        ...(plan.words.some((word) => ["la", "el"].includes(word.toLowerCase())) ? ["an article inside the name"] : []),
        ...(plan.words.some((word) => word.toLowerCase() === "on") ? ["on inside the name"] : []),
        ...(plan.words.some(
            (word, at) => ["on", "la", "el"].includes(word.toLowerCase()) && plan.words[at + 1] !== undefined
        )
            ? ["a word or number after on or an article"]
            : []),
    ],
});

// A decline cue inside the merchant name names the merchant, so the purchase still logs.

const CUE_NAME_OPENERS = [
    "Failed",
    "Denied",
    "Declined",
    "Unsuccessful",
    "Rechazada",
    "Denegada",
    "Fallida",
    "Credited",
    "Received",
    "Refunded",
    "Deposited",
    "Abonado",
    "Reembolsado",
] as const;

const CUE_NAME_WORDS = ["Brewing", "Coffee", "Cafe", "Market", "Bar", "Casa", "La", "Co"] as const;

interface CueNameHistory {
    cue: number;
    sentence: number;
    tail: string[];
}

const cueNameHistory: fc.Arbitrary<CueNameHistory> = fc.record({
    cue: fc.nat(CUE_NAME_OPENERS.length - 1),
    sentence: fc.nat(SPEND_SENTENCES.length - 1),
    tail: fc.array(fc.constantFrom(...CUE_NAME_WORDS), { maxLength: 3, minLength: 1 }),
});

const cueName = (plan: CueNameHistory): string => [CUE_NAME_OPENERS[plan.cue] ?? "", ...plan.tail].join(" ").trim();

oracleProperty({
    calibrations: [
        {
            corrupt: (trace) =>
                trace.map((observation) =>
                    observation.checkpoint === "read" ? { ...observation, value: null } : observation
                ),
            history: { fixed: "Failed Brewing Co" },
            law: "a cue inside the merchant is not a decline",
            name: "a purchase dropped for a cue-word merchant is rejected",
        },
    ],
    check: (plan, observations, expected) =>
        differs("read", "a cue inside the merchant is not a decline", observed(observations, "read"), expected) ?? pass,
    driver: (plan, observe) => {
        observe("read", readMerchant(SPEND_SENTENCES[plan.sentence]?.(cueName(plan)) ?? ""));
    },
    histories: {
        arbitrary: cueNameHistory,
        constructed: [
            {
                build: (generated): CueNameHistory => ({
                    ...generated,
                    cue: CUE_NAME_OPENERS.indexOf("Failed"),
                    sentence: 0,
                    tail: ["Brewing", "Co"],
                }),
                enters: ["a cue word inside the name"],
                name: "a name with a cue word inside",
            },
        ],
        fixed: [
            {
                enters: ["a cue word inside the name"],
                history: { cue: CUE_NAME_OPENERS.indexOf("Failed"), sentence: 0, tail: ["Brewing", "Co"] },
                name: "Failed Brewing Co",
            },
        ],
        fixedSeeds: [1],
        runs: 200,
        states: ["a cue word inside the name"],
    },
    id: "parseNotification reads a charge whose cue word is inside the merchant",
    law: {
        authority:
            "Decision by Daniel (GitHub danestves), 2026-12-04 design answer Q7b: a decline, pending or credit cue counts only outside the payee, so a merchant named Failed Brewing Co or Denied Coffee still reads as a charge",
        limits: "names of two to four words from one cue and ordinary pool, in the spend sentences the tests name; the cue opens the name, because a cue after a name with no punctuation cannot be told from a decline",
        statement:
            "For every notification whose decline or credit cue opens the merchant name, parseNotification returns that name with income false.",
    },
    model: (plan) => ({ income: false, merchant: cueName(plan) }),
    owns: ["src/domain/parse-notification.ts#parseNotification"],
    reached: () => ["a cue word inside the name"],
});

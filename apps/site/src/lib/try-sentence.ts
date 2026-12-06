const CATEGORIES = ["coffee", "restaurants", "transport", "groceries", "subscriptions", "bills"] as const;

export type TryCategory = (typeof CATEGORIES)[number];

export type TryCurrency = "BRL" | "EUR" | "GBP" | "USD";

export type TryDay = "today" | "yesterday";

export interface TryEntry {
    amount: number | null;
    category: TryCategory | null;
    currency: TryCurrency | null;
    day: TryDay;
    logo: string | null;
    name: string;
    repeats: boolean;
    split: boolean;
    splitWith: string | null;
}

const NUMBER = /\d[\d.,]*/;
const DECIMAL_TAIL = /[.,](\d{1,2})$/;
const TRAILING_SEPARATOR = /[.,]$/;
const SEPARATORS = /[.,]/g;
const PUNCTUATION = /[.,;:!?()"“”]/g;
const SPACES = /\s+/;
const CURRENCY_WORDS = /(?:r\$|€|\$|£|\b(?:eur|euros?|usd|dollars?|gbp|pounds?)\b)/gi;
const WITH_NAME = /(?<![\p{L}\p{N}])(?:with|mit|con|com|avec)\s+(\p{L}[\p{L}\p{M}'’]*)/giu;
const CAPITAL = /^\p{Lu}/u;

const CURRENCIES = new Map<string, TryCurrency>([
    ["$", "USD"],
    ["£", "GBP"],
    ["€", "EUR"],
    ["r$", "BRL"],
    ["dollar", "USD"],
    ["dollars", "USD"],
    ["eur", "EUR"],
    ["euro", "EUR"],
    ["euros", "EUR"],
    ["gbp", "GBP"],
    ["pound", "GBP"],
    ["pounds", "GBP"],
    ["usd", "USD"],
]);

// Domains of logos the site already ships under /media/logos, keyed by how people type the brand.
const BRAND_LOGOS: readonly (readonly [string, string])[] = [
    ["starbucks", "starbucks.com"],
    ["uber", "uber.com"],
    ["netflix", "netflix.com"],
    ["spotify", "spotify.com"],
    ["icloud", "icloud.com"],
    ["mercadona", "mercadona.es"],
    ["carrefour", "carrefour.fr"],
    ["lidl", "lidl.de"],
    ["rewe", "rewe.de"],
    ["continente", "continente.pt"],
    ["pingo doce", "pingodoce.pt"],
    ["tesco", "tesco.com"],
    ["whole foods", "wholefoodsmarket.com"],
    ["target", "target.com"],
    ["cabify", "cabify.com"],
    ["bolt", "bolt.eu"],
    ["github", "github.com"],
    ["figma", "figma.com"],
];

const KEYWORDS: Record<TryCategory, readonly string[]> = {
    bills: [
        "rent",
        "electricity",
        "electric",
        "water",
        "internet",
        "iberdrola",
        "alquiler",
        "luz",
        "agua",
        "miete",
        "strom",
        "wasser",
        "aluguel",
        "renda",
        "água",
        "loyer",
        "électricité",
        "eau",
    ],
    coffee: [
        "coffee",
        "café",
        "cafe",
        "kaffee",
        "latte",
        "espresso",
        "cappuccino",
        "starbucks",
        "blue bottle",
        "tea",
        "té",
        "tee",
        "chá",
        "thé",
    ],
    groceries: [
        "groceries",
        "grocery",
        "supermarket",
        "supermercado",
        "mercado",
        "supermarché",
        "courses",
        "lebensmittel",
        "einkauf",
        "compra",
        "compras",
        "mercadona",
        "lidl",
        "aldi",
        "carrefour",
        "rewe",
        "edeka",
        "walmart",
        "target",
        "whole foods",
        "tesco",
        "pingo doce",
        "continente",
    ],
    restaurants: [
        "lunch",
        "dinner",
        "breakfast",
        "restaurant",
        "pizza",
        "sushi",
        "burger",
        "mittagessen",
        "abendessen",
        "frühstück",
        "comida",
        "almuerzo",
        "cena",
        "desayuno",
        "restaurante",
        "almoço",
        "jantar",
        "déjeuner",
        "dîner",
    ],
    subscriptions: [
        "netflix",
        "spotify",
        "icloud",
        "hbo",
        "disney",
        "youtube",
        "prime video",
        "apple music",
        "movistar",
        "gym",
        "gimnasio",
        "fitnessstudio",
        "academia",
        "basic-fit",
    ],
    transport: [
        "uber",
        "taxi",
        "cabify",
        "bolt",
        "lyft",
        "metro",
        "bus",
        "train",
        "tren",
        "zug",
        "comboio",
        "fuel",
        "gas",
        "gasolina",
        "benzin",
        "essence",
        "renfe",
        "flight",
        "vuelo",
        "flug",
        "voo",
        "vol",
    ],
};

const YESTERDAY = ["yesterday", "gestern", "ayer", "ontem", "hier"];
const REPEATS = [
    "every month",
    "monthly",
    "jeden monat",
    "monatlich",
    "cada mes",
    "al mes",
    "mensual",
    "todo mês",
    "todo mes",
    "por mês",
    "mensal",
    "chaque mois",
    "par mois",
    "mensuel",
];
const SPLIT = ["split", "teilen", "geteilt", "a medias", "dividir", "dividido", "rachar", "partager", "partagé"];

// Words that describe the expense rather than name it, in the five site languages.
const FILLER = new Set([
    ...YESTERDAY,
    ...SPLIT,
    ..."with for at on the a an every month monthly today from and to in of groceries".split(" "),
    ..."mit für bei im am an der die das ein eine jeden monat monatlich heute von und zu lebensmittel einkauf".split(
        " "
    ),
    ..."con para en el la los las un una cada mes al mensual hoy de y medias compra".split(" "),
    ..."com no na em o os as um uma todo mês por mensal hoje e compras".split(" "),
    ..."avec pour chez à au le les une chaque mois par mensuel aujourd'hui et courses".split(" "),
]);

const MAX_NAME_WORDS = 3;

function mentions(text: string, words: readonly string[]) {
    return words.some((word) => new RegExp(`(?<![\\p{L}\\p{N}])${word}(?![\\p{L}\\p{N}])`, "u").test(text));
}

function amountOf(token: string): number {
    const decimal = DECIMAL_TAIL.exec(token);
    if (!decimal) {
        return Number(token.replaceAll(SEPARATORS, ""));
    }
    const whole = token.slice(0, decimal.index).replaceAll(SEPARATORS, "");
    return Number(`${whole || "0"}.${decimal[1]}`);
}

function currencyOf(text: string): TryCurrency | null {
    for (const match of text.matchAll(CURRENCY_WORDS)) {
        const found = CURRENCIES.get(match[0].toLowerCase());
        if (found) {
            return found;
        }
    }
    return null;
}

function categoryOf(text: string): TryCategory | null {
    return CATEGORIES.find((category) => mentions(text, KEYWORDS[category])) ?? null;
}

function capitalize(word: string) {
    return `${word.charAt(0).toLocaleUpperCase()}${word.slice(1)}`;
}

function splitWithOf(text: string): string | null {
    for (const [, name] of text.matchAll(WITH_NAME)) {
        if (name && CAPITAL.test(name)) {
            return name;
        }
    }
    return null;
}

// Deliberately rough: the home page only previews the idea, the app's own parser is the real one.
export function readSentence(text: string): TryEntry {
    const trimmed = text.trim();
    const lower = trimmed.toLowerCase();
    const number = NUMBER.exec(lower);
    const rest = number ? `${lower.slice(0, number.index)} ${lower.slice(number.index + number[0].length)}` : lower;
    const splitWith = splitWithOf(trimmed);
    const name = splitWith?.toLowerCase() ?? null;
    const words = rest
        .replaceAll(CURRENCY_WORDS, " ")
        .replaceAll(PUNCTUATION, " ")
        .split(SPACES)
        .filter((word) => word && !FILLER.has(word) && word !== name);
    return {
        amount: number ? amountOf(number[0].replace(TRAILING_SEPARATOR, "")) : null,
        category: categoryOf(lower),
        currency: currencyOf(lower),
        day: mentions(lower, YESTERDAY) ? "yesterday" : "today",
        logo: BRAND_LOGOS.find(([brand]) => mentions(lower, [brand]))?.[1] ?? null,
        name: words.slice(0, MAX_NAME_WORDS).map(capitalize).join(" "),
        repeats: mentions(lower, REPEATS),
        split: splitWith !== null || mentions(lower, SPLIT),
        splitWith: splitWith ? capitalize(splitWith) : null,
    };
}

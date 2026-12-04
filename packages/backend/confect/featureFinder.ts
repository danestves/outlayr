import * as Schema from "effect/Schema";

export const KnownFeature = Schema.Literals([
    "entryTime",
    "entryDate",
    "entryAccount",
    "debtInterest",
    "debtDueDate",
    "installments",
]);

export type KnownFeature = typeof KnownFeature.Type;

interface Rule {
    readonly all: readonly RegExp[];
    readonly none?: RegExp;
}

// Each fragment matches at the start of a word in accent-free, lowercase text.
const anyOf = (...fragments: readonly string[]) => new RegExp(`(?:^| )(?:${fragments.join("|")})`, "u");

const ENTRY_WORDS = [
    "transacc",
    "transaction",
    "gasto",
    "expense",
    "entry",
    "entries",
    "registro",
    "movimiento",
    "compra",
    "purchase",
    "pago",
    "payment",
    "ingreso",
    "income",
];
const ENTRY = anyOf(...ENTRY_WORDS);
const EDIT_WORDS = [
    "edit",
    "cambi",
    "change",
    "modific",
    "ajust",
    "correg",
    "corregir",
    "fix",
    "set ",
    "poner",
    "colocar",
    "agreg",
    "add",
    "elegi",
    "escog",
    "choose",
    "pick",
    "especific",
    "specify",
    "inclu",
];
const EDIT = anyOf(...EDIT_WORDS);
// No answer is a reminder, so a wish that asks for one is never already there.
const REMINDER = anyOf(
    "recordar",
    "recordator",
    "remind",
    "notific",
    "notify",
    "alert",
    "avis",
    "alarm",
    "warn",
    "let me know"
);
// A debt paid in installments could mean a purchase plan or a payoff plan, so it answers neither.
const INSTALLMENT_TALK = anyOf("cuota", "a plazos", "installment");
const DEBT = anyOf("deuda", "debt", "prestamo", "loan", "hipotec", "mortgage");

const rules: Record<KnownFeature, Rule> = {
    debtDueDate: {
        all: [
            anyOf("deuda", "debt", "prestamo", "loan", "debo ", "owe "),
            anyOf("fecha", "date", "dia en que", "dia que", "day ", "venc", "due ", "plazo", "deadline", "limite"),
            anyOf("pag", "pay", "devolv", "cobr", "collect", "venc", "due "),
        ],
        none: INSTALLMENT_TALK,
    },
    debtInterest: { all: [DEBT, anyOf("interes", "interest", "apr ")], none: INSTALLMENT_TALK },
    entryAccount: {
        all: [
            anyOf("cuenta", "account"),
            anyOf(
                "mover",
                "muev",
                "move ",
                "moving",
                "cambi",
                "change",
                "pasarl",
                "reasign",
                "reassign",
                "redirig",
                "equivocad",
                "wrong",
                "incorrect",
                "otra cuenta",
                "another account",
                "other account",
                "different account"
            ),
            anyOf(...ENTRY_WORDS, "escane", "scan"),
        ],
        none: anyOf(
            "dinero",
            "money",
            "fondos",
            "funds",
            "saldo",
            "balance",
            "currenc",
            "moneda",
            "divisa",
            "en cuenta",
            "cuenta de que"
        ),
    },
    entryDate: {
        all: [
            anyOf("fecha", "date ", "dates ", "dia anterior", "otro dia", "ayer", "yesterday", "backdat", "retroactiv"),
            ENTRY,
            anyOf(...EDIT_WORDS, "pasad", "past ", "anterior", "ayer", "yesterday", "olvid", "forgot", "recuerd"),
        ],
        none: anyOf("deuda", "debt", "prestamo", "loan", "venc", "due "),
    },
    entryTime: {
        all: [
            anyOf("horas? ", "hours? ", "(?:the|a|its|their|and|with) times? ", "times? of ", "timestamp"),
            ENTRY,
            EDIT,
        ],
    },
    installments: {
        all: [
            anyOf(
                "cuota",
                "installment",
                "a plazos",
                "a credito",
                "en credito",
                "cashea",
                "bnpl",
                "pay later",
                "financiad",
                "financiar",
                "financing",
                "financed"
            ),
            anyOf(
                "compr",
                "purchase",
                "buy",
                "bought",
                "pag",
                "pay",
                "debo ",
                "owe ",
                "falta",
                "queda",
                "resta",
                "left "
            ),
        ],
        none: DEBT,
    },
};

const normalize = (text: string) =>
    ` ${text
        .normalize("NFD")
        .replaceAll(/\p{M}/gu, "")
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter(Boolean)
        .join(" ")} `;

// A wrong "this already exists" is worse than none, so two matches answer nothing,
// except date and time together, which the time answer covers.
export function findKnownFeature(text: string): KnownFeature | null {
    const words = normalize(text);
    if (REMINDER.test(words)) {
        return null;
    }
    const matches = KnownFeature.literals.filter((feature) => {
        const { all, none } = rules[feature];
        return all.every((group) => group.test(words)) && !none?.test(words);
    });
    if (matches.length === 2 && matches.includes("entryTime") && matches.includes("entryDate")) {
        return "entryTime";
    }
    return matches.length === 1 ? (matches[0] ?? null) : null;
}

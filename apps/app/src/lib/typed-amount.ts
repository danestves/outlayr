import { decimalMarkOf } from "panelui-web/exchange";

const SPACES = /\s/g;
const DIGITS = /^\d*$/;
const FIRST_GROUP = /^\d{1,3}$/;
const FULL_GROUP = /^\d{3}$/;
const OPEN_GROUP = /^\d{0,2}$/;

export interface TypedAmountRead {
    /** The figure to publish, null while the draft is empty or still incomplete. */
    amount: number | null;
    /** False for an incomplete draft: the form keeps the last amount it published. */
    publish: boolean;
}

type GroupRead = { digits: string } | { draft: true } | null;

/**
 * Reads a whole part whose grouping mark is fixed. The first group holds one to three digits and every
 * later group exactly three. An unfinished last group is a draft; a group that can never close is refused.
 */
const readGroups = (whole: string, mark: string): GroupRead => {
    if (!whole.includes(mark)) {
        return DIGITS.test(whole) ? { digits: whole } : null;
    }
    const [first = "", ...rest] = whole.split(mark);
    if (!FIRST_GROUP.test(first)) {
        return null;
    }
    let digits = first;
    for (const [index, group] of rest.entries()) {
        if (FULL_GROUP.test(group)) {
            digits += group;
            continue;
        }
        if (index === rest.length - 1 && OPEN_GROUP.test(group)) {
            return { draft: true };
        }
        return null;
    }
    return { digits };
};

const readWhole = (whole: string, mark: string): GroupRead => (whole === "" ? { digits: "" } : readGroups(whole, mark));

/**
 * A figure typed or pasted into an amount input: null holds the key back. The locale's decimal mark is always
 * the decimal and the other mark always grouping, so an open group publishes nothing. A zero-decimal currency
 * takes the decimal mark only as a trailing draft.
 */
export function readTyped(text: string, decimals: number, locale: string): TypedAmountRead | null {
    const decimal = decimalMarkOf(locale);
    const grouping = decimal === "." ? "," : ".";
    // An apostrophe groups thousands in bank figures, so it answers to the same group-width rule.
    const cleaned = text.replaceAll(SPACES, "").replaceAll("'", grouping);
    if (cleaned === "") {
        return { amount: null, publish: true };
    }
    if (cleaned === "-") {
        return { amount: null, publish: false };
    }
    if (!/^[\d.,]+$/.test(cleaned)) {
        return null;
    }

    const point = cleaned.indexOf(decimal);

    if (point !== -1) {
        if (cleaned.lastIndexOf(decimal) !== point) {
            return null;
        }
        const whole = readWhole(cleaned.slice(0, point), grouping);
        if (whole === null || "draft" in whole) {
            return null;
        }
        const fraction = cleaned.slice(point + 1);
        if (fraction.length > decimals) {
            return null;
        }
        if (fraction === "") {
            return { amount: null, publish: false };
        }
        const amount = Number(`${whole.digits || "0"}.${fraction}`);
        return Number.isFinite(amount) ? { amount, publish: true } : null;
    }

    if (!cleaned.includes(grouping)) {
        const amount = Number(cleaned);
        return Number.isFinite(amount) ? { amount, publish: true } : null;
    }

    const whole = readGroups(cleaned, grouping);
    if (whole === null) {
        return null;
    }
    if ("draft" in whole) {
        return { amount: null, publish: false };
    }
    const amount = Number(whole.digits);
    return Number.isFinite(amount) ? { amount, publish: true } : null;
}

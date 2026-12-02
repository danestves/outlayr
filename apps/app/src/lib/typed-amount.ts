import { decimalMarkOf, parseAmount as parseFigure } from "panelui-web/exchange";

const SEPARATORS = /[.,]/g;
const SPACES = /[\s']/g;
const FIGURE = /^[\d.,]*$/;
const GROUP = /^\d{3}$/;
const OPEN_GROUP = /^\d{0,3}$/;
const LEAD_GROUP = /^\d{1,3}$/;

function groupsFit(text: string, open: boolean) {
    const [first = "", ...rest] = text.split(SEPARATORS);
    if (rest.length === 0) {
        return true;
    }
    if (new Set(text.match(SEPARATORS)).size > 1 || !LEAD_GROUP.test(first)) {
        return false;
    }
    return rest.every((group, index) => (open && index === rest.length - 1 ? OPEN_GROUP : GROUP).test(group));
}

// The keystroke gate of panelui-web's Exchange field, which does not export it. The shared field must
// read typed and pasted figures exactly as the transfer field it replaced did.
function splitFigure(text: string, decimal: string, decimals: number) {
    const cleaned = text.replaceAll(SPACES, "");
    if (!FIGURE.test(cleaned)) {
        return null;
    }
    const marks = cleaned.match(SEPARATORS) ?? [];
    const last = Math.max(cleaned.lastIndexOf("."), cleaned.lastIndexOf(","));
    if (last < 0) {
        return { fraction: "", point: false };
    }
    const tail = cleaned.slice(last + 1);
    const point =
        new Set(marks).size > 1 ||
        (cleaned[last] === decimal
            ? marks.length === 1
            : marks.length === 1 && tail.length <= decimals && tail.length !== 3);
    return groupsFit(point ? cleaned.slice(0, last) : cleaned, !point) ? { fraction: point ? tail : "", point } : null;
}

/**
 * What a figure typed or pasted into an amount input holds: null when the keystroke must be held back,
 * an `amount` of null while the figure is empty or still typing a thousands group. `previous` is what the
 * input showed before: one keystroke can never add a second decimal mark and turn the first into grouping.
 */
export function readTyped(
    text: string,
    decimals: number,
    locale: string,
    previous = ""
): { amount: number | null } | null {
    const decimal = decimalMarkOf(locale);
    const split = splitFigure(text, decimal, decimals);
    if (split === null || split.fraction.length > decimals || (decimals === 0 && split.point)) {
        return null;
    }
    const keystroke = text.length === previous.length + 1;
    if (keystroke && text.split(decimal).length > 2) {
        return null;
    }
    return { amount: parseFigure(text, decimal, decimals) };
}

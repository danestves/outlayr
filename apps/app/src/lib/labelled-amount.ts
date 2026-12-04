const LABELLED_FIGURE = /^(?<lead>[^\d\n\r]*?)(?<figure>[.,]?\d[\d .,'\u00A0\u202F]*?)(?<trail>[^\d\n\r]*)$/u;
const NOT_A_FIGURE = /[^\d\s.,-]/u;
const ENDS_WITH_MARK = /[.,']$/u;
const STARTS_WITH_MARKS = /^[.,']+/u;
const STARTS_WITH_DECIMAL = /^[.,]/u;
const ANY_MARK = /[.,']/u;
const LONE_MARK_BEFORE = /(?:^|\s)[.,']+\s+$/u;
const LONE_MARK_AFTER = /^\s+[.,']+(?:\s|$)/u;
// No currency label holds these, and a sign or accounting bracket would flip the amount if dropped.
const NOT_IN_LABEL = /['\u2018\u2019+\-\u2010-\u2015\u2212\uFE63\uFF0B\uFF0D()[\]\uFF08\uFF09]/u;

export const carriesLabel = (text: string) => NOT_A_FIGURE.test(text);

/** The figure a bank-style label wraps, such as "$1,234.50" or "1.234,56 €", or null when there is none. */
export const labelledFigure = (text: string): string | null => {
    const match = LABELLED_FIGURE.exec(text.trim());
    const figure = match?.groups?.figure?.trim();
    if (match === null || figure === undefined || figure === "") {
        return null;
    }
    const [lead, trail] = [match.groups?.lead ?? "", match.groups?.trail ?? ""];
    // A grouping mark hanging off the figure is a broken number, not part of the label. A trailing mark is
    // only kept as a decimal draft when the figure does not already hold it, as "12." does.
    const trailing = STARTS_WITH_MARKS.exec(trail)?.[0] ?? "";
    const brokenTrail = trailing !== "" && (trailing.length > 1 || trailing === "'" || figure.includes(trailing));
    // A mark standing alone beside the figure, as in "CHF ' 1'250.50", is a stray key a space hides.
    const loneMark = LONE_MARK_BEFORE.test(lead) || LONE_MARK_AFTER.test(trail) || NOT_IN_LABEL.test(`${lead}${trail}`);
    if (brokenTrail || loneMark || ENDS_WITH_MARK.test(lead)) {
        return null;
    }
    const whole = `${figure}${trailing}`;
    // A leading mark is the decimal only when no other mark follows, as in ".50".
    return STARTS_WITH_DECIMAL.test(whole) && ANY_MARK.test(whole.slice(1)) ? null : whole;
};

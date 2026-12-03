const LABELLED_FIGURE = /^[^\d\n\r]*?(?<figure>[.,]?\d[\d .,\u00A0\u202F]*)[^\d\n\r]*$/u;
const NOT_A_FIGURE = /[^\d\s.,-]/u;

export const carriesLabel = (text: string) => NOT_A_FIGURE.test(text);

/** The figure a bank-style label wraps, such as "$1,234.50" or "1.234,56 €", or null when there is none. */
export const labelledFigure = (text: string): string | null => {
    const figure = LABELLED_FIGURE.exec(text.trim())?.groups?.figure?.trim();
    return figure === undefined || figure === "" ? null : figure;
};

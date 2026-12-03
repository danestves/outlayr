/** Splits the trial line around the store's price so the price can render heavier. */
export function splitAroundPrice(
    line: string,
    price: string
): { readonly after: string; readonly before: string; readonly price: string } | null {
    const at = price.length === 0 ? -1 : line.indexOf(price);
    if (at === -1) {
        return null;
    }
    return { after: line.slice(at + price.length), before: line.slice(0, at), price };
}

const WELCOME_EXAMPLE_AMOUNTS = new Map([
    ["AUD", 60],
    ["BRL", 200],
    ["CAD", 50],
    ["CLP", 35_000],
    ["COP", 150_000],
    ["EUR", 35],
    ["GBP", 30],
    ["MXN", 700],
    ["PEN", 150],
    ["USD", 40],
]);

/** A round daily figure for the cover's example line, in major units, or null for a currency it has none for. */
export function welcomeExampleAmount(code: string): number | null {
    return WELCOME_EXAMPLE_AMOUNTS.get(code) ?? null;
}

import { roundMoney } from "./round";

/**
 * Splits `total` between the parts. A number is a figure someone fixed, `null` takes an equal share of what the fixed
 * ones leave. Odd minor units go one each to the first open parts, so the result always sums to `total`.
 * Results may be zero or negative when the fixed parts already meet or exceed the total; callers check.
 */
export function shareOut(total: number, parts: readonly (number | null)[], decimals: number): number[] {
    const typed = parts.map((part) => (part === null ? null : roundMoney(part, decimals)));
    const openCount = typed.filter((part) => part === null).length;
    if (openCount === 0) {
        return typed.map((part) => part ?? 0);
    }
    const fixedTotal = typed.reduce<number>((sum, part) => sum + (part ?? 0), 0);
    const scale = 10 ** decimals;
    const left = Math.round((total - fixedTotal) * scale);
    const each = Math.floor(left / openCount);
    let spare = left - each * openCount;
    return typed.map((part) => {
        if (part !== null) {
            return part;
        }
        const units = spare > 0 ? each + 1 : each;
        spare -= 1;
        return roundMoney(units / scale, decimals);
    });
}

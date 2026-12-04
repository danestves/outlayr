import { currencyDisplayFor } from "@outlayr/money/currency";

import type { PickOption } from "@/components/ui/pick";

const namesOf = (locale: string) => new Intl.DisplayNames([locale], { type: "currency" });

// Stored ledgers can hold codes Intl does not know, such as USDT, and it throws instead of falling back.
const nameFor = (names: Intl.DisplayNames, code: string) => {
    try {
        return names.of(code) ?? currencyDisplayFor(code).name;
    } catch {
        return currencyDisplayFor(code).name;
    }
};

/** The localized currency name with its ISO code in the mono lane, and the code on the trigger. */
export function currencyOptionsFor(codes: readonly string[], locale: string): PickOption[] {
    const names = namesOf(locale);
    return codes.map((code) => ({
        balance: code,
        label: nameFor(names, code),
        short: code,
        value: code,
    }));
}

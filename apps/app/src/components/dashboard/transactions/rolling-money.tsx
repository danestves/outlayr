import { RollingNumber } from "panelui-web/rolling-number";

import { useNumberLocale } from "@/lib/exchange-locale";
import { useDisplayFormat } from "@/lib/ledger-settings";
import { moneyFormatter } from "@/lib/money-format";

interface RollingMoneyProps {
    currency: string;
    sign?: "always" | "auto";
    value: number;
}

/** A money figure that rolls its digits when it changes, staying plain where Intl spells it differently. */
export function RollingMoney({ currency, sign = "auto", value }: RollingMoneyProps) {
    const { money, moneyFormat } = useDisplayFormat();
    const numberLocale = useNumberLocale();
    const format = moneyFormat(value, currency, sign);
    const text = money(value, currency, sign);
    // The app rewrites some Intl output (VES as Bs), so a roll only matches when the two agree.
    const written = moneyFormatter(numberLocale, format);
    const same = written.native && written.format(value) === text;
    if (!same) {
        return text;
    }
    // Its sr-only text is absolute, and without a positioned box it escapes the shell's scroller and grows the page.
    return <RollingNumber className="relative" format={format} locales={numberLocale} value={value} />;
}

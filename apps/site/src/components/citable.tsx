import { useIntlayer, useLocale } from "react-intlayer";

import { usPrices } from "@/lib/pro-prices";

export function Citable({ className }: { className: string }) {
    const { citable } = useIntlayer("site");
    const { locale } = useLocale();
    return (
        <p className={className} data-reveal>
            {citable(usPrices(locale))}
        </p>
    );
}

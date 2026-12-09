import { RegionalPrices } from "@/components/regional-prices";
import { useIntlayer, useLocale } from "@/lib/intlayer";
import { CONTAINER } from "@/lib/layout";
import { usPrices } from "@/lib/pro-prices";

import { Pricing } from "./pricing";

export function PricingPage() {
    const { bank, cancel, capture, country, lead, prices, title } = useIntlayer("pricing");
    const { locale } = useLocale();
    return (
        <main className="pt-10 lg:pt-14" id="main">
            <header className={`${CONTAINER} mt-16`}>
                <h1
                    className="max-w-[680px] pb-2 text-4xl font-semibold tracking-tighter delay-100 md:text-6xl"
                    data-reveal
                >
                    {title}
                </h1>
                <p className="text-muted mt-6 max-w-[680px] text-lg delay-200 md:text-xl" data-reveal>
                    {lead}
                </p>
                <div className="mt-10 flex max-w-[65ch] flex-col gap-4 text-lg delay-200" data-reveal>
                    <p>
                        {prices(usPrices(locale))} {country}
                    </p>
                    <p>{capture}</p>
                    <p>
                        {cancel} {bank}
                    </p>
                </div>
            </header>
            <Pricing />
            <RegionalPrices />
        </main>
    );
}

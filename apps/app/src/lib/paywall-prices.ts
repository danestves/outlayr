import { CATALOG_COUNTRIES, offerPrice } from "@outlayr/money/pro-catalog";

const MONTHS_PER_YEAR = 12;

export function paywallPrices(country: string | null, language: string) {
    const [monthlyPrice, annualPrice, lifetimePrice] = (["pro_monthly", "pro_annual", "pro_lifetime"] as const).map(
        (offer) => offerPrice(country, offer, "web")
    );
    if (!monthlyPrice || !annualPrice || !lifetimePrice) {
        throw new Error("Pro has a price in every country, falling back to the US one");
    }
    const monthly = monthlyPrice.amount;
    const annual = annualPrice.amount;
    const lifetime = lifetimePrice.amount;
    const countryLocale = country !== null && CATALOG_COUNTRIES.includes(country) ? `${language}-${country}` : language;
    const format = new Intl.NumberFormat(language.includes("-") ? language : countryLocale, {
        currency: monthlyPrice.currency,
        style: "currency",
        trailingZeroDisplay: "stripIfInteger",
    });
    return {
        annual: format.format(annual),
        annualPerMonth: format.format(annual / MONTHS_PER_YEAR),
        lifetime: format.format(lifetime),
        monthly: format.format(monthly),
        monthlyPerYear: format.format(monthly * MONTHS_PER_YEAR),
        saving: Math.round((1 - annual / (monthly * MONTHS_PER_YEAR)) * 100),
    };
}

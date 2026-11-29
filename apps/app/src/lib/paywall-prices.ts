import { CATALOG_COUNTRIES, offerPrice, sellsBanking } from "@outlayr/money/pro-catalog";

const MONTHS_PER_YEAR = 12;

/** A price the figures roll, beside the string the CTA labels read. */
export interface PaywallFigure {
    readonly amount: number;
    readonly currency: string;
    readonly locale: string;
}

function localeOf(country: string | null, language: string) {
    if (language.includes("-")) {
        return language;
    }
    return country !== null && CATALOG_COUNTRIES.includes(country) ? `${language}-${country}` : language;
}

function formatter(locale: string, currency: string) {
    return new Intl.NumberFormat(locale, {
        currency,
        style: "currency",
        trailingZeroDisplay: "stripIfInteger",
    });
}

const savingOf = (annual: number, monthly: number) => Math.round((1 - annual / (monthly * MONTHS_PER_YEAR)) * 100);
const monthlyOf = (annual: number) => annual / MONTHS_PER_YEAR;

export function paywallPrices(country: string | null, language: string) {
    const [proMonthly, proAnnual, proLifetime] = (["pro_monthly", "pro_annual", "pro_lifetime"] as const).map((offer) =>
        offerPrice(country, offer, "web")
    );
    if (!proMonthly || !proAnnual || !proLifetime) {
        throw new Error("Pro has a price in every country, falling back to the US one");
    }
    const locale = localeOf(country, language);
    const format = formatter(locale, proMonthly.currency);
    const { currency } = proMonthly;
    const figure = (amount: number): PaywallFigure => ({ amount, currency, locale });
    const pro = {
        annual: format.format(proAnnual.amount),
        annualPerMonth: format.format(monthlyOf(proAnnual.amount)),
        figures: {
            annual: figure(proAnnual.amount),
            annualPerMonth: figure(monthlyOf(proAnnual.amount)),
            lifetime: figure(proLifetime.amount),
            monthly: figure(proMonthly.amount),
        },
        lifetime: format.format(proLifetime.amount),
        monthly: format.format(proMonthly.amount),
        saving: savingOf(proAnnual.amount, proMonthly.amount),
    };

    const banking = sellsBanking(country);
    const proBankingMonthly = banking ? offerPrice(country, "pro_banking_monthly", "web") : null;
    const proBankingAnnual = banking ? offerPrice(country, "pro_banking_annual", "web") : null;
    const addonMonthly = banking ? offerPrice(country, "banking_monthly", "web") : null;
    const addonAnnual = banking ? offerPrice(country, "banking_annual", "web") : null;

    return {
        addon:
            addonMonthly && addonAnnual
                ? {
                      annual: format.format(addonAnnual.amount),
                      annualPerMonth: format.format(monthlyOf(addonAnnual.amount)),
                      figures: {
                          annual: figure(addonAnnual.amount),
                          annualPerMonth: figure(monthlyOf(addonAnnual.amount)),
                          monthly: figure(addonMonthly.amount),
                      },
                      monthly: format.format(addonMonthly.amount),
                  }
                : null,
        pro,
        proBanking:
            proBankingMonthly && proBankingAnnual
                ? {
                      annual: format.format(proBankingAnnual.amount),
                      annualPerMonth: format.format(monthlyOf(proBankingAnnual.amount)),
                      figures: {
                          annual: figure(proBankingAnnual.amount),
                          annualPerMonth: figure(monthlyOf(proBankingAnnual.amount)),
                          monthly: figure(proBankingMonthly.amount),
                      },
                      monthly: format.format(proBankingMonthly.amount),
                      saving: savingOf(proBankingAnnual.amount, proBankingMonthly.amount),
                  }
                : null,
    };
}

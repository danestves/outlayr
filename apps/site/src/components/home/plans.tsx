import "./pricing.css";
import { offerPrice } from "@outlayr/money/pro-catalog";
import { LANGUAGES } from "@outlayr/shared/i18n";

import { GetAppButton } from "@/components/get-app";
import { LocalizedLink } from "@/components/localized-link";
import { useIntlayer, useLocale } from "@/lib/intlayer";
import { formatLocalPrice, localCountry, pricedRegion } from "@/lib/pro-prices";

const CADENCES = ["year", "month"] as const;
type Cadence = (typeof CADENCES)[number];

const REGIONAL_A = 127_462;
const LATIN_A = "A".codePointAt(0) ?? 65;

function flagFor(country: string) {
    return [...country]
        .map((letter) => String.fromCodePoint(REGIONAL_A + (letter.codePointAt(0) ?? LATIN_A) - LATIN_A))
        .join("");
}

export function Plans({ now, visitor }: { now: Date; visitor: string | null }) {
    const { limits, plansCopy } = useIntlayer("home");
    const { pricing: copy } = useIntlayer("landingPricing");
    const { more } = useIntlayer("pricing");
    const { getApp } = useIntlayer("site");
    const { locale } = useLocale();
    const region = pricedRegion(visitor);
    const country = localCountry(visitor);
    const name = country
        ? (new Intl.DisplayNames(LANGUAGES[locale].lang, { type: "region" }).of(country) ?? country)
        : null;
    const monthly = offerPrice(region, "pro_monthly", "store");
    const annual = offerPrice(region, "pro_annual", "store");
    const monthlyText = formatLocalPrice(monthly.amount, monthly.currency, locale, country);
    const annualText = formatLocalPrice(annual.amount, annual.currency, locale, country);
    const perMonth = formatLocalPrice(annual.amount / 12, annual.currency, locale, country);
    const save = Math.round((1 - annual.amount / (monthly.amount * 12)) * 100);
    const banking = offerPrice(region, "pro_banking_monthly", "store");
    const bankingYear = offerPrice(region, "pro_banking_annual", "store");
    const totals: Record<Cadence, string> = { month: monthlyText, year: perMonth };
    const bankingPrices: Record<Cadence, string> = {
        month: formatLocalPrice(banking.amount, banking.currency, locale, country),
        year: formatLocalPrice(bankingYear.amount / 12, bankingYear.currency, locale, country),
    };
    const bankingAvailable = country === "US" || country === "CA";
    const today = new Intl.DateTimeFormat(LANGUAGES[locale].date, {
        day: "numeric",
        month: "long",
        year: "numeric",
    }).format(now);
    const day = `${String(now.getUTCMonth() + 1).padStart(2, "0")}${String(now.getUTCDate()).padStart(2, "0")}`;
    const receiptDigits = (total: string) =>
        `${now.getUTCFullYear()} ${day} ${total.replaceAll(/\D/g, "").padEnd(4, "0")}`;

    return (
        <section aria-labelledby="pricing-title" className="ld-sec ld-receipt" data-tone="soft" id="pricing">
            <div className="ld-wrap">
                <div className="ld-receipt-grid" data-reveal="group">
                    <div className="ld-receipt-left">
                        <p className="ld-receipt-tag ld-r">{copy.eyebrow}</p>
                        <h2 className="ld-h2 ld-r" id="pricing-title" style={{ "--i": "1" }}>
                            {copy.lead} {copy.rest}
                        </h2>
                        <p className="ld-receipt-copy ld-r" style={{ "--i": "2" }}>
                            {copy.freeLine({
                                accounts: limits[1]?.free ?? "",
                                budgets: limits[2]?.free ?? "",
                                captures: limits[0]?.free ?? "",
                            })}
                        </p>
                        <div className="ld-r" style={{ "--i": "3" }}>
                            <GetAppButton
                                className="ld-receipt-cta bg-primary text-primary-foreground hover:bg-primary/90 h-9 px-4 text-sm font-medium"
                                placement="plan_pro"
                            >
                                {getApp.title}
                            </GetAppButton>
                        </div>
                        <p className="ld-receipt-local ld-r" style={{ "--i": "4" }}>
                            {country && name ? (
                                <>
                                    <span aria-hidden="true">{flagFor(country)}</span>{" "}
                                    {copy.localCountry({ country: name })}
                                </>
                            ) : (
                                copy.localNote
                            )}
                        </p>
                        {bankingAvailable
                            ? CADENCES.map((cadence) => (
                                  <p
                                      className="ld-receipt-banking ld-r"
                                      data-cadence={cadence}
                                      hidden={cadence !== "year"}
                                      key={cadence}
                                      style={{ "--i": "5" }}
                                  >
                                      {copy.bankingLine({ price: bankingPrices[cadence] })}
                                  </p>
                              ))
                            : null}
                    </div>

                    <div className="ld-receipt-paper ld-r" style={{ "--i": "2" }}>
                        <div className="ld-receipt-brand">
                            <span>{copy.eyebrow}</span>
                            <span>{now.getUTCFullYear()}</span>
                        </div>
                        <p className="ld-receipt-place">
                            {country && name ? (
                                <>
                                    <span aria-hidden="true">{flagFor(country)}</span> {name} · {today}
                                </>
                            ) : (
                                `USD · ${today}`
                            )}
                        </p>
                        <div className="ld-receipt-rule" />
                        <ul className="ld-receipt-items">
                            {limits.map((limit) => (
                                <li className="ld-receipt-line" key={limit.label}>
                                    <span>{limit.label}</span>
                                    <span aria-hidden="true" className="ld-receipt-dots" />
                                    <span className="ld-receipt-val">{limit.pro}</span>
                                </li>
                            ))}
                        </ul>
                        <div className="ld-receipt-rule" />
                        <fieldset className="ld-receipt-switch">
                            <legend className="sr-only">{copy.cadence}</legend>
                            <button
                                aria-pressed={false}
                                className="ld-receipt-line"
                                data-pick-cadence="month"
                                type="button"
                            >
                                <span aria-hidden="true" className="ld-receipt-mark" />
                                <span>{copy.monthly}</span>
                                <span aria-hidden="true" className="ld-receipt-dots" />
                                <span className="ld-receipt-val">{monthlyText}</span>
                            </button>
                            <button
                                aria-pressed={true}
                                className="ld-receipt-line"
                                data-pick-cadence="year"
                                type="button"
                            >
                                <span aria-hidden="true" className="ld-receipt-mark" />
                                <span>{copy.annual}</span>
                                <span aria-hidden="true" className="ld-receipt-dots" />
                                <span className="ld-receipt-val">{annualText}</span>
                            </button>
                        </fieldset>
                        <div className="ld-receipt-line ld-receipt-discount" data-cadence="year">
                            <span>{copy.discount}</span>
                            <span aria-hidden="true" className="ld-receipt-dots" />
                            <span className="ld-receipt-val">{copy.save({ n: save })}</span>
                        </div>
                        <div className="ld-receipt-total">
                            <span>{copy.total}</span>
                            {CADENCES.map((cadence) => (
                                <span
                                    className="ld-receipt-total-value"
                                    data-cadence={cadence}
                                    hidden={cadence !== "year"}
                                    key={cadence}
                                >
                                    {totals[cadence]}
                                </span>
                            ))}
                        </div>
                        <p className="ld-receipt-annual" data-cadence="year">
                            {annualText} {copy.perYearUnit}
                        </p>
                        <div className="ld-receipt-rule" />
                        <p className="ld-receipt-footer">
                            {country && name ? copy.receiptFooter({ country: name }) : copy.receiptFallback}
                        </p>
                        <div aria-hidden="true" className="ld-receipt-barcode" />
                        {CADENCES.map((cadence) => (
                            <p
                                aria-hidden="true"
                                className="ld-receipt-digits"
                                data-cadence={cadence}
                                hidden={cadence !== "year"}
                                key={cadence}
                            >
                                {receiptDigits(totals[cadence])}
                            </p>
                        ))}
                    </div>
                </div>
                <p className="ld-receipt-note">
                    {plansCopy.footnote} <LocalizedLink to="/pricing">{more}</LocalizedLink>
                </p>
            </div>
        </section>
    );
}

import "./pricing.css";
import { offerPrice } from "@outlayr/money/pro-catalog";
import { LANGUAGES } from "@outlayr/shared/i18n";
import { useLoaderData } from "@tanstack/react-router";
import { useState } from "react";
import { useIntlayer, useLocale } from "react-intlayer";

import { GetAppButton } from "@/components/get-app";
import { LocalizedLink } from "@/components/localized-link";
import { formatLocalPrice, localCountry, pricedRegion } from "@/lib/pro-prices";

type Cadence = "month" | "year";

const REGIONAL_A = 127_462;
const LATIN_A = "A".codePointAt(0) ?? 65;

function flagFor(country: string) {
    return [...country]
        .map((letter) => String.fromCodePoint(REGIONAL_A + (letter.codePointAt(0) ?? LATIN_A) - LATIN_A))
        .join("");
}

export function Plans() {
    const { limits, plansCopy } = useIntlayer("home");
    const { pricing: copy } = useIntlayer("landingPricing");
    const { more } = useIntlayer("pricing");
    const { getApp } = useIntlayer("site");
    const { locale } = useLocale();
    const visitor = useLoaderData({ from: "__root__" });
    const [cadence, setCadence] = useState<Cadence>("year");
    const [now] = useState(() => new Date());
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
    const total = cadence === "year" ? perMonth : monthlyText;
    const bankingOffer =
        cadence === "year"
            ? offerPrice(region, "pro_banking_annual", "store")
            : offerPrice(region, "pro_banking_monthly", "store");
    const bankingPerMonth = formatLocalPrice(
        cadence === "year" ? bankingOffer.amount / 12 : bankingOffer.amount,
        bankingOffer.currency,
        locale,
        country
    );
    const bankingAvailable = country === "US" || country === "CA";
    const today = new Intl.DateTimeFormat(LANGUAGES[locale].date, {
        day: "numeric",
        month: "long",
        year: "numeric",
    }).format(now);
    const day = `${String(now.getUTCMonth() + 1).padStart(2, "0")}${String(now.getUTCDate()).padStart(2, "0")}`;
    const receiptDigits = `${now.getUTCFullYear()} ${day} ${total.replaceAll(/\D/g, "").padEnd(4, "0")}`;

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
                                accounts: limits[1]?.free.value ?? "",
                                budgets: limits[2]?.free.value ?? "",
                                captures: limits[0]?.free.value ?? "",
                            })}
                        </p>
                        <div className="ld-r" style={{ "--i": "3" }}>
                            <GetAppButton className="ld-receipt-cta" placement="plan_pro">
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
                        {bankingAvailable ? (
                            <p className="ld-receipt-banking ld-r" style={{ "--i": "5" }}>
                                {copy.bankingLine({ price: bankingPerMonth })}
                            </p>
                        ) : null}
                    </div>

                    <div className="ld-receipt-paper ld-r" style={{ "--i": "2" }}>
                        <div className="ld-receipt-brand">
                            <span>{copy.eyebrow}</span>
                            <span suppressHydrationWarning>{now.getUTCFullYear()}</span>
                        </div>
                        <p className="ld-receipt-place" suppressHydrationWarning>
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
                                <li className="ld-receipt-line" key={limit.label.value}>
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
                                aria-pressed={cadence === "month"}
                                className="ld-receipt-line"
                                onClick={() => setCadence("month")}
                                type="button"
                            >
                                <span aria-hidden="true" className="ld-receipt-mark">
                                    {cadence === "month" ? "▪" : "▫"}
                                </span>
                                <span>{copy.monthly}</span>
                                <span aria-hidden="true" className="ld-receipt-dots" />
                                <span className="ld-receipt-val">{monthlyText}</span>
                            </button>
                            <button
                                aria-pressed={cadence === "year"}
                                className="ld-receipt-line"
                                onClick={() => setCadence("year")}
                                type="button"
                            >
                                <span aria-hidden="true" className="ld-receipt-mark">
                                    {cadence === "year" ? "▪" : "▫"}
                                </span>
                                <span>{copy.annual}</span>
                                <span aria-hidden="true" className="ld-receipt-dots" />
                                <span className="ld-receipt-val">{annualText}</span>
                            </button>
                        </fieldset>
                        {cadence === "year" ? (
                            <div className="ld-receipt-line ld-receipt-discount">
                                <span>{copy.discount}</span>
                                <span aria-hidden="true" className="ld-receipt-dots" />
                                <span className="ld-receipt-val">{copy.save({ n: save })}</span>
                            </div>
                        ) : null}
                        <div className="ld-receipt-total">
                            <span>{copy.total}</span>
                            <span className="ld-receipt-total-value" key={`${cadence}-${total}`}>
                                {total}
                            </span>
                        </div>
                        {cadence === "year" ? (
                            <p className="ld-receipt-annual">
                                {annualText} {copy.perYearUnit}
                            </p>
                        ) : null}
                        <div className="ld-receipt-rule" />
                        <p className="ld-receipt-footer">
                            {country && name ? copy.receiptFooter({ country: name }) : copy.receiptFallback}
                        </p>
                        <div aria-hidden="true" className="ld-receipt-barcode" />
                        <p aria-hidden="true" className="ld-receipt-digits" suppressHydrationWarning>
                            {receiptDigits}
                        </p>
                    </div>
                </div>
                <p className="ld-receipt-note">
                    {plansCopy.footnote} <LocalizedLink to="/pricing">{more}</LocalizedLink>
                </p>
            </div>
        </section>
    );
}

import "./pricing.css";
import { offerPrice } from "@outlayr/money/pro-catalog";
import { LANGUAGES } from "@outlayr/shared/i18n";
import { useLoaderData } from "@tanstack/react-router";
import { useState } from "react";
import { useIntlayer, useLocale } from "react-intlayer";

import { GetAppButton } from "@/components/get-app";
import { Icon } from "@/components/icon";
import type { IconName } from "@/components/icon";
import { LocalizedLink } from "@/components/localized-link";
import { formatPrice, proPrices } from "@/lib/pro-prices";

type Cadence = "month" | "year";

const FLAGS = new Map([
    ["AR", "🇦🇷"],
    ["BR", "🇧🇷"],
    ["CO", "🇨🇴"],
    ["ES", "🇪🇸"],
    ["MX", "🇲🇽"],
    ["VE", "🇻🇪"],
    ["IN", "🇮🇳"],
]);
const ROW_ICONS: readonly IconName[] = ["device-mobile", "lightning", "receipt", "globe"];

function flagFor(country: string | null) {
    return country ? (FLAGS.get(country) ?? "") : "";
}

function useCountryName(country: string | null) {
    const { locale } = useLocale();
    return country ? (new Intl.DisplayNames(LANGUAGES[locale].lang, { type: "region" }).of(country) ?? country) : null;
}

function usePlanNumbers() {
    const { locale } = useLocale();
    const visitor = useLoaderData({ from: "__root__" });
    const prices = proPrices(visitor, locale);
    const region = prices.country ?? "US";
    const monthly = offerPrice(region, "pro_monthly", "store");
    const annual = offerPrice(region, "pro_annual", "store");
    const perMonth = formatPrice(annual.amount / 12, annual.currency, locale, prices.country);
    const save = Math.round((1 - annual.amount / (monthly.amount * 12)) * 100);
    return {
        country: prices.country,
        monthText: `${prices.monthly.whole}${prices.monthly.fraction}`,
        perMonth,
        save,
        yearText: prices.yearly,
        zero: prices.zero,
    };
}

function LocalLine({ country }: { country: string | null }) {
    const { pricing: copy } = useIntlayer("landingPricing");
    const name = useCountryName(country);
    return (
        <p className="ld-plans-local">
            {country ? (
                <>
                    <span aria-hidden="true">{flagFor(country)}</span> {copy.localCountry({ country: name ?? country })}
                </>
            ) : (
                copy.localNote
            )}
        </p>
    );
}

export function Plans() {
    const { limits, plansCopy } = useIntlayer("home");
    const { pricing: copy } = useIntlayer("landingPricing");
    const { more } = useIntlayer("pricing");
    const { getApp } = useIntlayer("site");
    const n = usePlanNumbers();
    const [cadence, setCadence] = useState<Cadence>("year");
    const proPerMonth = cadence === "year" ? n.perMonth : n.monthText;
    return (
        <section aria-labelledby="pricing-title" className="ld-sec ld-plans-sec" data-tone="soft" id="pricing">
            <div className="ld-wrap">
                <div className="ld-plans-head" data-reveal="group">
                    <h2 className="ld-h2 ld-r" id="pricing-title">
                        {copy.lead} {copy.rest}
                    </h2>
                </div>
                <div className="ld-plans-b-grid" data-reveal="group">
                    <div className="ld-plans-sheet ld-r">
                        <div className="ld-plans-grab" />
                        <p className="ld-plans-eyebrow">{copy.eyebrow}</p>
                        <h3>{copy.title}</h3>
                        <ul className="ld-plans-feats">
                            {copy.rows.map((row, index) => (
                                <li key={row.title.value}>
                                    <span className="ld-plans-ico">
                                        <Icon name={ROW_ICONS[index] ?? "check"} />
                                    </span>
                                    <span>
                                        <b>{row.title}</b>
                                        <small>{row.detail}</small>
                                    </span>
                                </li>
                            ))}
                        </ul>
                        <div className="ld-plans-choices">
                            <label>
                                <input
                                    checked={cadence === "year"}
                                    name="plans-cadence"
                                    onChange={() => setCadence("year")}
                                    type="radio"
                                    value="year"
                                />
                                <span className="ld-plans-radio" />
                                <span className="ld-plans-choice-name">
                                    <b>{copy.annual}</b>
                                    <small>{copy.saveLine({ n: n.save, price: n.perMonth })}</small>
                                </span>
                                <span className="ld-plans-choice-price">
                                    {n.yearText} <small>{copy.perYearUnit}</small>
                                </span>
                            </label>
                            <label>
                                <input
                                    checked={cadence === "month"}
                                    name="plans-cadence"
                                    onChange={() => setCadence("month")}
                                    type="radio"
                                    value="month"
                                />
                                <span className="ld-plans-radio" />
                                <span className="ld-plans-choice-name">
                                    <b>{copy.monthly}</b>
                                </span>
                                <span className="ld-plans-choice-price">
                                    {n.monthText} <small>{copy.perMonthUnit}</small>
                                </span>
                            </label>
                        </div>
                        <GetAppButton className="ld-plan-cta ld-plans-cta" placement="plan_pro">
                            {getApp.title}
                        </GetAppButton>
                        <LocalLine country={n.country} />
                    </div>
                    <div className="ld-plans-compare ld-r" style={{ "--i": "1" }}>
                        <table>
                            <colgroup>
                                <col className="ld-plans-col-label" />
                                <col />
                                <col />
                            </colgroup>
                            <thead>
                                <tr>
                                    <th scope="col">
                                        <span className="sr-only">{copy.plan}</span>
                                    </th>
                                    <th scope="col">
                                        {copy.free}
                                        <small>{n.zero}</small>
                                    </th>
                                    <th scope="col">
                                        Pro
                                        <small>
                                            {proPerMonth}
                                            <span className="ld-plans-compare-unit">{copy.perMonthUnit}</span>
                                        </small>
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {limits.map((limit) => (
                                    <tr key={limit.label.value}>
                                        <th scope="row">{limit.label}</th>
                                        <td>{limit.free}</td>
                                        <td>{limit.pro}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        <p className="ld-plans-free-note">{copy.freeNote}</p>
                        <p className="ld-plans-note">
                            {plansCopy.footnote} <LocalizedLink to="/pricing">{more}</LocalizedLink>
                        </p>
                    </div>
                </div>
            </div>
        </section>
    );
}

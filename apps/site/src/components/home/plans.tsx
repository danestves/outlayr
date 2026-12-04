import "./pricing.css";
import { LANGUAGES } from "@outlayr/shared/i18n";
import { useLoaderData } from "@tanstack/react-router";
import { useIntlayer, useLocale } from "react-intlayer";

import { GetAppButton } from "@/components/get-app";
import { LocalizedLink } from "@/components/localized-link";
import { proPrices } from "@/lib/pro-prices";

const CADENCES = ["month", "year"] as const;

export function Plans() {
    const { limits, plansCopy, proOnly } = useIntlayer("home");
    const { pricing: copy } = useIntlayer("horizon");
    const { pricing: lines } = useIntlayer("landingPricing");
    const { pricing } = useIntlayer("story");
    const { more } = useIntlayer("pricing");
    const { colon, getApp } = useIntlayer("site");
    const { locale } = useLocale();
    const visitorCountry = useLoaderData({ from: "__root__" });
    const prices = proPrices(visitorCountry, locale);
    const price = {
        month: `${prices.monthly.whole}${prices.monthly.fraction}`,
        year: prices.yearly,
    };
    const unit = { month: pricing.month, year: copy.yearUnit };
    const country = prices.country
        ? (new Intl.DisplayNames(LANGUAGES[locale].lang, { type: "region" }).of(prices.country) ?? prices.country)
        : null;

    return (
        <section aria-labelledby="pricing-title" className="ld-sec" data-tone="soft" id="pricing">
            <div className="ld-wrap ld-pricing">
                <div className="ld-center" data-reveal="group">
                    <h2 className="ld-h2 ld-r" id="pricing-title">
                        {lines.lead} {lines.rest}
                    </h2>
                    <p className="ld-pricing-line ld-r" style={{ "--i": "1" }}>
                        {lines.line}
                    </p>
                    <div
                        aria-label={copy.cadence.label.value}
                        className="ld-cadence ld-r"
                        data-fields
                        role="radiogroup"
                        style={{ "--i": "2" }}
                    >
                        {CADENCES.map((cadence) => (
                            <label key={cadence}>
                                <input
                                    data-c={cadence}
                                    defaultChecked={cadence === "year"}
                                    name="cadence"
                                    type="radio"
                                    value={cadence}
                                />
                                {copy.cadence[cadence]}
                            </label>
                        ))}
                    </div>
                </div>
                <div className="ld-plans" data-reveal="group">
                    <article aria-labelledby="free-title" className="ld-plan ld-r" data-plan="free">
                        <h3 className="ld-plan-name" id="free-title">
                            {copy.free}
                        </h3>
                        <p className="ld-plan-price">{prices.zero}</p>
                        <p className="ld-plan-unit">{copy.freeUnit}</p>
                        <ul className="ld-plan-rows">
                            {limits.map((limit) => (
                                <li key={limit.label.value}>
                                    <span>{limit.label}</span>
                                    <span className="sr-only">{colon}</span>
                                    <span className="ld-plan-value">{limit.free}</span>
                                </li>
                            ))}
                        </ul>
                        <ul className="ld-plan-included">
                            {lines.included.map((item) => (
                                <li key={item.value}>
                                    <span aria-hidden="true" className="ld-plan-check">
                                        ✓
                                    </span>
                                    {item}
                                </li>
                            ))}
                        </ul>
                        <GetAppButton className="ld-plan-cta" placement="plan_free">
                            {getApp.title}
                        </GetAppButton>
                    </article>
                    <article
                        aria-labelledby="pro-title"
                        className="ld-plan ld-r"
                        data-plan="pro"
                        style={{ "--i": "1" }}
                    >
                        <h3 className="ld-plan-name" id="pro-title">
                            Pro
                        </h3>
                        <ul className="sr-only">
                            {CADENCES.map((cadence) => (
                                <li key={cadence}>
                                    {price[cadence]} {unit[cadence]}
                                </li>
                            ))}
                        </ul>
                        <p aria-hidden="true" className="ld-plan-price">
                            {CADENCES.map((cadence) => (
                                <span data-roll={cadence} key={cadence}>
                                    {price[cadence]}
                                </span>
                            ))}
                        </p>
                        <p aria-hidden="true" className="ld-plan-unit">
                            {CADENCES.map((cadence) => (
                                <span data-unit={cadence} key={cadence}>
                                    {unit[cadence]}
                                </span>
                            ))}
                        </p>
                        <ul className="ld-plan-rows">
                            {limits.map((limit) => (
                                <li key={limit.label.value}>
                                    <span>{limit.label}</span>
                                    <span className="sr-only">{colon}</span>
                                    <span className="ld-plan-value">{limit.pro}</span>
                                </li>
                            ))}
                            {proOnly.map((feature) => (
                                <li data-extra key={feature.value}>
                                    <span aria-hidden="true" className="ld-plan-check">
                                        ✓
                                    </span>
                                    <span>{feature}</span>
                                </li>
                            ))}
                        </ul>
                        <GetAppButton className="ld-plan-cta" placement="plan_pro">
                            {getApp.title}
                        </GetAppButton>
                    </article>
                </div>
                <p className="ld-plan-note">
                    {country ? pricing.localNote({ country }) : pricing.note} {plansCopy.footnote}{" "}
                    <LocalizedLink to="/pricing">{more}</LocalizedLink>
                </p>
            </div>
        </section>
    );
}

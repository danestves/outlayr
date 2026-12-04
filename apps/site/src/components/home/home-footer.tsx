import { chooseConsent, readConsent, subscribeConsent } from "@outlayr/shared/analytics";
import { LANGUAGES, isPublished, publishedLocales } from "@outlayr/shared/i18n";
import { THEMES, chooseTheme, readTheme, subscribeTheme } from "@outlayr/shared/theme";
import { SUPPORT_EMAIL } from "@outlayr/shared/urls";
import { useLocation } from "@tanstack/react-router";
import { getLocalizedUrl, getPathWithoutLocale } from "intlayer";
import { useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { useIntlayer, useLocale } from "react-intlayer";

import { LocalizedLink } from "@/components/localized-link";
import type { LocalizedTo } from "@/components/localized-link";
import { COMPANY, COMPANY_URL, SOURCE_URL } from "@/lib/site";

import "./close.css";

const YEAR = new Date().getUTCFullYear();

const LISTINGS = [
    { href: "https://peerpush.com/p/outlayr", key: "peerPush" },
    { href: "https://alternativeto.net/software/outlayr/about/", key: "alternativeTo" },
    { href: "https://www.producthunt.com/products/outlayr", key: "productHunt" },
    { href: "https://sellwithboost.com", key: "sellWithBoost" },
] as const;

const LAUNCHED_TOOLS_URL = "https://launched.tools/tools/outlayr";

function Globe() {
    return (
        <svg aria-hidden="true" className="ld-ctl-lead" fill="none" height="14" viewBox="0 0 24 24" width="14">
            <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
            <path
                d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"
                stroke="currentColor"
                strokeLinecap="round"
                strokeWidth="1.8"
            />
        </svg>
    );
}

function Chevron() {
    return (
        <svg aria-hidden="true" className="ld-ctl-tail" fill="none" height="12" viewBox="0 0 24 24" width="12">
            <path d="m6 9 6 6 6-6" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
        </svg>
    );
}

function LanguagePick() {
    const { footer } = useIntlayer("site");
    const { locale } = useLocale();
    const path = getPathWithoutLocale(useLocation({ select: (location) => location.pathname }));
    return (
        <span className="ld-select">
            <Globe />
            <select
                aria-label={footer.language.value}
                onChange={(event) => {
                    const option = publishedLocales("/").find((code) => code === event.target.value);
                    if (option) {
                        window.location.assign(getLocalizedUrl(isPublished(path, option) ? path : "/", option));
                    }
                }}
                value={locale}
            >
                {publishedLocales("/").map((option) => (
                    <option key={option} lang={LANGUAGES[option].lang} value={option}>
                        {LANGUAGES[option].name}
                    </option>
                ))}
            </select>
            <Chevron />
        </span>
    );
}

function ThemePick() {
    const { theme: labels } = useIntlayer("site");
    const theme = useSyncExternalStore(subscribeTheme, readTheme, () => "system");
    return (
        <fieldset className="ld-ctl ld-segments">
            <legend className="sr-only">{labels.label}</legend>
            {THEMES.map((option) => (
                <label key={option}>
                    <input
                        checked={theme === option}
                        className="sr-only"
                        name="ld-theme"
                        onChange={() => chooseTheme(option)}
                        type="radio"
                        value={option}
                    />
                    {labels[option]}
                </label>
            ))}
        </fieldset>
    );
}

function CookiePick() {
    const { consent: labels } = useIntlayer("site");
    const consent = useSyncExternalStore(subscribeConsent, readConsent, () => null);
    if (consent === null) {
        return null;
    }
    return (
        <span className="ld-ctl ld-cookies">
            {labels.label}
            <select
                aria-label={labels.label}
                onChange={(event) => chooseConsent(event.target.value === "granted")}
                value={consent === "granted" ? "granted" : "denied"}
            >
                <option value="granted">{labels.allow.value}</option>
                <option value="denied">{labels.decline.value}</option>
            </select>
        </span>
    );
}

function Column({ children, step, title }: { children: ReactNode; step: number; title: ReactNode }) {
    return (
        <div className="ld-foot-col ld-r" style={{ "--i": `${step}` }}>
            <h2>{title}</h2>
            <ul>{children}</ul>
        </div>
    );
}

function Item({ children, hash, to }: { children: ReactNode; hash?: string; to: LocalizedTo }) {
    return (
        <li>
            <LocalizedLink hash={hash} to={to}>
                {children}
            </LocalizedLink>
        </li>
    );
}

export function HomeFooter() {
    const { footer, nav } = useIntlayer("site");
    return (
        <footer className="ld-foot print:hidden">
            <div className="ld-wrap">
                <div className="ld-foot-top" data-reveal="group">
                    <div className="ld-foot-about ld-r">
                        <p>{footer.tagline}</p>
                        <ul className="ld-foot-badges">
                            {LISTINGS.map(({ href, key }) => (
                                <li key={key}>
                                    <a href={href}>{footer.listings[key]}</a>
                                </li>
                            ))}
                            <li>
                                <a href={LAUNCHED_TOOLS_URL}>Featured on launched.tools · Reviewed</a>
                            </li>
                        </ul>
                    </div>
                    <nav aria-label={footer.nav.value} className="ld-foot-cols">
                        <Column step={1} title={footer.product}>
                            <Item hash="how" to="/">
                                {nav.how}
                            </Item>
                            <Item hash="features" to="/">
                                {nav.features}
                            </Item>
                            <Item hash="pricing" to="/">
                                {nav.pricing}
                            </Item>
                        </Column>
                        <Column step={2} title={footer.resources}>
                            <Item to="/guides">{footer.guides}</Item>
                            <Item to="/blog">{footer.blog}</Item>
                            <Item to="/compare">{footer.compare}</Item>
                            <Item to="/tools">{footer.tools}</Item>
                        </Column>
                        <Column step={3} title={footer.help}>
                            <Item to="/support">{footer.support}</Item>
                            <li>
                                <a href={SOURCE_URL}>{footer.source}</a>
                            </li>
                        </Column>
                        <Column step={4} title={footer.company}>
                            <Item to="/about">{footer.about}</Item>
                            <Item to="/brand">{footer.brand}</Item>
                            <Item to="/open">{footer.open}</Item>
                            <Item to="/privacy">{footer.privacy}</Item>
                            <Item to="/terms">{footer.terms}</Item>
                            <li>
                                <a href={`mailto:${SUPPORT_EMAIL}`}>{footer.email}</a>
                            </li>
                        </Column>
                    </nav>
                </div>
                <div data-reveal="group">
                    <div className="ld-foot-bar ld-r">
                        <p>
                            © {YEAR} <a href={COMPANY_URL}>{COMPANY}</a>
                        </p>
                        <div className="ld-foot-controls">
                            <LanguagePick />
                            <ThemePick />
                            <CookiePick />
                        </div>
                    </div>
                    <p className="ld-foot-legal ld-r" style={{ "--i": "2" }}>
                        {footer.trademarks} {footer.owners}
                    </p>
                </div>
            </div>
            <p aria-hidden="true" className="ld-wordmark" data-reveal="group">
                <span className="ld-r ld-wordmark-in">
                    outlayr
                    <span className="ld-caret" />
                </span>
            </p>
        </footer>
    );
}

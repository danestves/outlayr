import InstagramIcon from "@hugeicons/core-free-icons/InstagramIcon";
import Linkedin01Icon from "@hugeicons/core-free-icons/Linkedin01Icon";
import NewTwitterIcon from "@hugeicons/core-free-icons/NewTwitterIcon";
import TiktokIcon from "@hugeicons/core-free-icons/TiktokIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import { SUPPORT_EMAIL } from "@outlayr/shared/urls";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { ConsentSwitch } from "@/components/consent-switch";
import { LanguageSwitch } from "@/components/language-switch";
import { LocalizedLink } from "@/components/localized-link";
import type { LocalizedTo } from "@/components/localized-link";
import { ThemeSwitch } from "@/components/theme-switch";
import { COMPANY, COMPANY_URL, INSTAGRAM_URL, LINKEDIN_URL, SOURCE_URL, TIKTOK_URL, X_URL } from "@/lib/site";

import "./close.css";

const YEAR = new Date().getUTCFullYear();

const LISTINGS = [
    { href: "https://peerpush.com/p/outlayr", key: "peerPush" },
    { href: "https://alternativeto.net/software/outlayr/about/", key: "alternativeTo" },
    { href: "https://www.producthunt.com/products/outlayr", key: "productHunt" },
    { href: "https://sellwithboost.com", key: "sellWithBoost" },
] as const;

const LAUNCHED_TOOLS_URL = "https://launched.tools/tools/outlayr";

const SOCIALS = [
    { href: INSTAGRAM_URL, icon: InstagramIcon, name: "Instagram" },
    { href: LINKEDIN_URL, icon: Linkedin01Icon, name: "LinkedIn" },
    { href: TIKTOK_URL, icon: TiktokIcon, name: "TikTok" },
    { href: X_URL, icon: NewTwitterIcon, name: "X" },
] as const;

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
                        <ul className="ld-foot-social">
                            {SOCIALS.map(({ href, icon, name }) => (
                                <li key={name}>
                                    <a aria-label={name} href={href}>
                                        <HugeiconsIcon icon={icon} size={20} />
                                    </a>
                                </li>
                            ))}
                        </ul>
                        <ul className="ld-foot-badges">
                            {LISTINGS.map(({ href, key }) => (
                                <li key={key}>
                                    <a href={href}>{footer.listings[key]}</a>
                                </li>
                            ))}
                            <li>
                                <a href={LAUNCHED_TOOLS_URL}>{footer.listings.launchedTools}</a>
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
                            <Item to="/help">{footer.help}</Item>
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
                            <LanguageSwitch />
                            <ThemeSwitch />
                            <ConsentSwitch />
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

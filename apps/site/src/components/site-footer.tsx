import InstagramIcon from "@hugeicons/core-free-icons/InstagramIcon";
import Linkedin01Icon from "@hugeicons/core-free-icons/Linkedin01Icon";
import NewTwitterIcon from "@hugeicons/core-free-icons/NewTwitterIcon";
import TiktokIcon from "@hugeicons/core-free-icons/TiktokIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import { localizedPath } from "@outlayr/shared/i18n";
import { APP_URL, SUPPORT_EMAIL } from "@outlayr/shared/urls";
import type { ReactNode } from "react";

import { ConsentSwitch } from "@/components/consent-banner";
import { LanguageSwitch } from "@/components/language-switch";
import { LocalizedLink } from "@/components/localized-link";
import type { LocalizedTo } from "@/components/localized-link";
import { LogoMark } from "@/components/logo-mark";
import { NoboriMark } from "@/components/nobori-mark";
import { ThemeSwitch } from "@/components/theme-switch";
import { useCopy, useLocale } from "@/lib/copy";
import { COMPANY, COMPANY_URL, INSTAGRAM_URL, LINKEDIN_URL, SOURCE_URL, TIKTOK_URL, X_URL } from "@/lib/site";

import "./home/close.css";
import "./home/landing.css";

const YEAR = new Date().getUTCFullYear();

const LISTINGS = [
    { href: "https://peerpush.com/p/outlayr", key: "peerPush", logo: "/listings/peerpush.webp" },
    {
        href: "https://alternativeto.net/software/outlayr/about/",
        key: "alternativeTo",
        logo: "/listings/alternativeto.webp",
    },
    { href: "https://www.producthunt.com/products/outlayr", key: "productHunt", logo: "/listings/product-hunt.webp" },
    { href: "https://sellwithboost.com", key: "sellWithBoost", logo: "/listings/sell-with-boost.webp" },
    { href: "https://launched.tools/tools/outlayr", key: "launchedTools", logo: "/listings/launched-tools.svg" },
    { href: "https://www.uneed.best/tool/outlayr", key: "uneed", logo: "/listings/uneed.webp" },
    { href: "https://todays.tools/p/outlayr", key: "todaysTools", logo: "/listings/todays-tools.svg" },
] as const;

const SOCIALS = [
    { href: INSTAGRAM_URL, icon: InstagramIcon, name: "Instagram" },
    { href: LINKEDIN_URL, icon: Linkedin01Icon, name: "LinkedIn" },
    { href: TIKTOK_URL, icon: TiktokIcon, name: "TikTok" },
    { href: X_URL, icon: NewTwitterIcon, name: "X" },
] as const;

interface FootLink {
    hash?: string;
    href?: string;
    id: string;
    label: ReactNode;
    to?: LocalizedTo;
}

function FootItem({ link }: { link: FootLink }) {
    if (link.href) {
        return <a href={link.href}>{link.label}</a>;
    }
    return (
        <LocalizedLink hash={link.hash} to={link.to ?? "/"}>
            {link.label}
        </LocalizedLink>
    );
}

function Column({ links, step, title }: { links: FootLink[]; step: number; title: ReactNode }) {
    return (
        <div className="ld-foot-col ld-r" style={{ "--i": `${step}` }}>
            <h2>{title}</h2>
            <ul>
                {links.map((link) => (
                    <li key={link.id}>
                        <FootItem link={link} />
                    </li>
                ))}
            </ul>
        </div>
    );
}

export function SiteFooter({ path }: { path: string }) {
    const { answerLinks, footer, nav } = useCopy("site");
    const { locale } = useLocale();
    const product: FootLink[] = [
        { hash: "how", id: "how", label: nav.how, to: "/" },
        { hash: "features", id: "features", label: nav.features, to: "/" },
        { id: "pricing", label: nav.pricing, to: "/pricing" },
        { href: APP_URL, id: "web-app", label: footer.webApp },
        { hash: "features", id: "watch", label: footer.watch, to: "/" },
        { href: localizedPath("/download", locale), id: "download", label: footer.download },
    ];
    const resources: FootLink[] = [
        { id: "guides", label: footer.guides, to: "/guides" },
        { id: "blog", label: footer.blog, to: "/blog" },
        { id: "tools", label: footer.tools, to: "/tools" },
        { id: "countries", label: footer.countries, to: "/countries" },
        { id: "help", label: footer.help, to: "/help" },
        { id: "faq", label: footer.faq, to: "/faq" },
    ];
    const compare: FootLink[] = [
        { href: localizedPath("/compare/ynab", locale), id: "ynab", label: answerLinks.compare.ynab },
        { href: localizedPath("/compare/monarch", locale), id: "monarch", label: answerLinks.compare.monarch },
        { href: localizedPath("/compare/copilot", locale), id: "copilot", label: answerLinks.compare.copilot },
        {
            href: localizedPath("/compare/everydollar", locale),
            id: "everydollar",
            label: answerLinks.compare.everydollar,
        },
        { href: localizedPath("/compare/spendee", locale), id: "spendee", label: answerLinks.compare.spendee },
        { id: "all", label: footer.all, to: "/compare" },
    ];
    const company: FootLink[] = [
        { id: "about", label: footer.about, to: "/about" },
        { id: "brand", label: footer.brand, to: "/brand" },
        { id: "open", label: footer.open, to: "/open" },
        { href: SOURCE_URL, id: "source", label: footer.source },
        { id: "support", label: footer.support, to: "/support" },
        { href: `mailto:${SUPPORT_EMAIL}`, id: "email", label: footer.email },
    ];
    const legal: FootLink[] = [
        { id: "privacy", label: footer.privacy, to: "/privacy" },
        { id: "terms", label: footer.terms, to: "/terms" },
        { id: "delete-account", label: footer.deleteAccount, to: "/delete-account" },
    ];

    return (
        <footer className="ld-foot print:hidden">
            <div className="ld-wrap">
                <div className="ld-foot-top" data-reveal="group">
                    <div className="ld-foot-brand ld-r">
                        <p className="ld-foot-brand-name">
                            <LogoMark className="ld-foot-brand-mark" />
                            Outlayr
                        </p>
                        <p className="ld-foot-brand-line">{footer.tagline}</p>
                        <ul className="ld-foot-social">
                            {SOCIALS.map(({ href, icon, name }) => (
                                <li key={name}>
                                    <a aria-label={name} href={href}>
                                        <HugeiconsIcon icon={icon} size={17} strokeWidth={1.8} />
                                    </a>
                                </li>
                            ))}
                        </ul>
                        <ul className="ld-foot-find">
                            {LISTINGS.map(({ href, key, logo }) => (
                                <li key={key}>
                                    <a href={href}>
                                        <img
                                            alt=""
                                            className="ld-foot-logo"
                                            height={14}
                                            loading="lazy"
                                            src={logo}
                                            width={14}
                                        />
                                        {footer.listings[key]}
                                    </a>
                                </li>
                            ))}
                        </ul>
                    </div>
                    <nav aria-label={footer.nav} className="ld-foot-cols">
                        <Column links={product} step={1} title={footer.product} />
                        <Column links={resources} step={2} title={footer.resources} />
                        <Column links={compare} step={3} title={footer.compare} />
                        <Column links={company} step={4} title={footer.company} />
                        <Column links={legal} step={5} title={footer.legal} />
                    </nav>
                </div>
                <div data-reveal="group">
                    <div className="ld-foot-bar ld-r">
                        <p className="ld-foot-copy">
                            © {YEAR} <a href={COMPANY_URL}>{COMPANY}</a> · {footer.designBy}{" "}
                            <a className="whitespace-nowrap" href="https://www.nobori.studio/">
                                <NoboriMark className="ld-foot-logo" />
                                Nobori Studio
                            </a>
                        </p>
                        <div className="ld-foot-controls">
                            <LanguageSwitch path={path} />
                            <ThemeSwitch />
                            <ConsentSwitch />
                        </div>
                    </div>
                    <p className="ld-foot-legal ld-r" style={{ "--i": "1" }}>
                        {footer.trademarks}
                    </p>
                    <p className="ld-foot-legal ld-r" style={{ "--i": "2" }}>
                        {footer.owners}
                    </p>
                    <p className="ld-foot-legal ld-r" style={{ "--i": "3" }}>
                        {footer.notAffiliated}
                    </p>
                </div>
            </div>
            <div className="ld-wrap ld-wordmark-wrap" data-reveal="group">
                <p aria-hidden="true" className="ld-wordmark ld-r">
                    outlayr
                </p>
            </div>
        </footer>
    );
}

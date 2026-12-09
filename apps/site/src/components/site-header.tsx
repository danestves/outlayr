import { APP_URL } from "@outlayr/shared/urls";

import { useIntlayer } from "@/lib/intlayer";
import { SOURCE_URL } from "@/lib/site";

import { GetAppButton } from "./get-app";
import { Icon } from "./icon";
import { LocalizedLink } from "./localized-link";
import { LogoMark } from "./logo-mark";
import { SiteMenu } from "./site-menu";
import { PoweredBy } from "./stripe-wordmark";
import { ThemeToggle } from "./theme-switch";

function useNavLinks() {
    const { footer, nav } = useIntlayer("site");
    return [
        { hash: "how", label: nav.how, to: "/" },
        { hash: "features", label: nav.features, to: "/" },
        { hash: "pricing", label: nav.pricing, to: "/" },
        { hash: undefined, label: footer.guides, to: "/guides" },
        { hash: undefined, label: footer.blog, to: "/blog" },
        { hash: undefined, label: footer.support, to: "/support" },
    ] as const;
}

export type NavLinks = ReturnType<typeof useNavLinks>;

export function SiteHeader({ path }: { path: string }) {
    const { getApp, home, nav } = useIntlayer("site");
    const { bank } = useIntlayer("horizon");
    const links = useNavLinks();

    return (
        <>
            <a
                className="fluid bg-foreground text-background fixed top-4 left-4 z-50 -translate-y-24 rounded-full px-3 py-2 text-sm font-semibold focus:translate-y-0"
                href="#main"
            >
                {nav.skip}
            </a>
            <header className="site-header print:hidden">
                <LocalizedLink className="site-strip" hash="bank" to="/">
                    <span className="site-strip-new">{bank.announce.new}</span>
                    <span>{nav.bankStrip}</span>
                    <PoweredBy className="site-strip-powered" />
                    <span aria-hidden="true">→</span>
                </LocalizedLink>
                <nav aria-label={nav.label} className="site-nav" data-site-nav>
                    <LocalizedLink aria-label={home} className="site-brand" to="/">
                        <LogoMark className="site-brand-mark" />
                        outlayr
                    </LocalizedLink>
                    <ul className="site-links">
                        {links.map((link) => (
                            <li key={link.label}>
                                <LocalizedLink
                                    aria-current={path === link.to && link.hash === undefined ? "page" : undefined}
                                    className="site-link"
                                    data-section={path === link.to ? link.hash : undefined}
                                    hash={link.hash}
                                    to={link.to}
                                >
                                    {link.label}
                                </LocalizedLink>
                            </li>
                        ))}
                    </ul>
                    <div className="site-actions">
                        <a aria-label={nav.github} className="site-icon site-wide" href={SOURCE_URL}>
                            <Icon className="text-xl" name="github-logo" />
                        </a>
                        <ThemeToggle className="site-icon" />
                        <a className="site-link site-wide px-2.5" href={`${APP_URL}/login`}>
                            {nav.signIn}
                        </a>
                        <GetAppButton
                            className="site-wide bg-foreground text-background hover:bg-foreground/90 h-[46px] px-5 text-[0.9375rem] font-medium"
                            placement="nav"
                        >
                            {getApp.title}
                        </GetAppButton>
                    </div>
                </nav>
            </header>
            <button
                aria-expanded={false}
                aria-haspopup="dialog"
                aria-label={nav.open}
                className="site-fab print:hidden"
                data-opens="site-menu"
                type="button"
            >
                <Icon className="text-2xl" name="menu" />
            </button>
            <SiteMenu links={links} />
        </>
    );
}

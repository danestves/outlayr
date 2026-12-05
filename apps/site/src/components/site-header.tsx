import { APP_URL } from "@outlayr/shared/urls";
import { useLocation } from "@tanstack/react-router";
import { getPathWithoutLocale } from "intlayer";
import { lazy, Suspense, useState } from "react";
import { useIntlayer } from "react-intlayer";

import { useScrollSpy } from "@/lib/scroll-spy";
import { SOURCE_URL } from "@/lib/site";

import { GetAppButton, GetAppDialog } from "./get-app";
import { Icon } from "./icon";
import { LocalizedLink } from "./localized-link";
import { LogoMark } from "./logo-mark";
import { PoweredBy } from "./stripe-wordmark";
import { ThemeToggle } from "./theme-switch";

const SECTIONS = ["how", "features", "pricing"] as const;

type Section = (typeof SECTIONS)[number];

const SiteMenu = lazy(async () => {
    const module = await import("./site-menu");
    return { default: module.SiteMenu };
});

const WATCHED = ["top", ...SECTIONS];

function useCurrentSection(enabled: boolean) {
    const [current, setCurrent] = useState<Section | null>(null);
    useScrollSpy(enabled ? WATCHED : [], "-45% 0px -50% 0px", (_, entries) => {
        for (const entry of entries) {
            if (entry.isIntersecting) {
                setCurrent(SECTIONS.find((section) => section === entry.target.id) ?? null);
            }
        }
    });
    return enabled ? current : null;
}

function useNavLinks() {
    const { footer, nav } = useIntlayer("site");
    return [
        { hash: "how", label: nav.how, to: "/" },
        { hash: "features", label: nav.features, to: "/" },
        { hash: "pricing", label: nav.pricing, to: "/" },
        { label: footer.guides, to: "/guides" },
        { label: footer.blog, to: "/blog" },
        { label: footer.support, to: "/support" },
    ] as const;
}

export type NavLinks = ReturnType<typeof useNavLinks>;

export function SiteHeader() {
    const { getApp, home, nav } = useIntlayer("site");
    const { bank } = useIntlayer("horizon");
    const [menu, setMenu] = useState(false);
    const [open, setOpen] = useState(false);
    const path = getPathWithoutLocale(useLocation({ select: (location) => location.pathname }));
    const isHome = path === "/";
    const current = useCurrentSection(isHome);
    const links = useNavLinks();
    const warmMenu = () => setMenu(true);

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
                <nav aria-label={nav.label.value} className="site-nav" data-site-nav>
                    <LocalizedLink aria-label={home.value} className="site-brand" to="/">
                        <LogoMark className="site-brand-mark" />
                        outlayr
                    </LocalizedLink>
                    <ul className="site-links">
                        {links.map((link) => (
                            <li key={link.label.value}>
                                <LocalizedLink
                                    activeOptions={{ exact: true, includeHash: true }}
                                    className="site-link"
                                    data-current={"hash" in link && current === link.hash ? "" : undefined}
                                    hash={"hash" in link ? link.hash : undefined}
                                    to={link.to}
                                >
                                    {link.label}
                                </LocalizedLink>
                            </li>
                        ))}
                    </ul>
                    <div className="site-actions">
                        <a aria-label={nav.github.value} className="site-icon site-wide" href={SOURCE_URL}>
                            <Icon className="text-xl" name="github-logo" />
                        </a>
                        <ThemeToggle className="site-icon" />
                        <a className="site-link site-wide px-2.5" href={`${APP_URL}/login`}>
                            {nav.signIn}
                        </a>
                        <GetAppButton
                            className="site-wide bg-foreground text-background hover:not-disabled:bg-foreground/90 h-[46px] px-5 text-[0.9375rem] font-medium"
                            placement="nav"
                        >
                            {getApp.title}
                        </GetAppButton>
                    </div>
                </nav>
            </header>
            <button
                aria-expanded={open}
                aria-haspopup="dialog"
                aria-label={nav.open.value}
                className="site-fab print:hidden"
                onClick={() => {
                    setMenu(true);
                    setOpen(true);
                }}
                onFocus={warmMenu}
                onPointerDown={warmMenu}
                onPointerEnter={warmMenu}
                type="button"
            >
                <Icon className="text-2xl" name="menu" />
            </button>
            {menu ? (
                <Suspense fallback={null}>
                    <SiteMenu links={links} onOpenChange={setOpen} open={open} />
                </Suspense>
            ) : null}
            <GetAppDialog />
        </>
    );
}

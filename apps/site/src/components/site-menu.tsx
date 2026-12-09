import { APP_URL } from "@outlayr/shared/urls";

import { useIntlayer } from "@/lib/intlayer";
import { SOURCE_URL } from "@/lib/site";

import { GetAppButton } from "./get-app";
import { Icon } from "./icon";
import { LocalizedLink } from "./localized-link";
import { LogoMark } from "./logo-mark";
import type { NavLinks } from "./site-header";

const MENU_LINK = "fluid hover:bg-foreground/5 block rounded-2xl px-3 py-3 text-3xl font-semibold tracking-tight";

export function SiteMenu({ links }: { links: NavLinks }) {
    const { getApp, nav } = useIntlayer("site");
    return (
        <dialog aria-labelledby="site-menu-title" className="modal modal-sheet site-menu" data-dialog="site-menu">
            <div className="flex items-center justify-between pl-3">
                <h2
                    className="flex items-center gap-2 text-[1.1875rem] font-semibold tracking-[-0.035em]"
                    id="site-menu-title"
                >
                    <LogoMark className="size-7" />
                    outlayr
                </h2>
                <button aria-label={nav.close} className="site-menu-close" data-close type="button">
                    <Icon name="x" />
                </button>
            </div>
            <ul className="mt-6 flex flex-col">
                {links.map((link) => (
                    <li key={link.label}>
                        <LocalizedLink className={MENU_LINK} data-close hash={link.hash} to={link.to}>
                            {link.label}
                        </LocalizedLink>
                    </li>
                ))}
                <li>
                    <a className={MENU_LINK} href={SOURCE_URL}>
                        {nav.github}
                    </a>
                </li>
                <li>
                    <a className={MENU_LINK} href={`${APP_URL}/login`}>
                        {nav.signIn}
                    </a>
                </li>
            </ul>
            <GetAppButton
                className="bg-foreground text-background hover:bg-foreground/90 mt-6 h-13 w-full text-[1.0625rem] font-medium"
                placement="menu"
            >
                {getApp.title}
            </GetAppButton>
        </dialog>
    );
}

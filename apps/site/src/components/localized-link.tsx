import { linkPrefix } from "@outlayr/shared/i18n";
import type { SiteLocale } from "@outlayr/shared/i18n";
import type { ComponentProps } from "react";

import { useLocale } from "@/lib/copy";

export type LocalizedTo = `/${string}`;

/** The href of a page in the reader's language, or in English where that language has no such page. */
export function localizedHref(path: string, locale: SiteLocale): string {
    const [pathname = "/", hash] = path.split("#");
    const prefix = linkPrefix(pathname, locale);
    const localized = prefix ? `/${prefix}${pathname === "/" ? "" : pathname}` : pathname;
    return hash === undefined ? localized : `${localized}#${hash}`;
}

export function LocalizedLink({
    children,
    hash,
    to,
    ...props
}: Omit<ComponentProps<"a">, "href"> & { hash?: string; to: LocalizedTo }) {
    const { locale } = useLocale();
    return (
        <a {...props} href={localizedHref(hash === undefined ? to : `${to}#${hash}`, locale)}>
            {children}
        </a>
    );
}

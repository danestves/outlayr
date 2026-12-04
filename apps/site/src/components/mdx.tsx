import { linkPrefix } from "@outlayr/shared/i18n";
import { Link } from "@tanstack/react-router";
import type { ComponentProps } from "react";
import { useLocale } from "react-intlayer";

// A file such as a template download is served as is, so the router must not treat it as a page.
const FILE = /\.[a-z\d]+$/iu;

export function MdxLink({ children, className, href = "" }: ComponentProps<"a">) {
    const { locale } = useLocale();
    if (!href.startsWith("/") || href.startsWith("//") || FILE.test(href)) {
        return (
            <a className={className} href={href}>
                {children}
            </a>
        );
    }
    const hashAt = href.indexOf("#");
    const path = hashAt === -1 ? href : href.slice(0, hashAt);
    const hash = hashAt === -1 ? "" : href.slice(hashAt);
    const prefix = linkPrefix(path, locale);
    return (
        <Link className={className} to={`${prefix ? `/${prefix}` : ""}${path}${hash}`}>
            {children}
        </Link>
    );
}

function MdxTable(props: ComponentProps<"table">) {
    return (
        <div>
            <table {...props} />
        </div>
    );
}

export const MDX_COMPONENTS = { a: MdxLink, table: MdxTable };

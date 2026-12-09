import { LANGUAGES } from "@outlayr/shared/i18n";
import type { ReactNode } from "react";

import { useIntlayer, useLocale } from "@/lib/intlayer";
import { legalDate } from "@/lib/site";
import type { LEGAL_DAYS } from "@/lib/site";

import { Icon } from "./icon";
import { ASIDE, COLUMNS, Page } from "./page";

type LegalSlug = keyof typeof LEGAL_DAYS;

interface Clause {
    id: string;
    title: string;
}

function Contents({ toc }: { toc: readonly Clause[] }) {
    return (
        <ol className="flex flex-col gap-0.5">
            {toc.map((entry, index) => (
                <li key={entry.id}>
                    <a
                        className="group fluid text-muted hover:text-foreground aria-[current=location]:bg-raised aria-[current=location]:text-foreground flex gap-3 rounded-2xl px-4 py-2 text-sm"
                        href={`#${entry.id}`}
                    >
                        <span className="tabular group-aria-[current=location]:text-tint w-5 shrink-0 pt-px font-mono text-xs leading-5">
                            {String(index + 1).padStart(2, "0")}
                        </span>
                        <span>{entry.title}</span>
                    </a>
                </li>
            ))}
        </ol>
    );
}

export function LegalDocument({
    children,
    intro,
    slug,
    title,
    toc,
}: {
    children?: ReactNode;
    intro: string;
    slug: LegalSlug;
    title: string;
    toc: readonly Clause[];
}) {
    const { legal } = useIntlayer("site");
    const { locale } = useLocale();
    // Policies take effect on a date; the deletion how-to only says when it was last checked.
    const dated = slug === "delete-account" ? legal.updated : legal.effective;

    return (
        <Page lead={intro} meta={dated({ date: legalDate(slug, LANGUAGES[locale].date) })} title={title}>
            <details className="group bg-surface mt-12 rounded-3xl lg:hidden print:hidden">
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 px-6 py-4 font-mono text-xs [&::-webkit-details-marker]:hidden">
                    {legal.contents}
                    <Icon className="fluid text-muted text-base group-open:rotate-90" name="caret-right" />
                </summary>
                <nav aria-label={legal.contents} className="px-2 pb-2" data-toc>
                    <Contents toc={toc} />
                </nav>
            </details>
            <div className={`${COLUMNS} mt-12 lg:mt-24 print:block`}>
                <nav
                    aria-label={legal.contents}
                    className={`${ASIDE} bg-surface max-h-[calc(100dvh-8rem)] overflow-y-auto overscroll-contain rounded-3xl p-2 motion-safe:scroll-smooth max-lg:hidden print:hidden`}
                    data-toc
                >
                    <Contents toc={toc} />
                </nav>
                <div className="legal-body min-w-0">{children}</div>
            </div>
        </Page>
    );
}

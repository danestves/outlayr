import { isPublished, localeFromParam, pageUrl } from "@outlayr/shared/i18n";
import { Link, createFileRoute } from "@tanstack/react-router";
import { getIntlayer, getPrefix } from "intlayer";
import { useIntlayer, useLocale } from "react-intlayer";

import { Page } from "@/components/page";
import { StoreBadges } from "@/components/store-badges";
import { itemList, ldJson, pageMeta } from "@/lib/seo";

const LABEL = "text-muted font-mono text-xs";

export const Route = createFileRoute("/{-$locale}/countries/")({
    component: Countries,
    loader: ({ params }) => {
        const locale = localeFromParam(params.locale);
        const { hub, pages } = getIntlayer("countries", locale);
        const items = Object.entries(pages)
            .filter(([slug]) => isPublished(`/countries/${slug}`, locale))
            .map(([slug, page]) => ({ name: page.country, url: pageUrl(`/countries/${slug}`, locale) }));
        const trail = {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
                { "@type": "ListItem", item: pageUrl("/", locale), name: "Outlayr", position: 1 },
                { "@type": "ListItem", item: pageUrl("/countries", locale), name: hub.name, position: 2 },
            ],
        };
        return {
            head: {
                meta: pageMeta(hub.meta.title, hub.meta.description, { kind: "country", locale }),
                scripts: [ldJson(itemList(items)), ldJson(trail)],
            },
        };
    },
    head: ({ loaderData }) => loaderData?.head ?? {},
});

function Countries() {
    const { hub, pages } = useIntlayer("countries");
    const { labels: answers } = useIntlayer("answers");
    const { locale } = useLocale();
    const prefix = getPrefix(locale).localePrefix;
    const rows = Object.entries(pages).filter(([slug]) => isPublished(`/countries/${slug}`, locale));
    return (
        <Page lead={hub.lead} title={hub.title}>
            <div className="mt-10 delay-300" data-reveal>
                <StoreBadges placement="intro" />
            </div>

            <div className="mt-16 overflow-x-auto" data-reveal>
                <table className="w-full min-w-[640px] border-collapse text-left">
                    <thead>
                        <tr className="border-border border-t">
                            <th className={`${LABEL} py-3 pr-6 font-normal`} scope="col">
                                {hub.columns.country}
                            </th>
                            <th className={`${LABEL} py-3 pr-6 font-normal`} scope="col">
                                {hub.columns.currencies}
                            </th>
                            <th className={`${LABEL} py-3 pr-6 font-normal`} scope="col">
                                {hub.columns.rates}
                            </th>
                            <th className={`${LABEL} py-3 font-normal`} scope="col">
                                {hub.columns.installments}
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map(([slug, page]) => (
                            <tr className="border-border border-b align-top" key={slug}>
                                <th className="py-4 pr-6 font-semibold" scope="row">
                                    <Link
                                        className="fluid hover:text-foreground underline underline-offset-4"
                                        params={{ locale: prefix, slug }}
                                        to="/{-$locale}/countries/$slug"
                                    >
                                        {page.country}
                                    </Link>
                                </th>
                                <td className="text-muted py-4 pr-6">{page.summary.currencies}</td>
                                <td className="text-muted py-4 pr-6">{page.summary.rates}</td>
                                <td className="text-muted py-4">{page.summary.installments}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            <section
                className="bg-surface mt-24 scroll-mt-24 rounded-3xl px-6 py-16 md:px-16 md:py-20"
                data-reveal
                id="get-outlayr"
            >
                <h2 className="max-w-[680px] pb-2 text-3xl font-semibold tracking-tighter md:text-5xl">
                    {answers.cta.title}
                </h2>
                <p className="text-muted mt-4 max-w-[680px] text-lg">{answers.cta.lead}</p>
                <div className="mt-8">
                    <StoreBadges placement="answer" />
                </div>
            </section>
        </Page>
    );
}

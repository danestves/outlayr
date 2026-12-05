import { isPublished, localeFromParam, pageUrl } from "@outlayr/shared/i18n";
import { createFileRoute } from "@tanstack/react-router";
import { getIntlayer } from "intlayer";
import { useIntlayer, useLocale } from "react-intlayer";

import { AnswerHub } from "@/components/answer-hub";
import { docOnlyCards, guideCard } from "@/lib/guide-docs";
import { hubTrail, itemList, ldJson, pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/{-$locale}/guides/")({
    component: Guides,
    loader: ({ params }) => {
        const locale = localeFromParam(params.locale);
        const { guides, hubs } = getIntlayer("answers", locale);
        const { pages: countries } = getIntlayer("countries", locale);
        const items = [
            ...Object.entries(guides)
                .filter(([slug]) => isPublished(`/guides/${slug}`, locale))
                .map(([slug, guide]) => ({
                    name: guideCard(slug, locale)?.title ?? guide.title,
                    url: pageUrl(`/guides/${slug}`, locale),
                })),
            ...docOnlyCards(locale, Object.keys(guides)).map((card) => ({
                name: card.title,
                url: pageUrl(`/guides/${card.slug}`, locale),
            })),
            ...Object.entries(countries)
                .filter(([slug]) => isPublished(`/countries/${slug}`, locale))
                .map(([slug, page]) => ({ name: page.title, url: pageUrl(`/countries/${slug}`, locale) })),
        ];
        return {
            head: {
                meta: pageMeta(hubs.guides.meta.title, hubs.guides.lead, { kind: "guide", locale }),
                scripts: [ldJson(itemList(items)), ldJson(hubTrail(locale, "guides"))],
            },
        };
    },
    head: ({ loaderData }) => loaderData?.head ?? {},
});

function Guides() {
    const { guides, hubs } = useIntlayer("answers");
    const { pages: countries } = useIntlayer("countries");
    const { locale } = useLocale();
    const pages = [
        ...Object.entries(guides).map(([slug, guide]) => {
            const card = guideCard(slug, locale);
            return {
                path: `/guides/${slug}`,
                slug,
                text: card?.lead ?? guide.lead,
                title: card?.title ?? guide.title,
                to: "/{-$locale}/guides/$slug" as const,
            };
        }),
        ...docOnlyCards(locale, Object.keys(guides)).map((card) => ({
            path: `/guides/${card.slug}`,
            slug: card.slug,
            text: card.lead,
            title: card.title,
            to: "/{-$locale}/guides/$slug" as const,
        })),
        ...Object.entries(countries).map(([slug, page]) => ({
            path: `/countries/${slug}`,
            slug,
            text: page.lead,
            title: page.title,
            to: "/{-$locale}/countries/$slug" as const,
        })),
    ];
    return (
        <AnswerHub
            items={pages
                .filter((page) => isPublished(page.path, locale))
                .map((page, index) => ({
                    kicker: String(index + 1).padStart(2, "0"),
                    name: page.title,
                    slug: page.slug,
                    text: page.text,
                    to: page.to,
                }))}
            lead={hubs.guides.lead}
            title={hubs.guides.title}
        />
    );
}

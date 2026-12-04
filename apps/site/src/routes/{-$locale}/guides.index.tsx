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
        const items = [
            ...Object.entries(guides)
                .filter(([slug]) => isPublished(`/guides/${slug}`, locale))
                .map(([slug, guide]) => ({ name: guideCard(slug, locale)?.title ?? guide.title, slug })),
            ...docOnlyCards(locale, Object.keys(guides)).map((card) => ({ name: card.title, slug: card.slug })),
        ].map(({ name, slug }) => ({ name, url: pageUrl(`/guides/${slug}`, locale) }));
        return {
            head: {
                meta: pageMeta(hubs.guides.meta.title, hubs.guides.lead),
                scripts: [ldJson(itemList(items)), ldJson(hubTrail(locale, "guides"))],
            },
        };
    },
    head: ({ loaderData }) => loaderData?.head ?? {},
});

function Guides() {
    const { guides, hubs } = useIntlayer("answers");
    const { locale } = useLocale();
    return (
        <AnswerHub
            items={[
                ...Object.entries(guides)
                    .filter(([slug]) => isPublished(`/guides/${slug}`, locale))
                    .map(([slug, guide]) => {
                        const card = guideCard(slug, locale);
                        return { name: card?.title ?? guide.title, slug, text: card?.lead ?? guide.lead };
                    }),
                ...docOnlyCards(locale, Object.keys(guides)).map((card) => ({
                    name: card.title,
                    slug: card.slug,
                    text: card.lead,
                })),
            ].map((item, index) => ({
                ...item,
                kicker: String(index + 1).padStart(2, "0"),
                to: "/{-$locale}/guides/$slug",
            }))}
            lead={hubs.guides.lead}
            title={hubs.guides.title}
        />
    );
}

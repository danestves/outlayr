import { isPublished, localeFromParam, pageUrl } from "@outlayr/shared/i18n";
import { createFileRoute } from "@tanstack/react-router";
import { getIntlayer } from "intlayer";
import { useIntlayer } from "react-intlayer";

import { AnswerHub } from "@/components/answer-hub";
import { hubTrail, itemList, ldJson, pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/{-$locale}/tools/")({
    component: Tools,
    loader: ({ params }) => {
        const locale = localeFromParam(params.locale);
        const { hub, pages } = getIntlayer("tools", locale);
        const items = Object.entries(pages)
            .filter(([slug]) => isPublished(`/tools/${slug}`, locale))
            .map(([slug, page]) => ({ name: page.title, url: pageUrl(`/tools/${slug}`, locale) }));
        return {
            head: {
                meta: pageMeta(hub.meta.title, hub.meta.description, { kind: "tool", locale }),
                scripts: [ldJson(itemList(items)), ldJson(hubTrail(locale, "tools"))],
            },
        };
    },
    head: ({ loaderData }) => loaderData?.head ?? {},
});

function Tools() {
    const { hub, pages } = useIntlayer("tools");
    return (
        <AnswerHub
            items={Object.entries(pages).map(([slug, page], index) => ({
                kicker: String(index + 1).padStart(2, "0"),
                name: page.title,
                slug,
                text: page.lead,
                to: "/{-$locale}/tools/$slug",
            }))}
            lead={hub.lead}
            title={hub.title}
        />
    );
}

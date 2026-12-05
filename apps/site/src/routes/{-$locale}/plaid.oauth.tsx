import { localeFromParam } from "@outlayr/shared/i18n";
import { createFileRoute } from "@tanstack/react-router";
import { getIntlayer } from "intlayer";
import { useIntlayer } from "react-intlayer";

import { Page } from "@/components/page";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/{-$locale}/plaid/oauth")({
    component: PlaidOAuth,
    head: ({ params }) => {
        const { meta } = getIntlayer("plaid-return", localeFromParam(params.locale));
        return {
            meta: [
                ...pageMeta(meta.title, meta.description, { kind: "page", locale: localeFromParam(params.locale) }),
                { content: "noindex", name: "robots" },
            ],
        };
    },
});

function PlaidOAuth() {
    const { body, title } = useIntlayer("plaid-return");
    return <Page lead={body} title={title} />;
}

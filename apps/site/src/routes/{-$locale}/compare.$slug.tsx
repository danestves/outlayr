import { LANGUAGES, isPublished, localeFromParam } from "@outlayr/shared/i18n";
import type { Locale } from "@outlayr/shared/i18n";
import { createFileRoute, notFound, rootRouteId } from "@tanstack/react-router";
import { getIntlayer } from "intlayer";
import { useIntlayer, useLocale } from "react-intlayer";

import { Article, CompareTable, DELAYS, FactList, Linked, Questions } from "@/components/answers/article";
import { Icon } from "@/components/icon";
import { hasKey } from "@/lib/has-key";
import { FOUNDER_ID, answerTrail, faqPage, ldJson, pageMeta, webPage } from "@/lib/seo";
import { EXPORTS_CHECKED, compareUpdated, longDate, revised, rivalChecked } from "@/lib/site";
import type { PageRef } from "@/lib/site";

// A line that points at a guide written for one market, so it exists in that language only.
const CROSSLINKS = new Map<string, Partial<Record<Locale, { href: PageRef; text: string }>>>([
    [
        "fintonic",
        {
            es: {
                href: "/guides/fintonic-alternatives",
                text: "¿Buscas más opciones? Mira las [alternativas a Fintonic](/guides/fintonic-alternatives), con y sin conectar el banco.",
            },
        },
    ],
]);

export const Route = createFileRoute("/{-$locale}/compare/$slug")({
    component: Compare,
    loader: ({ params }) => {
        const { slug } = params;
        if (!hasKey(getIntlayer("answers").compare, slug)) {
            throw notFound({ routeId: rootRouteId });
        }
        const locale = localeFromParam(params.locale);
        const rival = getIntlayer("answers", locale).compare[slug];
        const head = {
            meta: pageMeta(rival.meta.title, rival.meta.description, { kind: "compare", locale }),
            scripts: [
                ldJson(faqPage(rival.faq, LANGUAGES[locale].lang)),
                ldJson(answerTrail(locale, "compare", slug, rival.title)),
                ldJson(
                    webPage(locale, `/compare/${slug}`, {
                        author: { "@id": FOUNDER_ID },
                        dateModified: revised(`/compare/${slug}`, locale, compareUpdated(slug))
                            .toISOString()
                            .slice(0, 10),
                        description: rival.meta.description,
                        name: rival.title,
                    })
                ),
            ],
        };
        return { head, slug };
    },
    head: ({ loaderData }) => loaderData?.head ?? {},
});

function Compare() {
    const { slug } = Route.useLoaderData();
    const { compare, labels } = useIntlayer("answers");
    const { locale } = useLocale();
    const page = compare[slug];
    const checked = revised(`/compare/${slug}`, locale, rivalChecked(slug));
    const exportsChecked = revised(`/compare/${slug}`, locale, EXPORTS_CHECKED);
    const crosslink = CROSSLINKS.get(slug)?.[locale];
    const sides = [
        { items: page.fit.outlayr, name: "Outlayr", tone: "text-tint" },
        { items: page.fit.rival, name: page.rival.value, tone: "text-muted" },
    ];
    return (
        <Article
            dated={{ day: checked, label: "checkedOn" }}
            hub="/compare"
            intro={
                <>
                    <p className="mt-4 max-w-[680px] text-lg delay-200 md:text-xl" data-reveal>
                        {page.verdict}
                    </p>
                    {crosslink && isPublished(crosslink.href, locale) ? (
                        <p className="text-muted mt-4 max-w-[680px] delay-200" data-reveal>
                            <Linked text={crosslink.text} />
                        </p>
                    ) : null}
                </>
            }
            lead={page.lead}
            related={page.related}
            sections={[
                {
                    body: (
                        <>
                            <CompareTable
                                columns={[
                                    { id: "outlayr", name: "Outlayr" },
                                    { id: "rival", muted: true, name: page.rival },
                                ]}
                                corner={labels.feature.value}
                                rows={[
                                    {
                                        cells: [page.bestFor.outlayr.value, page.bestFor.rival.value],
                                        id: "best-for",
                                        label: labels.bestFor,
                                        strong: true,
                                    },
                                    ...page.rows.map((row) => ({
                                        cells: [row.outlayr.value, row.rival.value],
                                        id: row.label.value,
                                        label: row.label,
                                    })),
                                ]}
                            />
                            <p className="text-muted mt-4 text-sm">
                                {labels.source({ name: page.rival.value })}{" "}
                                <a
                                    className="fluid text-foreground decoration-border hover:decoration-tint underline underline-offset-4"
                                    href={page.source.value}
                                >
                                    {page.site}
                                </a>
                                {labels.checked({ date: longDate(checked, LANGUAGES[locale].date) })}
                            </p>
                        </>
                    ),
                    id: "side-by-side",
                    title: labels.sideBySide({ name: page.rival.value }),
                },
                {
                    body: (
                        <div className="mt-8 grid gap-4 md:grid-cols-2">
                            {sides.map((side, index) => (
                                <div
                                    className={`bg-surface rounded-3xl p-6 md:p-8 ${DELAYS[index]}`}
                                    data-reveal
                                    key={side.name}
                                >
                                    <h3 className="text-xl font-semibold tracking-tight">
                                        {labels.fitHeading({ name: side.name })}
                                    </h3>
                                    <ul className="mt-6 flex flex-col gap-3">
                                        {side.items.map((item) => (
                                            <li className="flex gap-3" key={item.value}>
                                                <Icon className={`mt-1 shrink-0 ${side.tone}`} name="check" />
                                                {item}
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            ))}
                        </div>
                    ),
                    id: "fit",
                    title: labels.fit,
                },
                {
                    body: (
                        <>
                            <FactList facts={page.moving} />
                            <p className="text-muted mt-4 text-sm">
                                {labels.exportsChecked({ date: longDate(exportsChecked, LANGUAGES[locale].date) })}
                            </p>
                        </>
                    ),
                    id: "moving",
                    title: labels.movingFrom({ name: page.rival.value }),
                },
                {
                    body: <Questions items={page.faq} />,
                    id: "questions",
                    title: labels.questions,
                },
            ]}
            title={page.title}
        />
    );
}

import { MDXContent } from "@content-collections/mdx/react";
import { LANGUAGES, isPublished, localeFromParam, pageUrl } from "@outlayr/shared/i18n";
import type { Locale } from "@outlayr/shared/i18n";
import { Link, createFileRoute, notFound, rootRouteId } from "@tanstack/react-router";
import { getIntlayer, getPrefix } from "intlayer";
import type { ReactNode } from "react";
import { useIntlayer, useLocale } from "react-intlayer";

import {
    Article,
    CompareTable,
    DELAYS,
    FactList,
    Figures,
    Linked,
    Prose,
    Questions,
    Source,
    Takeaways,
} from "@/components/answers/article";
import type { ArticleSection } from "@/components/answers/article";
import { CanadaPlate, CasheaPlate, CouplesPlate } from "@/components/answers/guide-plates";
import { SayPanel, ScanPanel } from "@/components/demo/capture-panels";
import { screenSources } from "@/components/home/media";
import { CastContext, Replica, loadReplicas } from "@/components/home/replica";
import { Icon } from "@/components/icon";
import { MDX_COMPONENTS } from "@/components/mdx";
import { getPlateCast } from "@/lib/demo-cast";
import { getGuideDoc, guideCard } from "@/lib/guide-docs";
import { hasKey } from "@/lib/has-key";
import { answerTrail, article, branded, faqPage, itemList, ldJson, pageMeta, webPage } from "@/lib/seo";
import { GUIDES_PUBLISHED, guideUpdated, listChecked, longDate, revised } from "@/lib/site";

type GuideSlug = keyof ReturnType<typeof getIntlayer<"answers">>["guides"];
type GuideDoc = NonNullable<Awaited<ReturnType<typeof getGuideDoc>>>;

const PLATES = {
    "ai-expense-tracker": "say",
    "apple-pay-expense-tracker": "log",
    "best-budget-apps": null,
    "best-budget-apps-canada": "canada",
    "best-budget-apps-france": null,
    "best-expense-tracker-apps": null,
    "best-expense-tracker-apps-brazil": null,
    "best-expense-tracker-apps-latin-america": null,
    "best-open-source-expense-tracker-apps": null,
    "best-subscription-tracker-apps": null,
    "best-multi-currency-budget-apps": null,
    "how-much-do-budget-apps-cost": null,
    "budget-app-without-bank-account": null,
    "budget-app-for-couples": "couples",
    "budget-planner": "04",
    "budget-categories": "04",
    "50-30-20-rule": "04",
    "what-is-rocket-money": null,
    "expense-tracker-template": null,
    "how-to-pay-cashea": "cashea",
    "how-to-track-expenses": null,
    "mint-alternative": null,
    "multi-currency-expense-tracker": "accounts",
    "receipt-scanner": "scan",
    "subscription-tracker": "10",
    "how-to-cancel-a-subscription": null,
    "cancel-google-play-subscription": null,
    "cancel-app-store-subscription": null,
    "cancel-chatgpt-subscription": null,
    "track-money-sent-home": null,
    "voice-expense-tracker": "say",
    "ynab-alternatives": null,
} as const satisfies Record<GuideSlug, string | null>;

const REPLICA_PLATES = { accounts: true, log: true } as const;

const PANELS = {
    canada: () => <CanadaPlate />,
    cashea: () => <CasheaPlate />,
    couples: () => <CouplesPlate />,
    say: () => <SayPanel frame={5} />,
    scan: () => <ScanPanel frame={5} />,
} as const;

function replicaPlate(slug: GuideSlug) {
    const plate = PLATES[slug];
    return plate !== null && hasKey(REPLICA_PLATES, plate) ? plate : null;
}

function plateImage(slug: GuideSlug, locale: Locale) {
    const plate = PLATES[slug];
    if (plate === null || hasKey(PANELS, plate) || hasKey(REPLICA_PLATES, plate)) {
        return null;
    }
    return screenSources(plate, locale);
}

const LABEL = "text-muted font-mono text-xs";

export const Route = createFileRoute("/{-$locale}/guides/$slug")({
    beforeLoad: ({ params }) => {
        if (hasKey(PLATES, params.slug) && replicaPlate(params.slug) !== null) {
            return loadReplicas();
        }
    },
    component: Guide,
    loader: async ({ params }) => {
        const { slug } = params;
        const locale = localeFromParam(params.locale);
        if (guideCard(slug, locale)) {
            const doc = await getGuideDoc({ data: { locale, slug } });
            if (!doc) {
                throw notFound({ routeId: rootRouteId });
            }
            return { cast: null, doc, head: docHead(doc, slug, locale), slug };
        }
        if (!hasKey(getIntlayer("answers").guides, slug)) {
            throw notFound({ routeId: rootRouteId });
        }
        const guide = getIntlayer("answers", locale).guides[slug];
        const path = `/guides/${slug}`;
        const url = pageUrl(path, locale);
        const updated = revised(path, locale, guideUpdated(slug));
        const plate = plateImage(slug, locale);
        const cast = replicaPlate(slug) ? await getPlateCast({ data: locale }) : null;
        const head = {
            links: plate
                ? [
                      {
                          as: "image",
                          fetchPriority: "high",
                          href: plate.src,
                          media: "(prefers-color-scheme: light)",
                          rel: "preload",
                          type: "image/webp",
                      },
                      {
                          as: "image",
                          fetchPriority: "high",
                          href: plate.dark,
                          media: "(prefers-color-scheme: dark)",
                          rel: "preload",
                          type: "image/webp",
                      },
                  ]
                : [],
            meta: pageMeta(guide.meta.title, guide.meta.description, { kind: "guide", locale }),
            scripts: [
                ldJson(
                    article(locale, path, {
                        dateModified: updated,
                        datePublished: GUIDES_PUBLISHED[slug],
                        description: guide.meta.description,
                        headline: guide.title,
                    })
                ),
                ldJson(faqPage(guide.faq, LANGUAGES[locale].lang)),
                ldJson(answerTrail(locale, "guides", slug, guide.title)),
                ...("apps" in guide
                    ? [
                          ldJson({
                              ...itemList(guide.apps.map((app) => ({ name: app.name, url: `${url}#${app.slug}` }))),
                              "@id": `${url}#list`,
                          }),
                          ldJson(
                              webPage(locale, path, {
                                  "@id": url,
                                  dateModified: updated.toISOString().slice(0, 10),
                                  mainEntity: { "@id": `${url}#list` },
                                  name: guide.meta.title,
                              })
                          ),
                      ]
                    : []),
            ],
        };
        return { cast, doc: null, head, slug };
    },
    head: ({ loaderData }) => loaderData?.head ?? {},
});

function docHead(doc: GuideDoc, slug: string, locale: Locale) {
    const path = `/guides/${slug}`;
    return {
        links: [],
        meta: pageMeta(doc.metaTitle ?? branded(doc.title), doc.description, { kind: "guide", locale }),
        scripts: [
            ldJson(
                article(locale, path, {
                    dateModified: new Date(`${doc.updated}T00:00:00Z`),
                    datePublished: new Date(`${doc.date}T00:00:00Z`),
                    description: doc.description,
                    headline: doc.title,
                })
            ),
            ...(doc.faq.length > 0 ? [ldJson(faqPage(doc.faq, LANGUAGES[locale].lang))] : []),
            ldJson(answerTrail(locale, "guides", slug, doc.title)),
        ],
    };
}

function ReplicaPlate({ plate }: { plate: keyof typeof REPLICA_PLATES }) {
    return (
        <figure className="bg-surface mx-auto w-full max-w-sm rounded-3xl p-2 lg:max-w-xs">
            <div className="aspect-2/3 overflow-hidden rounded-2xl lg:aspect-auto">
                <Replica>
                    {(replicas, locale) =>
                        plate === "accounts" ? (
                            <>
                                <replicas.AccountsScreen className="light-only" fit locale={locale} theme="light" />
                                <replicas.AccountsScreen className="dark-only" fit locale={locale} theme="dark" />
                            </>
                        ) : (
                            <>
                                <replicas.LogScreen className="light-only" fit locale={locale} theme="light" />
                                <replicas.LogScreen className="dark-only" fit locale={locale} theme="dark" />
                            </>
                        )
                    }
                </Replica>
            </div>
        </figure>
    );
}

function GuidePlate({ alt, locale, plate }: { alt: string; locale: Locale; plate: string }) {
    if (!hasKey(PANELS, plate)) {
        const { dark, src } = screenSources(plate, locale);
        return (
            <figure className="bg-surface mx-auto w-full max-w-sm rounded-3xl p-2 lg:max-w-xs">
                <div className="aspect-4/5 overflow-hidden rounded-2xl lg:aspect-auto">
                    <img
                        alt={alt}
                        className="light-only size-full object-cover object-top lg:h-auto"
                        decoding="async"
                        fetchPriority="low"
                        height={1912}
                        src={src}
                        width={880}
                    />
                    <img
                        alt={alt}
                        className="dark-only size-full object-cover object-top lg:h-auto"
                        decoding="async"
                        fetchPriority="low"
                        height={1912}
                        src={dark}
                        width={880}
                    />
                </div>
            </figure>
        );
    }
    return (
        <figure className="bg-surface mx-auto w-full max-w-sm rounded-3xl p-2">
            <figcaption className="sr-only">{alt}</figcaption>
            <div aria-hidden="true" className="bg-raised rounded-2xl px-6 pb-6">
                {PANELS[plate]()}
            </div>
        </figure>
    );
}

function Downloads({ files }: { files: readonly { href: { value: string }; label: ReactNode }[] }) {
    return (
        <div className="flex flex-wrap gap-3">
            {files.map((file, index) => (
                <a
                    className={`fluid inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold hover:-translate-y-0.5 active:translate-y-px ${index === 0 ? "bg-foreground text-background" : "bg-surface hover:bg-foreground/5"}`}
                    download
                    href={file.href.value}
                    key={file.href.value}
                >
                    <Icon className="text-base" name="download-simple" />
                    {file.label}
                </a>
            ))}
        </div>
    );
}

function Mdx({ code }: { code: string }) {
    return (
        <div className="post-body mt-8">
            <MDXContent code={code} components={MDX_COMPONENTS} />
        </div>
    );
}

// A guide written as one document: new market guides, and languages whose refresh outgrew the dictionary's fields.
function DocGuide({ doc, slug }: { doc: GuideDoc; slug: string }) {
    const { guides, labels } = useIntlayer("answers");
    const guide = hasKey(guides, slug) ? guides[slug] : null;
    const sections: ArticleSection[] = [
        ...doc.sections.map((section) => ({ body: <Mdx code={section.mdx} />, id: section.id, title: section.title })),
        { body: <Questions items={doc.faq} />, id: "questions", title: labels.questions },
    ];
    return (
        <Article
            actions={guide && "downloads" in guide ? <Downloads files={guide.downloads} /> : null}
            dated={{ day: new Date(`${doc.updated}T00:00:00Z`), label: "updatedOn" }}
            hub="/guides"
            lead={doc.lead}
            related={guide?.related ?? []}
            sections={sections}
            title={doc.title}
        >
            {doc.intro ? <Mdx code={doc.intro} /> : null}
        </Article>
    );
}

interface CellFact {
    label: { value: string };
    short?: { value: string };
    text: { value: string };
}

function cellText(facts: readonly CellFact[], label: string): string {
    const fact = facts.find((item) => item.label.value === label);
    return (fact?.short ?? fact?.text)?.value ?? "";
}

function Guide() {
    const data = Route.useLoaderData();
    return data.doc ? <DocGuide doc={data.doc} slug={data.slug} /> : <FieldGuide cast={data.cast} slug={data.slug} />;
}

function FieldGuide({ cast, slug }: { cast: Awaited<ReturnType<typeof getPlateCast>> | null; slug: GuideSlug }) {
    const { compare, guides, labels } = useIntlayer("answers");
    const { locale } = useLocale();
    const guide = guides[slug];
    const plate = PLATES[slug];
    const replica = replicaPlate(slug);
    const sections: ArticleSection[] = [];
    if ("picked" in guide) {
        sections.push({
            body: <Prose paragraphs={guide.picked} />,
            id: "how-we-picked",
            title: labels.picked,
        });
    }
    if ("apps" in guide) {
        for (const app of guide.apps) {
            sections.push({
                body: (
                    <>
                        <p className="text-muted mt-4 max-w-2xl text-lg delay-100" data-reveal>
                            {app.summary}
                        </p>
                        <FactList facts={app.facts} />
                        {hasKey(compare, app.slug.value) && isPublished(`/compare/${app.slug.value}`, locale) ? (
                            <Link
                                className="fluid bg-surface hover:bg-foreground/5 group mt-6 inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold"
                                params={{ locale: getPrefix(locale).localePrefix, slug: app.slug.value }}
                                to="/{-$locale}/compare/$slug"
                            >
                                {compare[app.slug.value].title}
                                <Icon className="fluid text-muted group-hover:translate-x-0.5" name="arrow-right" />
                            </Link>
                        ) : null}
                    </>
                ),
                id: app.slug.value,
                title: app.name,
            });
        }
    }
    if ("steps" in guide) {
        sections.push({
            body: (
                <ol className="mt-8 flex flex-col gap-4">
                    {guide.steps.map((step, index) => (
                        <li
                            className={`bg-surface flex gap-6 rounded-3xl p-6 md:gap-8 md:p-8 ${DELAYS[index]}`}
                            data-reveal
                            key={step.title.value}
                        >
                            <span aria-hidden="true" className="text-tint w-6 shrink-0 pt-1 font-mono text-sm">
                                {String(index + 1).padStart(2, "0")}
                            </span>
                            <div>
                                <h3 className="text-xl font-semibold tracking-tight">{step.title}</h3>
                                <p className="text-muted mt-2 max-w-xl">
                                    <Linked text={step.text.value} />
                                </p>
                            </div>
                        </li>
                    ))}
                </ol>
            ),
            id: "steps",
            title: labels.steps,
        });
    }
    for (const section of "more" in guide ? guide.more : []) {
        sections.push({
            body: (
                <>
                    <Prose paragraphs={section.body} />
                    {"sources" in section ? (
                        <p className="mt-4">
                            {section.sources.map((source) => (
                                <Source href={source.value} key={source.value} />
                            ))}
                        </p>
                    ) : null}
                </>
            ),
            id: section.id.value,
            title: section.title,
        });
    }
    if ("reading" in guide) {
        sections.push({
            body: (
                <p className="text-muted mt-8 max-w-2xl text-lg" data-reveal>
                    {guide.reading.before}
                    <a
                        className="fluid text-foreground decoration-border hover:decoration-tint underline underline-offset-4"
                        href={guide.reading.href.value}
                        rel="sponsored nofollow noopener"
                    >
                        {guide.reading.link}
                    </a>{" "}
                    <span className="text-muted font-mono text-xs whitespace-nowrap">{guide.reading.label}</span>
                    {guide.reading.after}
                </p>
            ),
            id: "further-reading",
            title: guide.reading.title,
        });
    }
    sections.push({
        body: <Questions items={guide.faq} />,
        id: "questions",
        title: labels.questions,
    });
    const downloads: ReactNode = "downloads" in guide ? <Downloads files={guide.downloads} /> : null;
    const table: ReactNode =
        "table" in guide ? (
            <>
                <CompareTable
                    columns={guide.table.columns.map((column) => ({ id: column.value, name: column }))}
                    corner={guide.table.corner.value}
                    rows={guide.table.rows.map((row) => ({
                        cells: row.cells.map((cell) => cell.value),
                        id: row.label.value,
                        label: row.label,
                    }))}
                />
                <p className="text-muted mt-4 text-sm">{guide.table.caption}</p>
            </>
        ) : null;
    let aside: ReactNode = null;
    if (replica !== null && cast !== null) {
        aside = (
            <CastContext value={cast}>
                <ReplicaPlate key={replica} plate={replica} />
            </CastContext>
        );
    } else if (plate !== null && "plateAlt" in guide) {
        aside = <GuidePlate alt={guide.plateAlt.value} locale={locale} plate={plate} />;
    }
    return (
        <Article
            actions={downloads}
            aside={aside}
            dated={{ day: revised(`/guides/${slug}`, locale, guideUpdated(slug)), label: "updatedOn" }}
            hub="/guides"
            intro={"takeaways" in guide ? <Takeaways items={guide.takeaways} /> : null}
            lead={guide.lead}
            related={guide.related}
            sections={sections}
            title={guide.title}
        >
            {"apps" in guide ? (
                <>
                    {"columns" in guide ? (
                        <CompareTable
                            columns={guide.columns.map((column) => ({ id: column.value, name: column }))}
                            corner={labels.summary.app.value}
                            rows={guide.apps.map((app) => ({
                                cells: guide.columns.map((column) => cellText(app.facts, column.value)),
                                id: app.slug.value,
                                label: app.name,
                            }))}
                        />
                    ) : (
                        <CompareTable
                            columns={[
                                { id: "best-if", name: labels.summary.bestIf },
                                { id: "price", name: labels.summary.price },
                                { id: "platforms", name: labels.summary.platforms },
                            ]}
                            corner={labels.summary.app.value}
                            rows={guide.apps.map((app) => ({
                                cells: [
                                    cellText(guide.facts, app.name.value),
                                    cellText(app.facts, labels.summary.price.value),
                                    cellText(app.facts, labels.summary.platforms.value),
                                ],
                                id: app.slug.value,
                                label: app.name,
                            }))}
                        />
                    )}
                    <p className="text-muted mt-4 text-sm">
                        {guide.sources}
                        {labels.checked({ date: longDate(listChecked(slug), LANGUAGES[locale].date) })}
                    </p>
                </>
            ) : (
                <>
                    {table}
                    <dl
                        className={`bg-surface grid gap-x-8 gap-y-6 rounded-3xl p-6 sm:grid-cols-2 md:p-8 ${table ? "mt-16" : ""}`}
                        data-reveal
                    >
                        {guide.facts.map((fact) => (
                            <div key={fact.label.value}>
                                <dt className={LABEL}>{fact.label}</dt>
                                <dd className="mt-2">
                                    <Figures text={fact.text.value} />
                                    {"source" in fact ? <Source href={fact.source.value} /> : null}
                                </dd>
                            </div>
                        ))}
                    </dl>
                </>
            )}
        </Article>
    );
}

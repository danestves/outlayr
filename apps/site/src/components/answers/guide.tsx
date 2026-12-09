import { LANGUAGES } from "@outlayr/shared/i18n";
import type { CollectionEntry } from "astro:content";

import type { AnswerItem } from "@/components/answer-hub";
import type { DemoCast } from "@/components/app-ui/cast";
import { Icon } from "@/components/icon";
import { LocalizedLink } from "@/components/localized-link";
import type { AnswerPage } from "@/lib/answers";
import { useIntlayer, useLocale } from "@/lib/intlayer";
import type { ScreenImage, Screens } from "@/lib/screens";
import { listChecked, longDate } from "@/lib/site";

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
} from "./article";
import type { ArticleSection } from "./article";
import { guidePlate } from "./plates";

const LABEL = "text-muted font-mono text-xs";

function Downloads({ files }: { files: readonly { href: string; label: string }[] }) {
    return (
        <div className="flex flex-wrap gap-3">
            {files.map((file, index) => (
                <a
                    className={`fluid inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold hover:-translate-y-0.5 active:translate-y-px ${index === 0 ? "bg-foreground text-background" : "bg-surface hover:bg-foreground/5"}`}
                    download
                    href={file.href}
                    key={file.href}
                >
                    <Icon className="text-base" name="download-simple" />
                    {file.label}
                </a>
            ))}
        </div>
    );
}

function Html({ html }: { html: string }) {
    // oxlint-disable-next-line react/no-danger -- the HTML Astro rendered from our own MDX
    return <div className="post-body mt-8" dangerouslySetInnerHTML={{ __html: html }} />;
}

export function DocGuide({
    cards,
    doc,
    intro,
    sections,
    updated,
}: {
    cards: readonly AnswerItem[];
    doc: CollectionEntry<"guideDocs">["data"];
    intro: string;
    sections: readonly { html: string; id: string; title: string }[];
    updated: Date;
}) {
    const { labels } = useIntlayer("answers");
    return (
        <Article
            actions={doc.downloads ? <Downloads files={doc.downloads} /> : null}
            cards={cards}
            dated={{ day: updated, label: "updatedOn" }}
            hub="/guides"
            lead={doc.lead}
            sections={[
                ...sections.map(({ html, id, title }) => ({
                    body: <Html html={html} />,
                    id,
                    // oxlint-disable-next-line react/no-danger -- the HTML Astro rendered from our own MDX
                    title: <span dangerouslySetInnerHTML={{ __html: title }} />,
                })),
                { body: <Questions items={doc.faq} />, id: "questions", title: labels.questions },
            ]}
            title={doc.title}
        >
            {intro ? <Html html={intro} /> : null}
        </Article>
    );
}

interface CellFact {
    label: string;
    short?: string | undefined;
    text: string;
}

function cellText(facts: readonly CellFact[], label: string): string {
    const fact = facts.find((item) => item.label === label);
    return fact?.short ?? fact?.text ?? "";
}

export function Guide({
    cards,
    cast,
    compared,
    guide,
    screens,
    updated,
}: {
    cards: readonly AnswerItem[];
    cast: DemoCast;
    /** Titles of the comparison pages, by slug. */
    compared: ReadonlyMap<string, string>;
    guide: AnswerPage<"guides">;
    screens: Screens<ScreenImage> | null;
    updated: Date;
}) {
    const { labels } = useIntlayer("answers");
    const { locale } = useLocale();
    const { apps, columns, downloads, picked, reading, slug, steps, table, takeaways } = guide;
    const sections: ArticleSection[] = [];
    if (picked) {
        sections.push({
            body: <Prose paragraphs={picked} />,
            id: "how-we-picked",
            title: labels.picked,
        });
    }
    for (const app of apps ?? []) {
        sections.push({
            body: (
                <>
                    <p className="text-muted mt-4 max-w-2xl text-lg delay-100" data-reveal>
                        {app.summary}
                    </p>
                    <FactList facts={app.facts} />
                    {compared.has(app.slug) ? (
                        <LocalizedLink
                            className="fluid bg-surface hover:bg-foreground/5 group mt-6 inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold"
                            to={`/compare/${app.slug}`}
                        >
                            {compared.get(app.slug)}
                            <Icon className="fluid text-muted group-hover:translate-x-0.5" name="arrow-right" />
                        </LocalizedLink>
                    ) : null}
                </>
            ),
            id: app.slug,
            title: app.name,
        });
    }
    if (steps) {
        sections.push({
            body: (
                <ol className="mt-8 flex flex-col gap-4">
                    {steps.map((step, index) => (
                        <li
                            className={`bg-surface flex gap-6 rounded-3xl p-6 md:gap-8 md:p-8 ${DELAYS[index]}`}
                            data-reveal
                            key={step.title}
                        >
                            <span aria-hidden="true" className="text-tint w-6 shrink-0 pt-1 font-mono text-sm">
                                {String(index + 1).padStart(2, "0")}
                            </span>
                            <div>
                                <h3 className="text-xl font-semibold tracking-tight">{step.title}</h3>
                                <p className="text-muted mt-2 max-w-xl">
                                    <Linked text={step.text} />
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
    for (const section of guide.more) {
        sections.push({
            body: (
                <>
                    <Prose paragraphs={section.body} />
                    {section.sources ? (
                        <p className="mt-4">
                            {section.sources.map((source) => (
                                <Source href={source} key={source} />
                            ))}
                        </p>
                    ) : null}
                </>
            ),
            id: section.id,
            title: section.title,
        });
    }
    if (reading) {
        sections.push({
            body: (
                <p className="text-muted mt-8 max-w-2xl text-lg" data-reveal>
                    {reading.before}
                    <a
                        className="fluid text-foreground decoration-border hover:decoration-tint underline underline-offset-4"
                        href={reading.href}
                        rel="sponsored nofollow noopener"
                    >
                        {reading.link}
                    </a>{" "}
                    <span className="text-muted font-mono text-xs whitespace-nowrap">{reading.label}</span>
                    {reading.after}
                </p>
            ),
            id: "further-reading",
            title: reading.title,
        });
    }
    sections.push({
        body: <Questions items={guide.faq} />,
        id: "questions",
        title: labels.questions,
    });
    const comparison = table ? (
        <>
            <CompareTable
                columns={table.columns.map((column) => ({ id: column, name: column }))}
                corner={table.corner}
                rows={table.rows.map((row) => ({
                    cells: row.cells.map((cell) => cell),
                    id: row.label,
                    label: row.label,
                }))}
            />
            <p className="text-muted mt-4 text-sm">{table.caption}</p>
        </>
    ) : null;
    return (
        <Article
            actions={downloads ? <Downloads files={downloads} /> : null}
            aside={guidePlate({ alt: guide.plateAlt, cast, screens, slug })}
            cards={cards}
            dated={{ day: updated, label: "updatedOn" }}
            hub="/guides"
            intro={takeaways ? <Takeaways items={takeaways} /> : null}
            lead={guide.lead}
            sections={sections}
            title={guide.title}
        >
            {apps ? (
                <>
                    {columns ? (
                        <CompareTable
                            columns={columns.map((column) => ({ id: column, name: column }))}
                            corner={labels.summary.app}
                            rows={apps.map((app) => ({
                                cells: columns.map((column) => cellText(app.facts, column)),
                                id: app.slug,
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
                            corner={labels.summary.app}
                            rows={apps.map((app) => ({
                                cells: [
                                    cellText(guide.facts, app.name),
                                    cellText(app.facts, labels.summary.price),
                                    cellText(app.facts, labels.summary.platforms),
                                ],
                                id: app.slug,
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
                    {comparison}
                    <dl
                        className={`bg-surface grid gap-x-8 gap-y-6 rounded-3xl p-6 sm:grid-cols-2 md:p-8 ${table ? "mt-16" : ""}`}
                        data-reveal
                    >
                        {guide.facts.map((fact) => (
                            <div key={fact.label}>
                                <dt className={LABEL}>{fact.label}</dt>
                                <dd className="mt-2">
                                    <Figures text={fact.text} />
                                    {fact.source ? <Source href={fact.source} /> : null}
                                </dd>
                            </div>
                        ))}
                    </dl>
                </>
            )}
        </Article>
    );
}

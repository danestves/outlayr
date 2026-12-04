import { LANGUAGES, localeFromParam, pageUrl } from "@outlayr/shared/i18n";
import type { Locale } from "@outlayr/shared/i18n";
import { Link, createFileRoute, notFound, rootRouteId } from "@tanstack/react-router";
import { getIntlayer, getPrefix } from "intlayer";
import { useIntlayer, useLocale } from "react-intlayer";

import { Questions, usePageLinks } from "@/components/answers/article";
import { demoCast } from "@/components/app-ui/cast";
import { CastContext, Replica, loadReplicas } from "@/components/home/replica";
import { Icon } from "@/components/icon";
import { LocalizedLink } from "@/components/localized-link";
import { StoreBadges } from "@/components/store-badges";
import { getRates } from "@/lib/get-rates";
import { hasKey } from "@/lib/has-key";
import { CONTAINER } from "@/lib/layout";
import { scanMotion } from "@/lib/motion";
import { formatRatePrice, formatRateWhen, rateLocales } from "@/lib/rates";
import type { Rate, RateSlug } from "@/lib/rates";
import { faqPage, ldJson, pageMeta } from "@/lib/seo";

const RATE_SLUG = "dolar-bcv-hoy" satisfies RateSlug;
const RATE_KINDS = ["bcv", "bcvEur", "paralelo"] as const;
const REPLICAS = { "two-currencies": "accounts", rates: "sentence" } as const;

const LABEL = "text-muted font-mono text-xs";
const H2 = "text-2xl font-semibold tracking-tight md:text-3xl";
const LINK = "fluid hover:text-foreground underline underline-offset-4";

export const Route = createFileRoute("/{-$locale}/countries/$slug")({
    beforeLoad: () => loadReplicas(),
    component: Country,
    loader: async ({ params }) => {
        const { slug } = params;
        if (!hasKey(getIntlayer("countries").pages, slug)) {
            throw notFound({ routeId: rootRouteId });
        }
        const locale = localeFromParam(params.locale);
        const page = getIntlayer("countries", locale).pages[slug];
        const { country } = getIntlayer("countries", locale);
        const rates = await getRates({ data: RATE_SLUG });
        const url = pageUrl(`/countries/${slug}`, locale);
        const head = {
            meta: pageMeta(page.meta.title, page.meta.description),
            scripts: [
                ldJson({
                    "@context": "https://schema.org",
                    "@type": "BreadcrumbList",
                    itemListElement: [
                        { "@type": "ListItem", item: pageUrl("/", locale), name: "Outlayr", position: 1 },
                        { "@type": "ListItem", item: url, name: country, position: 2 },
                    ],
                }),
                ldJson(faqPage(page.faq, LANGUAGES[locale].lang)),
            ],
        };
        return { head, rates, slug };
    },
    head: ({ loaderData }) => loaderData?.head ?? {},
});

function rateRows(rates: readonly Rate[] | null, locale: Locale) {
    if (!rates) {
        return [];
    }
    const { dateLang, lang } = rateLocales(locale, RATE_SLUG);
    return RATE_KINDS.flatMap((kind) => {
        const rate = rates.find((entry) => entry.kind === kind);
        return rate
            ? [
                  {
                      kind,
                      value: formatRatePrice(RATE_SLUG, rate.rate, lang),
                      when: formatRateWhen(RATE_SLUG, rate, dateLang),
                  },
              ]
            : [];
    });
}

function Trail({ country }: { country: string }) {
    return (
        <p className={`${LABEL} flex items-center gap-2`}>
            <LocalizedLink className="fluid hover:text-foreground" to="/">
                Outlayr
            </LocalizedLink>
            <span aria-hidden="true">›</span>
            <span>{country}</span>
        </p>
    );
}

function Crop({ kind }: { kind: (typeof REPLICAS)[keyof typeof REPLICAS] }) {
    const { locale } = useLocale();
    return (
        <figure className="bg-surface mx-auto w-full max-w-sm overflow-hidden rounded-3xl p-3">
            <Replica>
                {(replicas) => {
                    const common = { fit: true, locale, theme: "light" } as const;
                    return kind === "accounts" ? (
                        <replicas.AccountsListFragment {...common} />
                    ) : (
                        <replicas.SentenceCard {...common} />
                    );
                }}
            </Replica>
        </figure>
    );
}

function Country() {
    const { rates, slug } = Route.useLoaderData();
    const { calculator, country, faqHeading, linksHeading, pages, ratesHeading } = useIntlayer("countries");
    const { labels } = useIntlayer("tools");
    const { labels: answers } = useIntlayer("answers");
    const { locale } = useLocale();
    const page = pages[slug];
    const rows = rateRows(rates, locale);
    const links = usePageLinks(page.links);
    const cast = demoCast("VE", locale);
    return (
        <CastContext value={cast}>
            <main className={`${CONTAINER} pt-24 pb-24`} id="main" ref={scanMotion}>
                <header className="mt-16 grid items-start gap-12 lg:grid-cols-12 lg:gap-16">
                    <div className="lg:col-span-7">
                        <Trail country={country.value} />
                        <h1
                            className="mt-6 max-w-[680px] pb-2 text-4xl font-semibold tracking-tighter md:text-6xl"
                            data-reveal
                        >
                            {page.title}
                        </h1>
                        <p className="text-muted mt-6 max-w-[680px] text-lg delay-100 md:text-xl" data-reveal>
                            {page.lead}
                        </p>
                        <div className="mt-10 delay-200" data-reveal>
                            <StoreBadges placement="intro" />
                        </div>
                    </div>
                    <aside className="lg:col-span-5 lg:pt-10" data-reveal>
                        <h2 className={LABEL}>{ratesHeading}</h2>
                        {rows.length > 0 ? (
                            <dl className="border-foreground mt-2 border-t">
                                {rows.map((row) => (
                                    <div
                                        className="border-border grid grid-cols-[1fr_auto] gap-x-4 border-b py-4"
                                        key={row.kind}
                                    >
                                        <dt className="font-semibold">{labels.rates.kinds[row.kind]}</dt>
                                        <dd className={`${LABEL} mt-1`}>{row.when}</dd>
                                        <dd className="col-start-2 row-span-2 row-start-1 self-center font-mono text-2xl whitespace-nowrap tabular-nums md:text-3xl">
                                            {row.value}
                                        </dd>
                                    </div>
                                ))}
                            </dl>
                        ) : (
                            <p className="text-muted mt-4">{labels.rates.unavailable}</p>
                        )}
                        <Link
                            className={`${LINK} text-muted mt-4 inline-flex items-center gap-1.5 text-sm`}
                            params={{ locale: getPrefix(locale).localePrefix, slug: "dolar-bcv-hoy" }}
                            to="/{-$locale}/tools/$slug"
                        >
                            {calculator}
                            <Icon name="arrow-right" />
                        </Link>
                    </aside>
                </header>

                <dl className="border-border mt-20 grid border-t md:grid-cols-2 md:gap-x-16">
                    {page.facts.map((fact) => (
                        <div
                            className="border-border grid grid-cols-[8.5rem_1fr] gap-4 border-b py-4"
                            key={fact.label.value}
                        >
                            <dt className={`${LABEL} pt-1`}>{fact.label}</dt>
                            <dd>{fact.text}</dd>
                        </div>
                    ))}
                </dl>

                <div className="mt-24 flex flex-col gap-20 md:gap-28">
                    {page.sections.map((section, index) => {
                        const id = section.id.value;
                        const replica = hasKey(REPLICAS, id) ? REPLICAS[id] : null;
                        return (
                            <section
                                className="grid scroll-mt-24 items-center gap-10 lg:grid-cols-12 lg:gap-16"
                                id={id}
                                key={id}
                            >
                                <div
                                    className={`${replica ? "lg:col-span-7" : "lg:col-span-9"} ${index % 2 === 1 ? "lg:order-2" : ""}`}
                                    data-reveal
                                >
                                    <h2 className={H2}>{section.title}</h2>
                                    <div className="text-muted mt-4 flex max-w-2xl flex-col gap-3 text-lg">
                                        {section.body.map((paragraph) => (
                                            <p key={paragraph.value}>{paragraph}</p>
                                        ))}
                                    </div>
                                </div>
                                {replica ? (
                                    <div className={`lg:col-span-5 ${index % 2 === 1 ? "lg:order-1" : ""}`} data-reveal>
                                        <Crop kind={replica} />
                                    </div>
                                ) : null}
                            </section>
                        );
                    })}
                </div>

                <section className="mt-24 scroll-mt-24" id="questions">
                    <h2 className={H2} data-reveal>
                        {faqHeading}
                    </h2>
                    <Questions items={page.faq} />
                </section>

                <section className="mt-16 scroll-mt-24" data-reveal id="keep-reading">
                    <h2 className={H2}>{linksHeading}</h2>
                    <ul className="border-border mt-6 border-t">
                        {links.map((item) => (
                            <li className="border-border border-b" key={item.slug}>
                                <Link
                                    className="fluid hover:text-foreground group flex items-center justify-between gap-4 py-3"
                                    params={{
                                        locale: getPrefix(locale).localePrefix,
                                        slug: item.slug,
                                    }}
                                    to={item.to}
                                >
                                    {item.name}
                                    <Icon className="fluid group-hover:translate-x-0.5" name="arrow-right" />
                                </Link>
                            </li>
                        ))}
                    </ul>
                </section>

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
            </main>
        </CastContext>
    );
}

import { LANGUAGES, localeFromParam } from "@outlayr/shared/i18n";
import { createFileRoute } from "@tanstack/react-router";
import { getIntlayer } from "intlayer";
import { useIntlayer } from "react-intlayer";

import { H2, Questions } from "@/components/answers/article";
import { LocalizedLink } from "@/components/localized-link";
import { MdxLink } from "@/components/mdx";
import { Page } from "@/components/page";
import { faqPage, ldJson, pageMeta, webPage } from "@/lib/seo";

export const Route = createFileRoute("/{-$locale}/faq")({
    component: Faq,
    head: ({ params }) => {
        const locale = localeFromParam(params.locale);
        const { lead, meta } = getIntlayer("faq", locale);
        const { faq } = getIntlayer("home", locale);
        const { articles } = getIntlayer("help", locale);
        const helpQuestions = Object.values(articles).map((item) => ({ answer: item.lead, question: item.title }));
        return {
            meta: pageMeta(meta.title, lead),
            scripts: [
                ldJson(webPage(locale, "/faq", { name: meta.title })),
                ldJson(faqPage([...faq, ...helpQuestions], LANGUAGES[locale].lang)),
            ],
        };
    },
});

function Faq() {
    const { lead, title } = useIntlayer("faq");
    const { faq } = useIntlayer("home");
    const { articles, hub } = useIntlayer("help");
    const { labels } = useIntlayer("answers");
    const { faqLead, faqSupport } = useIntlayer("story");
    return (
        <Page lead={lead} title={title}>
            <section className="mt-16">
                <h2 className={H2} data-reveal>
                    {labels.questions}
                </h2>
                <Questions items={faq} />
            </section>
            <section className="mt-24">
                <h2 className={H2} data-reveal>
                    {hub.title}
                </h2>
                <div className="border-border divide-border mt-8 max-w-2xl divide-y border-y">
                    {Object.entries(articles).map(([slug, item]) => (
                        <div className="py-6" data-reveal key={slug}>
                            <h3 className="text-lg font-semibold">
                                <MdxLink className="fluid hover:text-foreground" href={`/help/${slug}`}>
                                    {item.title}
                                </MdxLink>
                            </h3>
                            <p className="text-muted mt-2">{item.lead}</p>
                        </div>
                    ))}
                </div>
            </section>
            <p className="text-muted mt-12 max-w-2xl text-base">
                {faqLead}{" "}
                <LocalizedLink className="fluid hover:text-foreground underline underline-offset-4" to="/support">
                    {faqSupport}
                </LocalizedLink>
            </p>
        </Page>
    );
}

import { H2, Questions } from "@/components/answers/article";
import { LocalizedLink } from "@/components/localized-link";
import { Page } from "@/components/page";
import { useIntlayer } from "@/lib/intlayer";

export function Faq({ articles }: { articles: readonly { lead: string; slug: string; title: string }[] }) {
    const { lead, title } = useIntlayer("faq");
    const { faq } = useIntlayer("home");
    const { hub } = useIntlayer("help");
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
                    {articles.map((item) => (
                        <div className="py-6" data-reveal key={item.slug}>
                            <h3 className="text-lg font-semibold">
                                <LocalizedLink className="fluid hover:text-foreground" to={`/help/${item.slug}`}>
                                    {item.title}
                                </LocalizedLink>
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

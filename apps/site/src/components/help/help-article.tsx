import type { AnswerItem } from "@/components/answer-hub";
import { Article, DELAYS, Prose, Questions } from "@/components/answers/article";
import type { ArticleSection } from "@/components/answers/article";
import type { AnswerPage } from "@/lib/answers";
import { useIntlayer } from "@/lib/intlayer";
import { HELP_UPDATED } from "@/lib/site";

export function HelpArticle({ cards, page }: { cards: readonly AnswerItem[]; page: AnswerPage<"help"> }) {
    const { labels } = useIntlayer("answers");
    const sections: ArticleSection[] = page.steps.map((group) => ({
        body: (
            <ol className="mt-8 flex flex-col gap-4">
                {group.items.map((step, index) => (
                    <li
                        className={`bg-surface flex gap-6 rounded-3xl p-6 md:gap-8 md:p-8 ${DELAYS[index] ?? ""}`}
                        data-reveal
                        key={`${group.id}-${index}`}
                    >
                        <span aria-hidden="true" className="text-tint w-6 shrink-0 pt-0.5 font-mono text-sm">
                            {String(index + 1).padStart(2, "0")}
                        </span>
                        <p className="max-w-xl">{step}</p>
                    </li>
                ))}
            </ol>
        ),
        id: group.id,
        title: group.title,
    }));
    for (const section of page.more) {
        sections.push({ body: <Prose paragraphs={section.body} />, id: section.id, title: section.title });
    }
    if (page.faq.length > 0) {
        sections.push({ body: <Questions items={page.faq} />, id: "questions", title: labels.questions });
    }
    return (
        <Article
            cards={cards}
            dated={{ day: HELP_UPDATED, label: "updatedOn" }}
            hub="/help"
            lead={page.lead}
            sections={sections}
            title={page.title}
        />
    );
}

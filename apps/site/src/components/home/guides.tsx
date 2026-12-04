import "./pricing.css";
import { isPublished } from "@outlayr/shared/i18n";
import { Link } from "@tanstack/react-router";
import { getPrefix } from "intlayer";
import { useIntlayer, useLocale } from "react-intlayer";

import { LocalizedLink } from "@/components/localized-link";

const PICKS = [
    "best-expense-tracker-apps",
    "best-expense-tracker-apps-latin-america",
    "ynab-alternatives",
    "best-budget-apps",
    "multi-currency-expense-tracker",
    "expense-tracker-template",
] as const;

const STAGGER_CAP = 5;

export function Guides() {
    const { answerLinks, footer } = useIntlayer("site");
    const { allGuides } = useIntlayer("about");
    const { locale } = useLocale();
    const picks = PICKS.filter((slug) => isPublished(`/guides/${slug}`, locale));
    if (picks.length === 0) {
        return null;
    }
    return (
        <section aria-labelledby="guides-title" className="ld-sec ld-guides-sec" id="guides">
            <div className="ld-wrap ld-twocol">
                <div data-reveal="group">
                    <h2 className="ld-h2 ld-r" id="guides-title">
                        {footer.guides}.
                    </h2>
                    <p className="ld-side-line ld-r" style={{ "--i": 1 }}>
                        <LocalizedLink to="/guides">
                            {allGuides} <span aria-hidden="true">→</span>
                        </LocalizedLink>
                    </p>
                </div>
                <ul data-reveal="group">
                    {picks.map((slug, index) => (
                        <li className="ld-guide-row ld-r" key={slug} style={{ "--i": Math.min(index, STAGGER_CAP) }}>
                            <Link
                                className="ld-guide"
                                params={{ locale: getPrefix(locale).localePrefix, slug }}
                                to="/{-$locale}/guides/$slug"
                            >
                                <span>{answerLinks.guides[slug]}</span>
                                <span aria-hidden="true" className="ld-guide-arrow">
                                    →
                                </span>
                            </Link>
                        </li>
                    ))}
                </ul>
            </div>
        </section>
    );
}

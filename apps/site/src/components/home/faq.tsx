import "./pricing.css";
import { useIntlayer } from "react-intlayer";

import { LocalizedLink } from "@/components/localized-link";

const STAGGER_CAP = 5;

export function Faq() {
    const { faq } = useIntlayer("home");
    const { faq: copy } = useIntlayer("horizon");
    const { faqLead, faqSupport } = useIntlayer("story");
    return (
        <section aria-labelledby="faq-title" className="ld-sec" id="faq">
            <div className="ld-wrap ld-twocol">
                <div data-reveal="group">
                    <h2 className="ld-h2 ld-r" id="faq-title">
                        {copy.lead} {copy.rest}.
                    </h2>
                    <p className="ld-side-line ld-r" style={{ "--i": "1" }}>
                        {faqLead} <LocalizedLink to="/support">{faqSupport}</LocalizedLink>.
                    </p>
                </div>
                <div data-reveal="group">
                    {faq.map((item, index) => (
                        <details
                            className="ld-qa ld-r"
                            key={item.question.value}
                            name="faq"
                            open={index === 0}
                            style={{ "--i": `${Math.min(index, STAGGER_CAP)}` }}
                        >
                            <summary>{item.question}</summary>
                            <p>{item.answer}</p>
                        </details>
                    ))}
                </div>
            </div>
        </section>
    );
}

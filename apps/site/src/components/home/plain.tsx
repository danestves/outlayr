import "./pricing.css";
import { useIntlayer, useLocale } from "@/lib/intlayer";
import { usPrices } from "@/lib/pro-prices";

export function Plain() {
    const { plain } = useIntlayer("story");
    const { locale } = useLocale();
    return (
        <section aria-labelledby="plain-title" className="ld-sec" id="plain">
            <div className="ld-wrap ld-twocol">
                <div data-reveal="group">
                    <h2 className="ld-h2 ld-r" id="plain-title">
                        {plain.title}.
                    </h2>
                </div>
                <div className="ld-plain" data-reveal="group">
                    {[plain.what, plain.track, plain.plans(usPrices(locale)), plain.maker].map((paragraph, index) => (
                        <p className="ld-r" key={index} style={{ "--i": `${index}` }}>
                            {paragraph}
                        </p>
                    ))}
                </div>
            </div>
        </section>
    );
}

import { useIntlayer } from "react-intlayer";

import { BusinessFeed } from "./bank-cards";

export function Business() {
    const { business } = useIntlayer("horizon");
    return (
        <section aria-labelledby="business-title" className="hz-section" id="business">
            <div className="hz-container hz-split">
                <div data-reveal="group">
                    <h2 className="hz-head hz-r" id="business-title">
                        <span className="hz-lead-in">{business.lead}</span> {business.rest}
                    </h2>
                    <p className="hz-line hz-r" style={{ "--i": "1" }}>
                        {business.line}
                    </p>
                    <div className="hz-business-contact hz-r" style={{ "--i": "2" }}>
                        <a className="hz-pill" href="mailto:support@tryoutlayr.com">
                            {business.cta}
                        </a>
                        <span className="hz-business-address">support@tryoutlayr.com</span>
                    </div>
                </div>
                <div aria-hidden="true" className="hz-bank-stage" data-reveal="group">
                    <BusinessFeed />
                </div>
            </div>
        </section>
    );
}

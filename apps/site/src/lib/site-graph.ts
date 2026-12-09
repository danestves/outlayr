import { LANGUAGES, publishedLocales } from "@outlayr/shared/i18n";
import type { Locale } from "@outlayr/shared/i18n";
import { SITE_URL, SUPPORT_EMAIL } from "@outlayr/shared/urls";
import { getIntlayer } from "intlayer";
import type { Graph, SearchAction, WithActionConstraints } from "schema-dts";

import { APP_ID, FOUNDER_ID, FOUNDER_NAME, ORGANIZATION_ID, WEBSITE_ID, mobileApp, webApp } from "./seo";
import { COMPANY, FOUNDER, INSTAGRAM_URL, LINKEDIN_URL, SOURCE_URL, TIKTOK_URL, X_URL } from "./site";

const ORGANIZATION_NOTE = `Outlayr is an expense tracker app made by ${COMPANY}. It is not affiliated with Outlayr, Inc., a payments company at outlayr.com.`;

const SEARCH: WithActionConstraints<SearchAction> = {
    "@type": "SearchAction",
    "query-input": "required name=search_term_string",
    target: {
        "@type": "EntryPoint",
        contentType: "text/markdown",
        urlTemplate: `${SITE_URL}/.well-known/search?q={search_term_string}`,
    },
};

export function siteGraph(locale: Locale): Graph {
    const { extras, meta } = getIntlayer("home", locale);
    return {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@id": ORGANIZATION_ID,
                "@type": "Organization",
                address: {
                    "@type": "PostalAddress",
                    addressCountry: "US",
                    addressLocality: "Middletown",
                    addressRegion: "DE",
                    postalCode: "19709",
                    streetAddress: "651 N Broad St, Suite 201",
                },
                brand: { "@type": "Brand", name: "Outlayr" },
                contactPoint: {
                    "@type": "ContactPoint",
                    availableLanguage: publishedLocales("/support").map((published) => LANGUAGES[published].lang),
                    contactType: "customer support",
                    email: SUPPORT_EMAIL,
                },
                description: meta.description,
                disambiguatingDescription: ORGANIZATION_NOTE,
                email: SUPPORT_EMAIL,
                founder: { "@id": FOUNDER_ID },
                legalName: COMPANY,
                logo: {
                    "@type": "ImageObject",
                    contentUrl: `${SITE_URL}/apple-touch-icon.png`,
                    url: `${SITE_URL}/apple-touch-icon.png`,
                },
                name: "Outlayr",
                sameAs: [X_URL, INSTAGRAM_URL, TIKTOK_URL, LINKEDIN_URL, SOURCE_URL],
                url: SITE_URL,
            },
            {
                "@id": FOUNDER_ID,
                "@type": "Person",
                image: `${SITE_URL}${FOUNDER.image}`,
                jobTitle: "Founder and developer",
                name: FOUNDER_NAME,
                sameAs: [FOUNDER.github, FOUNDER.x, FOUNDER.website],
                url: `${SITE_URL}/about#maker`,
                worksFor: { "@id": ORGANIZATION_ID },
            },
            {
                "@id": WEBSITE_ID,
                "@type": "WebSite",
                inLanguage: publishedLocales("/").map((published) => LANGUAGES[published].lang),
                name: "Outlayr",
                potentialAction: SEARCH,
                publisher: { "@id": ORGANIZATION_ID },
                url: SITE_URL,
            },
            {
                "@id": `${SITE_URL}/#source`,
                "@type": "SoftwareSourceCode",
                codeRepository: SOURCE_URL,
                description:
                    "The source code of Outlayr: the Expo and React Native app for iPhone and Android and the web app, under GPL-3.0, and its Convex server, under AGPL-3.0.",
                license: ["https://www.gnu.org/licenses/gpl-3.0.html", "https://www.gnu.org/licenses/agpl-3.0.html"],
                name: "Outlayr",
                programmingLanguage: "TypeScript",
                publisher: { "@id": ORGANIZATION_ID },
                targetProduct: { "@id": APP_ID },
            },
            mobileApp(locale, meta.description, {
                featureList: extras.map((extra) => `${extra.label}: ${extra.text}`),
                image: `${SITE_URL}${LANGUAGES[locale].image}`,
            }),
            webApp(meta.description),
        ],
    };
}

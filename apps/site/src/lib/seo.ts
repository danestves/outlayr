import { offerPrice } from "@outlayr/money/pro-catalog";
import type { OfferId } from "@outlayr/money/pro-catalog";
import { LANGUAGES, isPublished, pageUrl, sitePageUrl } from "@outlayr/shared/i18n";
import type { SiteLocale } from "@outlayr/shared/i18n";
import { APP_STORE_URL, APP_URL, PLAY_STORE_URL, SITE_URL } from "@outlayr/shared/urls";
import type {
    AboutPage,
    Article,
    BreadcrumbList,
    FAQPage,
    Graph,
    ItemList,
    ListItem,
    MobileApplication,
    Offer,
    Product,
    Question,
    Thing,
    UnitPriceSpecification,
    WebApplication,
    WebPage,
    WebPageLeaf,
    WithContext,
} from "schema-dts";

import { copyFor } from "./copy";
import { OG_HEIGHT, OG_WIDTH, ogCard, ogImagePath } from "./og";
import { PRICED_REGIONS } from "./pro-prices";
import { APP_LANGUAGES, BRAND_NOTE, SOURCE_URL, WEB_APP_LANGUAGES, WIKIDATA_URL, X_URL, legalInForce } from "./site";
import type { LEGAL_DAYS } from "./site";

export type MetaTag = Readonly<{ content?: string; name?: string; property?: string; title?: string }>;

export const TITLE_LIMIT = 60;

export function branded(title: string): string {
    const full = `${title} · Outlayr`;
    return full.length > TITLE_LIMIT ? title : full;
}

export function imageMeta(url: string, alt: string): MetaTag[] {
    return [
        { content: url, property: "og:image" },
        { content: String(OG_WIDTH), property: "og:image:width" },
        { content: String(OG_HEIGHT), property: "og:image:height" },
        { content: alt, property: "og:image:alt" },
        { content: url, name: "twitter:image" },
        { content: alt, name: "twitter:image:alt" },
    ];
}

export function pageMeta(title: string, description: string, card?: Parameters<typeof ogCard>[2]): MetaTag[] {
    const text = [
        { title },
        { content: description, name: "description" },
        { content: title, property: "og:title" },
        { content: description, property: "og:description" },
    ];
    if (!card) {
        return text;
    }
    const image = ogCard(title, description, card);
    return [...text, ...imageMeta(`${SITE_URL}${ogImagePath(image)}`, image.title)];
}

export function faqPage(
    items: readonly { answer: string; question: string }[],
    inLanguage: string
): WithContext<FAQPage> {
    return {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        inLanguage,
        mainEntity: items.map((item): Question => ({
            "@type": "Question",
            acceptedAnswer: { "@type": "Answer", text: item.answer },
            name: item.question,
        })),
    };
}

export function ldJson(data: Graph | WithContext<Thing>) {
    return { children: JSON.stringify(data).replaceAll("<", "\\u003c"), type: "application/ld+json" };
}

const TRAILING_PERIOD = /\.$/u;

export function answerTrail(
    locale: SiteLocale,
    hub: "blog" | "compare" | "guides" | "help" | "tools",
    slug: string,
    title: string
): WithContext<BreadcrumbList> {
    const hubPath = `/${hub}`;
    // One translated post can ship before that locale has a blog index.
    const hubUrl = isPublished(hubPath, locale) ? pageUrl(hubPath, locale) : sitePageUrl(hubPath, locale);
    const crumbs = [
        { name: "Outlayr", url: pageUrl("/", locale) },
        { name: copyFor("site", locale).footer[hub], url: hubUrl },
        { name: title.replace(TRAILING_PERIOD, ""), url: pageUrl(`/${hub}/${slug}`, locale) },
    ];
    return {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: crumbs.map((crumb, index): ListItem => ({
            "@type": "ListItem",
            item: crumb.url,
            name: crumb.name,
            position: index + 1,
        })),
    };
}

export function itemList(items: readonly { name: string; url: string }[]): WithContext<ItemList> {
    return {
        "@context": "https://schema.org",
        "@type": "ItemList",
        itemListElement: items.map((item, index): ListItem => ({
            "@type": "ListItem",
            name: item.name,
            position: index + 1,
            url: item.url,
        })),
    };
}

export const APP_ID = `${SITE_URL}/#app`;
export const ORGANIZATION_ID = `${SITE_URL}/#organization`;
export const WEBSITE_ID = `${SITE_URL}/#website`;
export const FOUNDER_ID = `${SITE_URL}/about#daniel-esteves`;
export const FOUNDER_NAME = "Daniel Esteves";

function billed(price: string, billingDuration: string, currency: string): UnitPriceSpecification {
    return { "@type": "UnitPriceSpecification", billingDuration, price, priceCurrency: currency };
}

const IN_STOCK = "https://schema.org/InStock";

const PLANS = [
    { name: "Outlayr Pro, monthly", offer: "pro_monthly", period: "P1M" },
    { name: "Outlayr Pro, yearly", offer: "pro_annual", period: "P1Y" },
    { name: "Outlayr Pro + Banking, monthly", offer: "pro_banking_monthly", period: "P1M" },
    { name: "Outlayr Pro + Banking, yearly", offer: "pro_banking_annual", period: "P1Y" },
] as const satisfies readonly { name: string; offer: OfferId; period: string }[];

function proOffers(locale: SiteLocale): Offer[] {
    const url = pageUrl("/pricing", locale);
    return PRICED_REGIONS.flatMap((region) =>
        PLANS.map(({ name, offer, period }): Offer => {
            const { amount, currency } = offerPrice(region, offer, "store");
            const price = amount.toFixed(2);
            return {
                "@type": "Offer",
                availability: IN_STOCK,
                eligibleRegion: region,
                name: region === "US" ? name : `${name} (${region})`,
                price,
                priceCurrency: currency,
                priceSpecification: billed(price, period, currency),
                url,
            };
        })
    );
}

function offers(locale: SiteLocale): Offer[] {
    return [
        { "@type": "Offer", availability: IN_STOCK, name: "Outlayr", price: "0", priceCurrency: "USD" },
        ...proOffers(locale),
    ];
}

export function proProduct(locale: SiteLocale, description: string): WithContext<Product> {
    return {
        "@context": "https://schema.org",
        "@id": `${SITE_URL}/pricing#pro`,
        "@type": "Product",
        brand: { "@id": ORGANIZATION_ID, "@type": "Organization", name: "Outlayr" },
        description,
        image: `${SITE_URL}${LANGUAGES[locale].image}`,
        isRelatedTo: { "@id": APP_ID },
        name: "Outlayr Pro",
        offers: proOffers(locale),
    };
}

export function mobileApp(
    locale: SiteLocale,
    description: string,
    fields: Partial<MobileApplication> = {}
): MobileApplication {
    return {
        "@id": APP_ID,
        "@type": "MobileApplication",
        applicationCategory: "FinanceApplication",
        description,
        disambiguatingDescription: BRAND_NOTE,
        downloadUrl: [APP_STORE_URL, PLAY_STORE_URL],
        inLanguage: APP_LANGUAGES,
        name: "Outlayr",
        offers: offers(locale),
        operatingSystem: "iOS, Android",
        publisher: { "@id": ORGANIZATION_ID },
        sameAs: [APP_STORE_URL, PLAY_STORE_URL, X_URL, SOURCE_URL, WIKIDATA_URL],
        url: pageUrl("/", locale),
        ...fields,
    };
}

export function webApp(description: string): WebApplication {
    return {
        "@id": `${APP_URL}/#webapp`,
        "@type": "WebApplication",
        applicationCategory: "FinanceApplication",
        browserRequirements: "Requires JavaScript",
        conditionsOfAccess: "Requires an Outlayr Pro subscription",
        description,
        inLanguage: WEB_APP_LANGUAGES,
        name: "Outlayr",
        operatingSystem: "Web",
        publisher: { "@id": ORGANIZATION_ID },
        url: APP_URL,
    };
}

export function legalPage(locale: SiteLocale, slug: keyof typeof LEGAL_DAYS, name: string) {
    return webPage(locale, `/${slug}`, {
        dateModified: legalInForce(slug)?.toISOString().slice(0, 10),
        name,
        publisher: { "@id": ORGANIZATION_ID },
    });
}

export function webPage(
    locale: SiteLocale,
    path: string,
    fields: Partial<AboutPage | WebPageLeaf>
): WithContext<WebPage> {
    return {
        "@context": "https://schema.org",
        "@type": "WebPage",
        inLanguage: LANGUAGES[locale].lang,
        isPartOf: { "@id": WEBSITE_ID },
        url: pageUrl(path, locale),
        ...fields,
    };
}

export function hubTrail(
    locale: SiteLocale,
    hub: "blog" | "compare" | "guides" | "help" | "tools"
): WithContext<BreadcrumbList> {
    const crumbs = [
        { name: "Outlayr", url: pageUrl("/", locale) },
        { name: copyFor("site", locale).footer[hub], url: pageUrl(`/${hub}`, locale) },
    ];
    return {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: crumbs.map((crumb, index): ListItem => ({
            "@type": "ListItem",
            item: crumb.url,
            name: crumb.name,
            position: index + 1,
        })),
    };
}

export function article(
    locale: SiteLocale,
    path: string,
    {
        dateModified,
        datePublished,
        description,
        headline,
    }: { dateModified: Date; datePublished: Date; description: string; headline: string }
): WithContext<Article> {
    const url = pageUrl(path, locale);
    return {
        "@context": "https://schema.org",
        "@id": `${url}#article`,
        "@type": "Article",
        author: { "@id": FOUNDER_ID, "@type": "Person", name: FOUNDER_NAME, url: `${SITE_URL}/about#maker` },
        dateModified: dateModified.toISOString().slice(0, 10),
        datePublished: datePublished.toISOString().slice(0, 10),
        description,
        headline: headline.replace(TRAILING_PERIOD, ""),
        image: `${SITE_URL}${LANGUAGES[locale].image}`,
        inLanguage: LANGUAGES[locale].lang,
        isPartOf: { "@id": WEBSITE_ID },
        mainEntityOfPage: { "@id": url, "@type": "WebPage" },
        publisher: { "@id": ORGANIZATION_ID, "@type": "Organization", name: "Outlayr" },
    };
}

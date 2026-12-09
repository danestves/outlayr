import { isPublished, pageUrl } from "@outlayr/shared/i18n";
import type { Locale } from "@outlayr/shared/i18n";
import { getIntlayer } from "intlayer";

import { answerPages, guideCards } from "./answers";
import { usPrices } from "./pro-prices";

export interface SitePage {
    description?: string;
    path: string;
    title: string;
    url: string;
}

/** What scripts/webmcp.ts knows about the site, served at /agent-tools/<locale>.json. */
export interface AgentSite {
    answers: readonly { answer: string; question: string }[];
    pages: readonly SitePage[];
}

async function sitePages(locale: Locale): Promise<Omit<SitePage, "url">[]> {
    const home = getIntlayer("home", locale);
    const pricing = getIntlayer("pricing", locale);
    const about = getIntlayer("about", locale);
    const brand = getIntlayer("brand", locale);
    const support = getIntlayer("support", locale);
    const faq = getIntlayer("faq", locale);
    const open = getIntlayer("open", locale);
    const { notFound } = getIntlayer("site", locale);
    const { hubs } = getIntlayer("answers", locale);
    const { hub: countriesHub } = getIntlayer("countries", locale);
    const tools = getIntlayer("tools", locale);
    const [compare, countries, guides] = await Promise.all([
        answerPages("compare", locale),
        answerPages("countries", locale),
        guideCards(locale),
    ]);
    return [
        { description: home.meta.description, path: "/", title: home.meta.title },
        {
            description: pricing.meta.description(usPrices(locale)),
            path: "/pricing",
            title: pricing.meta.title,
        },
        { description: about.meta.description, path: "/about", title: about.meta.title },
        { description: brand.meta.description, path: "/brand", title: brand.meta.title },
        { description: support.meta.description, path: "/support", title: support.meta.title },
        { description: faq.lead, path: "/faq", title: faq.meta.title },
        { description: open.meta.description, path: "/open", title: open.meta.title },
        { path: "/privacy", title: notFound.pages.privacy },
        { path: "/terms", title: notFound.pages.terms },
        { path: "/delete-account", title: notFound.pages.deleteAccount },
        { description: hubs.guides.lead, path: "/guides", title: hubs.guides.meta.title },
        { description: hubs.compare.lead, path: "/compare", title: hubs.compare.meta.title },
        { description: tools.hub.lead, path: "/tools", title: tools.hub.meta.title },
        { description: countriesHub.lead, path: "/countries", title: countriesHub.meta.title },
        ...guides.map(({ lead, metaTitle, slug }) => ({
            description: lead,
            path: `/guides/${slug}`,
            title: metaTitle,
        })),
        ...countries.map(({ lead, meta, slug }) => ({
            description: lead,
            path: `/countries/${slug}`,
            title: meta.title,
        })),
        ...compare.map(({ meta, slug, summary }) => ({
            description: summary,
            path: `/compare/${slug}`,
            title: meta.title,
        })),
        ...Object.entries(tools.pages).map(([slug, page]) => ({
            description: page.lead,
            path: `/tools/${slug}`,
            title: page.meta.title,
        })),
    ];
}

export async function publishedPages(locale: Locale): Promise<SitePage[]> {
    const pages = await sitePages(locale);
    return pages.flatMap((page) =>
        isPublished(page.path, locale) ? [{ ...page, url: pageUrl(page.path, locale) }] : []
    );
}

export async function agentSite(locale: Locale): Promise<AgentSite> {
    const { faq } = getIntlayer("home", locale);
    const { answers } = getIntlayer("support", locale);
    return { answers: [...faq, ...answers], pages: await publishedPages(locale) };
}

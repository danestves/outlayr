import serif from "@fontsource-variable/fraunces/files/fraunces-latin-opsz-normal.woff2?url";
import mono from "@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2?url";
import rounded from "@fontsource-variable/nunito/files/nunito-latin-wght-normal.woff2?url";
import { LANGUAGES, localeFromParam } from "@outlayr/shared/i18n";
import { createFileRoute } from "@tanstack/react-router";
import { getIntlayer } from "intlayer";

import { Chores } from "@/components/home/chores";
import { Close } from "@/components/home/close";
import { Features } from "@/components/home/extras";
import { Faq } from "@/components/home/faq";
import { Guides } from "@/components/home/guides";
import { Hero } from "@/components/home/hero";
import { Plans } from "@/components/home/plans";
import { CastContext, loadReplicas } from "@/components/home/replica";
import { Budgets, Insights, Watch } from "@/components/home/showcase";
import { Source } from "@/components/home/source";
import { Ways } from "@/components/home/ways";
import { getDemoCast } from "@/lib/demo-cast";
import { scanMotion } from "@/lib/motion";
import { getHomeStats } from "@/lib/open-stats";
import { faqPage, ldJson, pageMeta } from "@/lib/seo";
import { getStoreRating } from "@/lib/store-rating";

const AGENT_LINKS = [
    '</.well-known/api-catalog>; rel="api-catalog"',
    '</openapi.json>; rel="service-desc"; type="application/json"',
    '</llms.txt>; rel="service-doc"; type="text/plain"',
    '</.well-known/ai-catalog.json>; rel="ai-catalog"',
].join(", ");

export const Route = createFileRoute("/{-$locale}/")({
    beforeLoad: () => loadReplicas(),
    component: HomePage,
    loader: async ({ params }) => {
        const locale = localeFromParam(params.locale);
        const [cast, stats, rating] = await Promise.all([
            getDemoCast({ data: locale }),
            getHomeStats(),
            getStoreRating(),
        ]);
        return { cast, stats, rating };
    },
    headers: () => ({ Link: AGENT_LINKS }),
    head: ({ params }) => {
        const locale = localeFromParam(params.locale);
        const { faq, meta } = getIntlayer("home", locale);
        return {
            links: [serif, mono, rounded].map((href) => ({
                as: "font",
                crossOrigin: "anonymous",
                href,
                rel: "preload",
                type: "font/woff2",
            })),
            meta: pageMeta(meta.title, meta.description, { kind: "home", locale }),
            scripts: [ldJson(faqPage(faq, LANGUAGES[locale].lang))],
        };
    },
});

function home(main: HTMLElement | null) {
    return main ? scanMotion() : undefined;
}

function HomePage() {
    const { cast } = Route.useLoaderData();
    return (
        <CastContext value={cast}>
            <main className="ld-page" id="main" ref={home}>
                <Hero />
                <Ways />
                <Insights />
                <Budgets />
                <Watch />
                <Chores />
                <Features />
                <Source />
                <Plans />
                <Faq />
                <Guides />
                <Close />
            </main>
        </CastContext>
    );
}

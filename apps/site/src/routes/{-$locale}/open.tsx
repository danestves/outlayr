import "@/components/open/open.css";
import { LANGUAGES, localeFromParam } from "@outlayr/shared/i18n";
import { createFileRoute } from "@tanstack/react-router";
import { getIntlayer } from "intlayer";
import type { ReactNode } from "react";
import { useIntlayer, useLocale } from "react-intlayer";

import { Cant } from "@/components/open/cant";
import { Facts } from "@/components/open/facts";
import { Hero } from "@/components/open/hero";
import { Months } from "@/components/open/months";
import { useNumbers } from "@/components/open/use-numbers";
import { Weeks } from "@/components/open/weeks";
import { CONTAINER } from "@/lib/layout";
import { scanMotion } from "@/lib/motion";
import { getOpenStats } from "@/lib/open-stats";
import { crowdScale, openWeeks, oriCount, visibleWeeks } from "@/lib/open-weeks";
import { ldJson, pageMeta, webPage } from "@/lib/seo";

export const Route = createFileRoute("/{-$locale}/open")({
    component: Open,
    head: ({ params }) => {
        const locale = localeFromParam(params.locale);
        const { meta } = getIntlayer("open", locale);
        return {
            meta: pageMeta(meta.title, meta.description, { kind: "page", locale }),
            scripts: [ldJson(webPage(locale, "/open", { name: meta.title }))],
        };
    },
    loader: () => getOpenStats(),
});

function Open() {
    const stats = Route.useLoaderData();
    const { empty, hero, lead, title, updated } = useIntlayer("open");
    const { locale } = useLocale();
    const localeKey = localeFromParam(locale);
    const { date } = LANGUAGES[localeKey];
    const { count } = useNumbers();
    const latest = stats?.posthog?.weeks.at(-1);
    const people = latest?.people ?? 0;
    const countries = latest?.countries ?? 0;
    const scale = crowdScale(people);
    const hasPosthog = Boolean(stats?.posthog);
    const weeks = stats
        ? visibleWeeks(
              openWeeks({
                  accounts: stats.accounts.weeks,
                  computedAt: stats.computedAt,
                  locale: localeKey,
                  posthog: stats.posthog?.weeks ?? null,
              }),
              hasPosthog
          )
        : [];
    let heroLead: ReactNode = lead;
    let heroTitle: ReactNode = title;
    let oris = 0;
    if (hasPosthog) {
        const from = count.format(countries);
        heroLead =
            scale > 1
                ? hero.leadScaled({ countries: from, scale: count.format(scale) })
                : hero.lead({ countries: from });
        heroTitle = hero.title({ count: count.format(people) });
        oris = oriCount(people, scale);
    }
    const when = stats
        ? new Date(stats.computedAt).toLocaleString(date, { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" })
        : null;
    return (
        <main className="op-page" id="main" ref={scanMotion}>
            <Hero lead={heroLead} oris={oris} title={heroTitle} />
            {stats ? (
                <>
                    <Weeks posthog={hasPosthog} weeks={weeks} />
                    <Facts stats={stats} />
                    <Months stats={stats} />
                    <Cant>{when ? <p className="text-muted mt-16 text-sm">{updated({ date: when })}</p> : null}</Cant>
                </>
            ) : (
                <p className={`${CONTAINER} text-muted py-24 text-lg`}>{empty}</p>
            )}
        </main>
    );
}

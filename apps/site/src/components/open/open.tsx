import { LANGUAGES } from "@outlayr/shared/i18n";
import type { ReactNode } from "react";

import { useIntlayer, useLocale } from "@/lib/intlayer";
import { CONTAINER } from "@/lib/layout";
import type { OpenStats } from "@/lib/open-stats";
import { crowdScale, openWeeks, oriCount, visibleWeeks } from "@/lib/open-weeks";

import { Cant } from "./cant";
import { Facts } from "./facts";
import { Hero } from "./hero";
import { Months } from "./months";
import { useNumbers } from "./use-numbers";
import { Weeks } from "./weeks";

import "./open.css";

export function Open({ stats }: { stats: OpenStats | null }) {
    const { empty, hero, lead, title, updated } = useIntlayer("open");
    const { locale } = useLocale();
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
                  locale,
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
        ? new Date(stats.computedAt).toLocaleString(LANGUAGES[locale].date, {
              dateStyle: "medium",
              timeStyle: "short",
              timeZone: "UTC",
          })
        : null;
    return (
        <main className="op-page" id="main">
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

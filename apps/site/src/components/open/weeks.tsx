import { useIntlayer } from "@/lib/intlayer";
import { CONTAINER } from "@/lib/layout";
import type { OpenWeek } from "@/lib/open-weeks";

import { SourceLink } from "./source";
import { useNumbers } from "./use-numbers";

type Metric = "accounts" | "countries" | "entries" | "people";

const METRICS = ["entries", "people", "countries", "accounts"] as const;

const SOURCES = {
    accounts: { file: "openStats.impl.ts", source: "Convex" },
    countries: { file: "openStats.ts", source: "PostHog" },
    entries: { file: "openStats.ts", source: "PostHog" },
    people: { file: "openStats.ts", source: "PostHog" },
} as const satisfies Record<Metric, { file: string; source: string }>;

/** One chart whose bars carry every metric's height; the script only names the metric to show. */
export function Weeks({ posthog, weeks }: { posthog: boolean; weeks: readonly OpenWeek[] }) {
    const { delta: deltaLabel, rows, same, weeks: copy } = useIntlayer("open");
    const numbers = useNumbers();
    const first: Metric = posthog ? "entries" : "accounts";
    const metrics = (posthog ? METRICS : (["accounts"] as const)).map((metric) => {
        const latest = weeks.at(-1)?.[metric] ?? 0;
        return {
            delta: latest - (weeks.at(-2)?.[metric] ?? 0),
            latest,
            max: Math.max(...weeks.map((week) => week[metric]), 0),
            metric,
        };
    });
    return (
        <section className={`${CONTAINER} py-24`} data-picked={first}>
            <h2 className="op-h2" data-reveal>
                {copy.title}
            </h2>
            <div className="op-tabs" data-reveal>
                {metrics.map(({ latest, metric }) => (
                    <button
                        aria-pressed={metric === first}
                        className="op-tab"
                        data-pick={metric}
                        key={metric}
                        type="button"
                    >
                        <span>{rows[metric].label}</span>
                        <span className="op-figure">{numbers.count.format(latest)}</span>
                    </button>
                ))}
            </div>
            <ol className="op-chart" data-reveal>
                {weeks.map((week) => (
                    <li className="op-week" key={week.end}>
                        <div className="op-plot">
                            <div
                                className="op-rise"
                                style={Object.fromEntries(
                                    metrics.map(({ max, metric }) => [
                                        `--${metric}`,
                                        (max > 0 ? week[metric] / max : 0).toFixed(4),
                                    ])
                                )}
                            >
                                {metrics.map(({ metric }) => (
                                    <span
                                        className="op-value"
                                        data-metric={metric}
                                        hidden={metric !== first}
                                        key={metric}
                                    >
                                        {numbers.count.format(week[metric])}
                                    </span>
                                ))}
                                <span className="op-bar" />
                            </div>
                        </div>
                        <span className="op-date">{week.label}</span>
                    </li>
                ))}
            </ol>
            {metrics.map(({ delta, metric }) => (
                <div data-metric={metric} hidden={metric !== first} key={metric}>
                    <p className="op-say">{rows[metric].description}</p>
                    <p className="text-muted mt-2 font-mono text-xs">
                        {delta === 0 ? same : deltaLabel({ delta: numbers.delta.format(delta) })}
                    </p>
                    <SourceLink {...SOURCES[metric]} />
                </div>
            ))}
        </section>
    );
}

import { useState } from "react";
import { useIntlayer } from "react-intlayer";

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

export function Weeks({ posthog, weeks }: { posthog: boolean; weeks: readonly OpenWeek[] }) {
    const { delta: deltaLabel, rows, same, weeks: copy } = useIntlayer("open");
    const numbers = useNumbers();
    const [picked, setPicked] = useState<Metric>(posthog ? "entries" : "accounts");
    const metrics: readonly Metric[] = posthog ? METRICS : ["accounts"];
    const active: Metric = metrics.includes(picked) ? picked : "accounts";
    const series = weeks.map((week) => week[active]);
    const max = Math.max(...series, 0);
    const latest = series.at(-1) ?? 0;
    const delta = latest - (series.at(-2) ?? 0);
    const { file, source } = SOURCES[active];
    return (
        <section className={`${CONTAINER} py-24`}>
            <h2 className="op-h2" data-reveal>
                {copy.title}
            </h2>
            <div className="op-tabs" data-reveal>
                {metrics.map((metric) => (
                    <button
                        aria-pressed={metric === active}
                        className="op-tab"
                        key={metric}
                        onClick={() => setPicked(metric)}
                        type="button"
                    >
                        <span>{rows[metric].label}</span>
                        <span className="op-figure">{numbers.count.format(weeks.at(-1)?.[metric] ?? 0)}</span>
                    </button>
                ))}
            </div>
            <ol className="op-chart" data-reveal>
                {weeks.map((week) => (
                    <li className="op-week" key={week.end}>
                        <div className="op-plot">
                            <div className="op-rise" style={{ "--p": (max > 0 ? week[active] / max : 0).toFixed(4) }}>
                                <span className="op-value">{numbers.count.format(week[active])}</span>
                                <span className="op-bar" />
                            </div>
                        </div>
                        <span className="op-date">{week.label}</span>
                    </li>
                ))}
            </ol>
            <p className="op-say">{rows[active].description}</p>
            <p className="text-muted mt-2 font-mono text-xs">
                {delta === 0 ? same : deltaLabel({ delta: numbers.delta.format(delta) })}
            </p>
            <SourceLink file={file} source={source} />
        </section>
    );
}

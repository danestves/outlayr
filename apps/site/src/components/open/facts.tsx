import type { ReactNode } from "react";

import { useIntlayer } from "@/lib/intlayer";
import { CONTAINER } from "@/lib/layout";
import type { OpenStats } from "@/lib/open-stats";

import { SourceLink } from "./source";
import { useNumbers } from "./use-numbers";

function Fact({
    copy,
    file,
    label,
    source,
    value,
}: {
    copy: ReactNode;
    file: string;
    label: ReactNode;
    source: string;
    value: number;
}) {
    const { count } = useNumbers();
    return (
        <div className="op-fact">
            <span className="op-figure">{count.format(value)}</span>
            <div>
                <p className="op-fact-label">{label}</p>
                <p className="op-fact-copy">{copy}</p>
                <SourceLink file={file} source={source} />
            </div>
        </div>
    );
}

export function Facts({ stats }: { stats: OpenStats }) {
    const { rows } = useIntlayer("open");
    if (!stats.revenue && !stats.github) {
        return null;
    }
    return (
        <section className={CONTAINER}>
            <div className="op-facts" data-reveal>
                {stats.revenue ? (
                    <Fact
                        copy={rows.pro.description}
                        file="openStats.ts"
                        label={rows.pro.label}
                        source="RevenueCat"
                        value={stats.revenue.activeSubscriptions}
                    />
                ) : null}
                {stats.github ? (
                    <Fact
                        copy={rows.stars.description({ count: stats.github.contributors })}
                        file="openStats.ts"
                        label={rows.stars.label}
                        source="GitHub"
                        value={stats.github.stars}
                    />
                ) : null}
            </div>
        </section>
    );
}

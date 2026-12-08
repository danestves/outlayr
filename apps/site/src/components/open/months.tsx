import { useIntlayer } from "react-intlayer";

import { CONTAINER } from "@/lib/layout";
import type { OpenStats } from "@/lib/open-stats";

import { useNumbers } from "./use-numbers";

const valueIn = <K extends string>(list: readonly ({ month: string } & Record<K, number>)[] | undefined, key: K) =>
    new Map((list ?? []).map((item) => [item.month, item[key]]));

export function Months({ stats }: { stats: OpenStats }) {
    const { months } = useIntlayer("open");
    const numbers = useNumbers();
    const current = new Date(stats.computedAt).toISOString().slice(0, 7);
    const people = valueIn(stats.posthog?.months, "people");
    const entries = valueIn(stats.posthog?.months, "entries");
    const added = valueIn(stats.accounts.months, "added");
    const proceeds = valueIn(stats.revenue?.months, "proceeds");
    const merged = valueIn(stats.github?.months, "mergedPrs");
    const shown = stats.accounts.months
        .map(({ month }) => month)
        .filter((month) => [people, entries, added, proceeds, merged].some((values) => (values.get(month) ?? 0) > 0))
        .toReversed();
    if (shown.length === 0) {
        return null;
    }
    const columns = [
        ...(stats.posthog
            ? [
                  { id: "people", name: months.people, values: people, format: numbers.count },
                  { id: "entries", name: months.entries, values: entries, format: numbers.count },
              ]
            : []),
        { id: "accounts", name: months.accounts, values: added, format: numbers.count },
        ...(stats.revenue ? [{ id: "revenue", name: months.revenue, values: proceeds, format: numbers.money }] : []),
        ...(stats.github ? [{ id: "prs", name: months.prs, values: merged, format: numbers.count }] : []),
    ].map((column) => ({
        ...column,
        max: Math.max(...shown.map((month) => column.values.get(month) ?? 0), 0),
    }));
    const monthName = (month: string) => {
        const name = new Date(`${month}-01T00:00:00Z`).toLocaleDateString(numbers.lang, {
            month: "long",
            timeZone: "UTC",
            year: "numeric",
        });
        return `${name.charAt(0).toLocaleUpperCase(numbers.lang)}${name.slice(1)}`;
    };
    return (
        <section className={`${CONTAINER} py-24`}>
            <h2 className="op-h2" data-reveal>
                {months.title}
            </h2>
            <div className="mt-10 overflow-x-auto" data-reveal>
                <table className="op-table">
                    <thead>
                        <tr>
                            <th scope="col">{months.month}</th>
                            {columns.map((column) => (
                                <th key={column.id} scope="col">
                                    {column.name}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {shown.map((month) => (
                            <tr key={month}>
                                <th scope="row">
                                    {month === current ? months.soFar({ month: monthName(month) }) : monthName(month)}
                                </th>
                                {columns.map((column) => {
                                    const value = column.values.get(month) ?? 0;
                                    return (
                                        <td key={column.id}>
                                            <span className="op-figure">{column.format.format(value)}</span>
                                            <div
                                                className="op-month-bar"
                                                style={{ width: `${column.max > 0 ? (value / column.max) * 100 : 0}%` }}
                                            />
                                        </td>
                                    );
                                })}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </section>
    );
}

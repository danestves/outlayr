import { Kpi } from "panelui-web/kpi";
import type { ReactNode } from "react";

import { FIGURE } from "../parts";

export interface StripFigure {
    foot?: ReactNode;
    label: ReactNode;
    /** A value that is a name, not a figure, so it is not set in the figure face. */
    plain?: boolean;
    pill?: ReactNode;
    tone?: "income" | "muted" | "poor";
    value: ReactNode;
}

const toneStyle = (tone: StripFigure["tone"]) => {
    if (tone === "income") {
        return { color: "var(--color-app-income)" };
    }
    return tone === "poor" ? { color: "var(--color-app-spend)" } : undefined;
};

/** The figures that open the tab, each with its change beside it, and a closing sentence. */
export function Strip({ figures, sentence }: { figures: readonly StripFigure[]; sentence?: ReactNode }) {
    return (
        <Kpi.Group
            className={`${figures.some((figure) => figure.foot) ? "py-4" : "py-3.5"} max-lg:grid max-lg:grid-cols-2 max-lg:gap-x-4 max-lg:gap-y-5 max-lg:divide-x-0 max-lg:*:px-0 lg:grid lg:auto-cols-fr lg:grid-flow-col`}
            surface
        >
            {figures.map((figure, index) => (
                <Kpi className="min-w-0 gap-0" key={index}>
                    <Kpi.Title>{figure.label}</Kpi.Title>
                    <div className="flex min-w-0 flex-wrap items-center gap-x-2">
                        <Kpi.Value
                            className={`${figure.plain ? "" : FIGURE} text-app-figure mt-0.5 font-semibold whitespace-nowrap ${
                                figure.tone === "muted" ? "text-muted-foreground" : ""
                            }`}
                            style={toneStyle(figure.tone)}
                        >
                            {figure.value}
                        </Kpi.Value>
                        {figure.pill}
                    </div>
                    {figure.foot ? (
                        <div className="text-muted-foreground text-app-caption mt-0.5 truncate leading-4">
                            {figure.foot}
                        </div>
                    ) : null}
                </Kpi>
            ))}
            {sentence ? (
                <Kpi className="min-w-0 justify-center gap-0 max-lg:col-span-2">
                    <p className="text-app-label leading-4.5">{sentence}</p>
                </Kpi>
            ) : null}
        </Kpi.Group>
    );
}

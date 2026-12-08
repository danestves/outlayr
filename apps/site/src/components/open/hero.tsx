import type { ReactNode } from "react";

import { CONTAINER } from "@/lib/layout";

export function Hero({ lead, oris, title }: { lead: ReactNode; oris: number; title: ReactNode }) {
    return (
        <section className="op-hero">
            <div className={CONTAINER}>
                <h1 className="op-title">{title}</h1>
                <p className="op-hero-lead">{lead}</p>
            </div>
            {oris > 0 ? (
                <div aria-hidden="true" className="op-crowd">
                    {Array.from({ length: oris }, (_, index) => (
                        <span
                            className="op-ori"
                            key={index}
                            style={{ "--t": (oris > 1 ? index / (oris - 1) : 0).toFixed(3) }}
                        />
                    ))}
                </div>
            ) : null}
        </section>
    );
}

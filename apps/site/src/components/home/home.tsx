import { DemoCastContext } from "@/components/app-ui/canvas";
import type { DemoCast } from "@/components/app-ui/cast";

import { Chores } from "./chores";
import { Close } from "./close";
import { Features } from "./extras";
import { Faq } from "./faq";
import { Guides } from "./guides";
import { Hero } from "./hero";
import type { ProofProps } from "./hero";
import { Plain } from "./plain";
import { Plans } from "./plans";
import { Budgets, Insights, Watch } from "./showcase";
import { Source } from "./source";
import { Ways } from "./ways";

interface HomeProps extends ProofProps {
    cast: DemoCast;
    now: Date;
    visitor: string | null;
}

export function Home({ cast, now, rating, stats, visitor }: HomeProps) {
    return (
        <DemoCastContext value={cast}>
            <main className="ld-page" id="main">
                <Hero rating={rating} stats={stats} />
                <Plain />
                <Ways />
                <Insights />
                <Budgets />
                <Watch />
                <Chores />
                <Features />
                <Source merged={stats?.mergedPrs} />
                <Plans now={now} visitor={visitor} />
                <Faq />
                <Guides />
                <Close />
            </main>
        </DemoCastContext>
    );
}

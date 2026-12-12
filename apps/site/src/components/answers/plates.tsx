import type { ReactNode } from "react";

import "@/components/app-ui/app-theme.css";
import "@/stageshow/phone.css";

import { AccountsScreen } from "@/components/app-ui/accounts";
import { DemoCastContext } from "@/components/app-ui/canvas";
import type { DemoCast } from "@/components/app-ui/cast";
import { LogScreen } from "@/components/app-ui/log";
import { SayPanel, ScanPanel } from "@/components/demo/capture-panels";
import { useLocale } from "@/lib/copy";
import { hasKey } from "@/lib/has-key";
import type { Screens, ScreenImage } from "@/lib/screens";

import { CanadaPlate, CasheaPlate, CouplesPlate } from "./guide-plates";

const PLATES = {
    "ai-expense-tracker": "say",
    "apple-pay-expense-tracker": "log",
    "best-budget-apps-canada": "canada",
    "budget-app-for-couples": "couples",
    "budget-planner": "04",
    "budget-categories": "04",
    "50-30-20-rule": "04",
    "how-to-pay-cashea": "cashea",
    "multi-currency-expense-tracker": "accounts",
    "receipt-scanner": "scan",
    "subscription-tracker": "10",
    "voice-expense-tracker": "say",
} as const;

const REPLICAS = { accounts: AccountsScreen, log: LogScreen } as const;

const PANELS = {
    canada: () => <CanadaPlate />,
    cashea: () => <CasheaPlate />,
    couples: () => <CouplesPlate />,
    say: () => <SayPanel frame={5} />,
    scan: () => <ScanPanel frame={5} />,
} as const;

function plateOf(slug: string) {
    return hasKey(PLATES, slug) ? PLATES[slug] : null;
}

/** The screenshot beside a guide, when that is what its plate shows. */
export function screenPlate(slug: string): string | null {
    const plate = plateOf(slug);
    return plate === null || hasKey(PANELS, plate) || hasKey(REPLICAS, plate) ? null : plate;
}

function ReplicaPlate({ cast, plate }: { cast: DemoCast; plate: keyof typeof REPLICAS }) {
    const { locale } = useLocale();
    const Screen = REPLICAS[plate];
    return (
        <figure className="bg-surface mx-auto w-full max-w-sm rounded-3xl p-2 lg:max-w-xs">
            <div className="aspect-2/3 overflow-hidden rounded-2xl lg:aspect-auto">
                <DemoCastContext value={cast}>
                    <Screen className="light-only" fit locale={locale} theme="light" />
                    <Screen className="dark-only" fit locale={locale} theme="dark" />
                </DemoCastContext>
            </div>
        </figure>
    );
}

function ScreenPlate({ alt, screens }: { alt: string; screens: Screens<ScreenImage> }) {
    return (
        <figure className="bg-surface mx-auto w-full max-w-sm rounded-3xl p-2 lg:max-w-xs">
            <div className="aspect-4/5 overflow-hidden rounded-2xl lg:aspect-auto">
                <img
                    {...screens.light}
                    alt={alt}
                    className="light-only size-full object-cover object-top lg:h-auto"
                    decoding="async"
                    fetchPriority="high"
                    height={1912}
                    loading="lazy"
                    width={880}
                />
                <img
                    {...screens.dark}
                    alt={alt}
                    className="dark-only size-full object-cover object-top lg:h-auto"
                    decoding="async"
                    fetchPriority="high"
                    height={1912}
                    loading="lazy"
                    width={880}
                />
            </div>
        </figure>
    );
}

function Panel({ alt, children }: { alt: string; children: ReactNode }) {
    return (
        <figure className="bg-surface mx-auto w-full max-w-sm rounded-3xl p-2">
            <figcaption className="sr-only">{alt}</figcaption>
            <div aria-hidden="true" className="bg-raised rounded-2xl px-6 pb-6">
                {children}
            </div>
        </figure>
    );
}

/** What sits beside a guide's title, or null where it has none. */
export function guidePlate({
    alt,
    cast,
    screens,
    slug,
}: {
    alt: string | undefined;
    cast: DemoCast;
    screens: Screens<ScreenImage> | null;
    slug: string;
}): ReactNode {
    const plate = plateOf(slug);
    if (plate === null) {
        return null;
    }
    if (hasKey(REPLICAS, plate)) {
        return <ReplicaPlate cast={cast} plate={plate} />;
    }
    if (alt === undefined) {
        return null;
    }
    if (hasKey(PANELS, plate)) {
        return <Panel alt={alt}>{PANELS[plate]()}</Panel>;
    }
    return screens ? <ScreenPlate alt={alt} screens={screens} /> : null;
}

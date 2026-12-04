import { createContext, useContext } from "react";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { Brand } from "@/components/logo-mark";
import { ONBOARDING_STEPS, stepIndex } from "@/lib/onboarding";
import type { OnboardingScreen } from "@/lib/onboarding";

export const HEADLINE = "text-app-heading lg:text-app-figure font-semibold tracking-tight";
export const QUIET = "text-muted-foreground text-app-label";

export type StepMotion = "next" | "prev";

/** The direction the last step change took, read by the body wrapper so it can animate on every remount. */
export const StepMotionContext = createContext<StepMotion>("next");

const STEP_COUNT = ONBOARDING_STEPS.length;
const SEGMENTS = Array.from({ length: STEP_COUNT }, (_step, index) => index);

const stepNumber = (current: OnboardingScreen | undefined) => {
    if (current === undefined || current === "done") {
        return null;
    }
    return Math.min(stepIndex(current) + 1, STEP_COUNT);
};

function TopBar({ current }: { current?: OnboardingScreen }) {
    const { stepOf } = useIntlayer("dashboard-onboarding");
    const step = stepNumber(current);
    return (
        <header className="flex h-14 shrink-0 items-center gap-3 px-5 lg:h-16 lg:px-10">
            <Brand className="mr-auto" />
            {step === null ? null : (
                <span className="dash-figure text-app-label text-muted-foreground">
                    {stepOf({ step, total: STEP_COUNT })}
                </span>
            )}
        </header>
    );
}

function Progress({ current }: { current: OnboardingScreen }) {
    const filled = stepNumber(current) ?? 0;
    return (
        <div aria-hidden className="mb-5 flex gap-1.5">
            {SEGMENTS.map((segment) => (
                <span
                    className={`h-[3px] flex-1 rounded-full ${segment < filled ? "bg-app-tint" : "bg-app-fill"}`}
                    key={segment}
                />
            ))}
        </div>
    );
}

/** A screen outside the steps: the brand bar over one column, centred in the window rather than under the bar. */
export function Solo({ children, width }: { children: ReactNode; width: string }) {
    return (
        <div className="flex min-h-dvh flex-col">
            <TopBar />
            <main className="flex flex-1 items-center justify-center px-5 pt-8 pb-24 lg:px-6">
                <div className={`w-full ${width}`}>{children}</div>
            </main>
        </div>
    );
}

/**
 * The step shell: a 600px column for the question and one live ledger panel beside it.
 * The band is the same panel's phone shape, drawn under the bar instead of beside the body.
 */
export function Frame({
    band,
    children,
    current,
    footer,
    panel,
    width = "max-w-90",
}: {
    band?: ReactNode;
    children: ReactNode;
    current?: OnboardingScreen;
    footer?: ReactNode;
    panel?: ReactNode;
    width?: string;
}) {
    const motion = useContext(StepMotionContext);
    return (
        <div className="bg-app-bg max-lg:[&_input]:text-app-field! flex min-h-dvh flex-col lg:grid lg:grid-cols-[600px_minmax(0,1fr)]">
            <div className="flex min-h-dvh flex-col lg:min-h-0">
                <TopBar current={current} />
                {band ? <div className="lg:hidden">{band}</div> : null}
                <main className="flex flex-1 items-start px-5 pt-7 pb-8 lg:items-center lg:px-10 lg:py-8">
                    <div className={`mx-auto w-full ${width}`} key={current ?? "plain"}>
                        <div className={current === undefined ? undefined : "app-step-in"} data-step={motion}>
                            {current === undefined ? null : <Progress current={current} />}
                            {children}
                        </div>
                    </div>
                </main>
                {footer ? (
                    <div className="shrink-0 px-5 pt-4 pb-[max(1.75rem,env(safe-area-inset-bottom))] lg:min-h-16 lg:px-10 lg:pt-0 lg:pb-4">
                        {footer}
                    </div>
                ) : null}
            </div>
            {panel ? (
                <aside className="border-app-rule bg-app-group hidden min-h-0 border-l px-14 py-10 lg:flex lg:flex-col lg:justify-center lg:overflow-hidden">
                    <div className="mx-auto w-full max-w-150">{panel}</div>
                </aside>
            ) : null}
        </div>
    );
}

/** The card with no header strip: one surface holding a headline, its fields and its actions. */
export function Plate({ children, className = "" }: { children: ReactNode; className?: string }) {
    return (
        <section
            className={`border-border bg-card rounded-app-3xl flex min-w-0 flex-col overflow-hidden border shadow-xs ${className}`}
        >
            {children}
        </section>
    );
}

export function Tile({ children }: { children: ReactNode }) {
    return (
        <span className="bg-app-fill text-muted-foreground rounded-app-sm flex size-6.5 shrink-0 items-center justify-center">
            {children}
        </span>
    );
}

/** A ref callback: React skips autoFocus on a client-side screen change here. */
export const focusOnMount = (node: HTMLElement | null) => node?.focus();

const SLOT = /(\{\w+\})/u;

/** A translated sentence with a control set into it: "Spent {amount} on {category} today." */
export function slotted(text: string, slots: Readonly<Record<string, ReactNode>>) {
    return text
        .split(SLOT)
        .filter((part) => part !== "")
        .map((part) => ({ key: part, node: part.startsWith("{") ? (slots[part.slice(1, -1)] ?? part) : part }));
}

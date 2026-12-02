import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "panelui-web/button";
import type { ComponentProps } from "react";
import { useIntlayer } from "react-intlayer";

import { useAccountFlows } from "@/components/dashboard/accounts/flows";
import { useBudgetFlows } from "@/components/dashboard/budgets/flow-context";

import type { SetupState, SetupStep } from "./model";

const STEPS = ["account", "entry", "budget"] as const;

const MARK = {
    ok: "bg-app-income/15 text-app-income",
    on: "bg-app-tint text-app-on-tint",
    todo: "border-app-strong border",
} as const;

const stepState = (setup: SetupState, step: SetupStep) => {
    if (setup.step === step) {
        return "on";
    }
    return setup.done[step] ? "ok" : "todo";
};

export function SetupHero({ setup }: { setup: SetupState }) {
    const { add } = useIntlayer("dashboard");
    const accounts = useAccountFlows();
    const budgets = useBudgetFlows();
    const copy = useIntlayer("dashboard-home").setup;
    const title = {
        account: setup.done.entry ? copy.titleAccountNext : copy.titleAccount,
        budget: copy.titleBudget,
        entry: copy.titleEntry,
    }[setup.step];
    const cta = { account: copy.addAccount, budget: copy.addBudget, entry: add.entry }[setup.step];
    const start = () => {
        if (setup.step === "budget") {
            budgets.open({ categoryId: setup.firstSpendTopId, kind: "new" });
            return;
        }
        accounts.open(setup.step === "account" ? { kind: "create", type: "bank" } : { kind: "entry" });
    };
    return (
        <section className="bg-app-group border-border rounded-app-xl flex flex-wrap items-center gap-x-6 gap-y-4 border p-5">
            <div className="min-w-0 flex-1">
                <h2 className="text-app-heading font-semibold">{title}</h2>
                <ol className="mt-2.5 flex flex-wrap gap-x-5 gap-y-2">
                    {STEPS.map((step, index) => {
                        const state = stepState(setup, step);
                        return (
                            <li
                                className={`text-app-label flex items-center gap-2 ${state === "on" ? "text-foreground font-medium" : "text-muted-foreground"}`}
                                key={step}
                            >
                                <span
                                    className={`dash-figure text-app-micro flex size-5 items-center justify-center rounded-full ${MARK[state]}`}
                                >
                                    {state === "ok" ? (
                                        <HugeiconsIcon icon={Tick02Icon} size={12} strokeWidth={2} />
                                    ) : (
                                        index + 1
                                    )}
                                </span>
                                {copy.steps[step]}
                            </li>
                        );
                    })}
                </ol>
            </div>
            <Button onClick={start} size="lg">
                <HugeiconsIcon icon={Add01Icon} strokeWidth={2} />
                {cta}
            </Button>
        </section>
    );
}

export function PhoneButton(button: ComponentProps<typeof Button>) {
    const { phoneHint } = useIntlayer("dashboard-home").setup;
    return <Button aria-disabled title={phoneHint.value} {...button} />;
}

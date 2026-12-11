import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { capOf } from "@/components/dashboard/settings/plan-reason";
import { FREE_LIMITS } from "@/lib/free-limits";
import type { PaywallTrigger } from "@/lib/paywall-trigger";

const GET_PRO = "text-app-tint font-medium underline-offset-4 hover:underline";

/** The cap a blocked form names, in the form's own footer, with Get Pro beside the secondary ones. */
export function CapStatus({
    count,
    onGetPro,
    trigger,
}: {
    count: number;
    onGetPro?: () => void;
    trigger: PaywallTrigger;
}) {
    const { capLine, getPro } = useIntlayer("paywall");
    let line: ReactNode = null;
    switch (trigger) {
        case "accounts":
        case "people": {
            line = capLine.accounts({ cap: FREE_LIMITS.accounts, count });
            break;
        }
        case "budgets": {
            line = capLine.budgets({ cap: FREE_LIMITS.budgets, count });
            break;
        }
        case "currencies": {
            line = capLine.currencies({ cap: FREE_LIMITS.currencies, count });
            break;
        }
        case "installment_apps": {
            line = capLine.installmentApps({ cap: FREE_LIMITS.installmentApps, count });
            break;
        }
        case "payoff_plans": {
            line = capLine.payoffPlans({ cap: FREE_LIMITS.payoffPlans, count });
            break;
        }
        default: {
            return null;
        }
    }
    return (
        <p className="text-app-muted text-app-label">
            {line}
            {onGetPro ? (
                <>
                    {" "}
                    <button className={GET_PRO} onClick={onGetPro} type="button">
                        {getPro}
                    </button>
                </>
            ) : null}
        </p>
    );
}

/** Why a refused push left nothing shown, under the cap row. */
export function RefusedStatus({ trigger }: { trigger: PaywallTrigger }) {
    const { refusedLine } = useIntlayer("paywall");
    const cap = capOf(trigger);
    if (cap === null) {
        return trigger === "profiles" ? <p className="text-app-muted text-app-label">{refusedLine.profiles}</p> : null;
    }
    switch (trigger) {
        case "accounts":
        case "people": {
            return <p className="text-app-muted text-app-label">{refusedLine.accounts({ cap })}</p>;
        }
        case "budgets": {
            return <p className="text-app-muted text-app-label">{refusedLine.budgets({ cap })}</p>;
        }
        case "currencies": {
            return <p className="text-app-muted text-app-label">{refusedLine.currencies({ cap })}</p>;
        }
        case "installment_apps": {
            return <p className="text-app-muted text-app-label">{refusedLine.installmentApps({ cap })}</p>;
        }
        default: {
            return null;
        }
    }
}

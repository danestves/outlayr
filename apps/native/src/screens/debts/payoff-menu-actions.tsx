import type { ToolbarAction } from "@/components/toolbar-action";
import { stackMenuActions } from "@/components/toolbar-menu";
import type { TranslateFn } from "@/i18n/context";

import type { PayoffPlanControls } from "./use-payoff-plan";

/** Actions, not elements: a detail pane renders them in its content instead of the header's toolbar. */
export function payoffMenuItems(plan: PayoffPlanControls, setLabel: string, t: TranslateFn): ToolbarAction[] {
    if (plan.live) {
        return [
            { icon: "calendar", id: "change", label: t("debts.plan.change"), onPress: plan.open },
            { icon: "calendar.badge.minus", id: "remove", label: t("debts.plan.remove"), onPress: plan.remove },
        ];
    }
    return plan.canSet ? [{ icon: "calendar.badge.plus", id: "set", label: setLabel, onPress: plan.open }] : [];
}

/** The same actions as a header menu's items. */
export function payoffMenuActions(plan: PayoffPlanControls, setLabel: string, t: TranslateFn) {
    return stackMenuActions(payoffMenuItems(plan, setLabel, t));
}

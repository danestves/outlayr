import { useOnMount } from "@outlayr/shared/lifecycle";
import { Dialog } from "panelui-web/dialog";
import { Suspense, lazy, useCallback, useMemo, useState } from "react";
import type { ReactNode } from "react";

import { DialogContent } from "@/components/ui/dialog-content";

import { BudgetFlowsContext } from "./flow-context";
import type { BudgetFlow } from "./flow-context";

const loadBudgetDialogs = () => import("./budget-dialogs");
const BudgetDialogs = lazy(async () => {
    const { BudgetDialogs: dialogs } = await loadBudgetDialogs();
    return { default: dialogs };
});

interface OpenFlow {
    flow: BudgetFlow | null;
    open: boolean;
}

export function BudgetFlowsProvider({ children }: { children: ReactNode }) {
    const [{ flow, open }, setState] = useState<OpenFlow>({ flow: null, open: false });
    const setFlow = useCallback(
        (next: BudgetFlow | null) => setState((last) => ({ flow: next ?? last.flow, open: next !== null })),
        []
    );
    const value = useMemo(() => ({ open: setFlow }), [setFlow]);
    // A click on a budget must not wait on the network for its form.
    useOnMount(() => {
        void loadBudgetDialogs();
    });
    const wide = flow?.kind === "plan";
    return (
        <BudgetFlowsContext value={value}>
            {children}
            <Dialog onOpenChange={(next) => next || setFlow(null)} open={open}>
                <DialogContent size={wide ? "lg" : "md"}>
                    <Suspense fallback={null}>
                        {flow ? <BudgetDialogs flow={flow} onClose={() => setFlow(null)} onSwitch={setFlow} /> : null}
                    </Suspense>
                </DialogContent>
            </Dialog>
        </BudgetFlowsContext>
    );
}

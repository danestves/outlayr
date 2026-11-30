import { useCallback, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";

import { GoalFlowsContext } from "./flow-context";
import type { GoalFlow } from "./flow-context";
import { GoalFlowFrame } from "./goal-dialogs";

interface OpenFlow {
    flow: GoalFlow | null;
    open: boolean;
}

export function GoalFlowsProvider({ children }: { children: ReactNode }) {
    const [{ flow, open }, setState] = useState<OpenFlow>({ flow: null, open: false });
    const opener = useRef<HTMLElement | null>(null);
    const setFlow = useCallback(
        (next: GoalFlow | null) => {
            if (next !== null && !open) {
                const active = document.activeElement;
                opener.current = active instanceof HTMLElement && active !== document.body ? active : null;
            }
            setState((last) => ({ flow: next ?? last.flow, open: next !== null }));
        },
        [open]
    );
    const openerOf = useCallback(() => opener.current, []);
    const value = useMemo(() => ({ open: setFlow }), [setFlow]);
    return (
        <GoalFlowsContext value={value}>
            {children}
            <GoalFlowFrame flow={flow} onClose={() => setFlow(null)} onSwitch={setFlow} open={open} opener={openerOf} />
        </GoalFlowsContext>
    );
}

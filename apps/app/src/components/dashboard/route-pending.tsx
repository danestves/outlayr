import { Toast } from "panelui-web/toast";

import { DashboardPending } from "./pending";
import { DashboardShell } from "./shell/shell";
import { StatusBarsProvider } from "./shell/status";

export function RoutePending() {
    return (
        <StatusBarsProvider>
            <Toast.Provider position="bottom-right">
                <DashboardShell>
                    <DashboardPending />
                </DashboardShell>
            </Toast.Provider>
        </StatusBarsProvider>
    );
}

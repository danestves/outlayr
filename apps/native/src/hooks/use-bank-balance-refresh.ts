import { api } from "@outlayr/backend/convex/_generated/api";
import * as Effect from "effect/Effect";

import { useAppForeground } from "@/lib/app-state";
import { useAuthSession } from "@/lib/auth-session";
import { cloudMutation } from "@/lib/convex";
import { useWhen } from "@/lib/lifecycle";

import { useBankOverview } from "./use-bank-overview";

const refresh = () => {
    Effect.runFork(
        cloudMutation(api.banking.refreshBalances, {}).pipe(
            Effect.catchTags({
                CloudError: (error) => Effect.sync(() => console.warn("[outlayr] bank balance refresh failed", error)),
            })
        )
    );
};

/** Asks for a balance on launch and each foreground; the server caps the paid call at one a day per account. */
export function useBankBalanceRefresh(): void {
    const foreground = useAppForeground();
    const signedIn = useAuthSession().accountId !== null;
    const overview = useBankOverview();
    const wanted =
        signedIn &&
        foreground &&
        overview.kind === "ready" &&
        overview.overview.accounts.some((account) => account.status === "active" && account.balances);
    useWhen(wanted, () => {
        refresh();
    });
}

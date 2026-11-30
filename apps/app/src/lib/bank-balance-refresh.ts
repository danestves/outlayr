import { api } from "@outlayr/backend/convex/_generated/api";
import { useEventListener, useWhen } from "@outlayr/shared/lifecycle";
import { useQuery } from "@tanstack/react-query";

import { bankOverviewQuery } from "./account-state";
import { convexClient } from "./convex";

const refresh = () => {
    convexClient()
        .mutation(api.banking.refreshBalances, {})
        .catch((error) => console.warn("[outlayr] bank balance refresh failed", error));
};

/** Asks for a balance on load and each tab return; the server caps the paid call at one a day per account. */
export function useBankBalanceRefresh(): void {
    // Client only: the layout's server render must not pay a round trip for a background refresh.
    const { data } = useQuery({ ...bankOverviewQuery, enabled: !import.meta.env.SSR });
    const wanted =
        data !== undefined && data.accounts.some((account) => account.status === "active" && account.balances);
    const refreshIfVisible = () => {
        if (wanted && document.visibilityState === "visible") {
            refresh();
        }
    };
    useWhen(wanted, () => {
        refreshIfVisible();
    });
    useEventListener((listener) => {
        document.addEventListener("visibilitychange", listener);
        return () => document.removeEventListener("visibilitychange", listener);
    }, refreshIfVisible);
}

import { api } from "@outlayr/backend/convex/_generated/api";
import { useQueries } from "convex/react";

import { bankEntryShown } from "@/domain/linked-banks";
import type { BankOverviewResult, BankOverviewView } from "@/domain/linked-banks";
import { BANKING_READY } from "@/lib/banking-providers";
import { useCloudAccount } from "@/lib/convex";

const OVERVIEW_REQUEST = { overview: { args: {}, query: api.banking.overviewV2 } };
const NO_REQUEST = {};

export function useBankOverview(): BankOverviewResult {
    // The cached account id can outlive a revoked session, so only a token Convex accepted opens the subscription.
    const signedIn = useCloudAccount();
    const result: BankOverviewView | Error | null | undefined = useQueries(
        signedIn ? OVERVIEW_REQUEST : NO_REQUEST
    ).overview;
    if (result instanceof Error) {
        return { kind: "error" };
    }
    // Null is a signed-out answer rather than an empty wallet, so the gate stays loading instead of opening.
    if (result === undefined || result === null) {
        return { kind: "loading" };
    }
    return { kind: "ready", overview: result };
}

export function useBankEntry() {
    const overview = useBankOverview();
    return {
        access: overview.kind === "ready" ? overview.overview.access : null,
        accounts: overview.kind === "ready" ? overview.overview.accounts.length : 0,
        shown: bankEntryShown(overview, BANKING_READY),
    };
}

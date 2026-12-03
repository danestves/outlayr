import type {
    BankAccountView,
    BankOverview,
    FinishedLink,
    InstitutionView,
} from "@outlayr/backend/confect/banking.spec";

export type BankOverviewView = typeof BankOverview.Type;
export type BankInstitution = typeof InstitutionView.Type;
export type LinkedBankAccount = typeof BankAccountView.Type;

/** The link flow: the banks list and the Accounts add menu both push it. */
export const BANK_LINK_ROUTE = "/settings/integrations/banks/link";

// Search never filters by country, but every provider today serves only these, so only they are offered a link.
export function bankLinkRegion(region: string | undefined): boolean {
    const country = region?.toUpperCase();
    return country === "US" || country === "CA";
}

export type BankOverviewResult =
    | { kind: "error" }
    | { kind: "loading" }
    | { kind: "ready"; overview: BankOverviewView };

export type BankGate = "free" | "personal" | "sync";

export type BanksScreen =
    | { kind: "entry" }
    | { kind: "failed" }
    | { kind: "gate"; gate: BankGate }
    | { kind: "hidden" }
    | { kind: "list"; accounts: readonly LinkedBankAccount[] }
    | { kind: "loading" };

export interface BanksScreenInput {
    /** `link` is the link screen itself: it never falls back to the list. */
    mode: "link" | "list";
    overview: BankOverviewResult;
    bankingReady: boolean;
    personal: boolean;
    signedIn: boolean;
    syncOn: boolean;
}

/** Accounts already linked stay listed whatever a gate says, so a lapsed plan can still unlink them. */
export function banksScreen({
    bankingReady,
    mode,
    overview,
    personal,
    signedIn,
    syncOn,
}: BanksScreenInput): BanksScreen {
    if (!(signedIn && bankingReady)) {
        return { kind: "hidden" };
    }
    if (overview.kind !== "ready") {
        return overview.kind === "error" ? { kind: "failed" } : { kind: "loading" };
    }
    const { access, accounts } = overview.overview;
    if (access === "unavailable") {
        return { kind: "hidden" };
    }
    if (mode === "list" && accounts.length > 0) {
        return { accounts, kind: "list" };
    }
    if (access === "plan") {
        return { gate: "free", kind: "gate" };
    }
    if (!syncOn) {
        return { gate: "sync", kind: "gate" };
    }
    // Bank charges arrive through the account-wide inbox, which only the Personal profile drains.
    if (!personal) {
        return { gate: "personal", kind: "gate" };
    }
    return { kind: "entry" };
}

export function bankEntryShown(overview: BankOverviewResult, bankingReady: boolean): boolean {
    return bankingReady && overview.kind === "ready" && overview.overview.access !== "unavailable";
}

export function accountTitle({ last4, name }: Pick<LinkedBankAccount, "last4" | "name">): string {
    return last4 === null ? name : `${name} ••${last4}`;
}

export interface InstitutionGroup {
    accounts: LinkedBankAccount[];
    institution: string;
    linkedAt: number;
}

export function byInstitution(accounts: readonly LinkedBankAccount[]): InstitutionGroup[] {
    const groups = new Map<string, LinkedBankAccount[]>();
    for (const account of accounts) {
        groups.set(account.institution, [...(groups.get(account.institution) ?? []), account]);
    }
    return [...groups]
        .map(([institution, rows]) => ({
            accounts: [...rows].sort((a, b) => a.name.localeCompare(b.name)),
            institution,
            linkedAt: Math.min(...rows.map((row) => row.linkedAt)),
        }))
        .sort((a, b) => a.linkedAt - b.linkedAt);
}

export function needsSignIn(overview: BankOverviewResult): LinkedBankAccount | null {
    return overview.kind === "ready"
        ? (overview.overview.accounts.find((account) => account.status === "relink") ?? null)
        : null;
}

/** The bank account to sign in again for balances: one active account filing into it, once the notice opens. */
export function balanceSignInFor(
    overview: BankOverviewResult,
    accountId: string,
    nowMs: number
): LinkedBankAccount | null {
    if (overview.kind !== "ready" || nowMs < overview.overview.balancesOpenAt) {
        return null;
    }
    const filing = overview.overview.accounts.filter(
        (account) => account.filesInto === accountId && account.status === "active"
    );
    const [only] = filing;
    // Two active accounts into one ledger account hide the comparison, so a balance promise would be empty.
    return filing.length === 1 && only !== undefined && !only.balances ? only : null;
}

export type RepairTarget = { kind: "found"; account: LinkedBankAccount } | { kind: "missing" } | { kind: "none" };

/** Tells a repair id whose account is gone from no repair id at all, so a stale route never starts a new link. */
export function repairTarget(accounts: readonly LinkedBankAccount[], repair: string | undefined): RepairTarget {
    if (repair === undefined) {
        return { kind: "none" };
    }
    const account = accounts.find((candidate) => candidate.id === repair);
    return account === undefined ? { kind: "missing" } : { account, kind: "found" };
}

/** A requested repair that came back unfixed fails even when the same link added other accounts. */
export function repairFailure(
    outcome: typeof FinishedLink.Type,
    repair: LinkedBankAccount["id"] | null
): "expired" | "unrepaired" | null {
    if (repair === null || outcome.kind !== "linked" || outcome.repaired) {
        return null;
    }
    return outcome.added.length === 0 ? "expired" : "unrepaired";
}

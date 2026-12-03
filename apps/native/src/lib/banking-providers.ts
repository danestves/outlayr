import type { BankInstitution } from "@/domain/linked-banks";

import { PLAID_READY } from "./plaid-link";
import { STRIPE_READY } from "./stripe-link";

type OpenableProvider = BankInstitution["provider"];

export const BANKING_PROVIDERS: readonly OpenableProvider[] = [
    ...(STRIPE_READY ? (["stripe"] as const) : []),
    ...(PLAID_READY ? (["plaid"] as const) : []),
];

export const BANKING_READY = BANKING_PROVIDERS.length > 0;

/** A repair can only open a provider this binary loads, so searching another would offer a dead end. */
export function repairProviders(
    repairProvider: OpenableProvider | null,
    providers: readonly OpenableProvider[] = BANKING_PROVIDERS
): readonly OpenableProvider[] {
    if (repairProvider === null) {
        return providers;
    }
    return providers.includes(repairProvider) ? [repairProvider] : [];
}

/** Only the providers this binary can open, so search never offers a bank it cannot link. */
export function institutionSearchArgs(
    q: string,
    region: string | null,
    providers: readonly OpenableProvider[] = BANKING_PROVIDERS
) {
    return { providers: [...providers], q, region };
}

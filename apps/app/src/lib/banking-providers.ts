import type { BankInstitution } from "./linked-banks";
import { PLAID_READY } from "./plaid-link";
import { STRIPE_READY } from "./stripe-link";

type OpenableProvider = BankInstitution["provider"];

export const BANKING_PROVIDERS: readonly OpenableProvider[] = [
    ...(STRIPE_READY ? (["stripe"] as const) : []),
    ...(PLAID_READY ? (["plaid"] as const) : []),
];

export const BANKING_READY = BANKING_PROVIDERS.length > 0;

/** Only the providers this browser can open, so search never offers a bank it cannot link. */
export function bankSearchArgs(q: string, region: string | null) {
    return { providers: [...BANKING_PROVIDERS], q, region };
}

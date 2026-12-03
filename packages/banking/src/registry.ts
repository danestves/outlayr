import type { BankingProvider, BankingProviderName } from "./provider";
import { plaid } from "./providers/plaid/provider";
import { stripe } from "./providers/stripe/provider";

export const bankingProviders = {
    plaid,
    stripe,
} satisfies Record<BankingProviderName, BankingProvider>;

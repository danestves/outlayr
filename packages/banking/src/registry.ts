import type { BankingProvider, BankingProviderName } from "./provider";
import { plaid } from "./providers/plaid/provider";
import { stripe } from "./providers/stripe/provider";

// Binance has no client: its key stays server-side and the phone relays pre-signed requests.
export const bankingProviders = {
    plaid,
    stripe,
} satisfies Partial<Record<BankingProviderName, BankingProvider>>;

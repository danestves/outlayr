/** Plain accounts and people share this cap. People never count toward {@link FREE_CURRENCIES}. */
export const FREE_ACCOUNTS = 4;
export const FREE_BUDGETS = 2;
export const FREE_CURRENCIES = 2;
/** Never counts toward {@link FREE_ACCOUNTS} nor uses up a free currency. Cards and loans are plain accounts. */
export const FREE_INSTALLMENT_APPS = 2;
/** Live payoff plans: one paid off has ended and no longer counts. */
export const FREE_PAYOFF_PLANS = 2;
/** Bank alerts, wallet, voice and receipt entries share this monthly pool. */
export const FREE_FILLED_PER_MONTH = 30;

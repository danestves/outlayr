import { eq } from "drizzle-orm";

import type { Database } from "@/db/client";
import { accounts, transactions } from "@/db/schema";

import { NO_READ, useLiveQuery } from "./live-query";

export interface EntryFacts {
    accountName: string | null;
    details: string | null;
}

const NO_FACTS: EntryFacts = { accountName: null, details: null };

/** The fields a row leaves out of the Log's read: the free-text note and the account it was paid from. */
export function useEntryFacts(db: Database, id: string | null): EntryFacts {
    const rows = useLiveQuery(
        [transactions, accounts],
        () =>
            id === null
                ? NO_READ
                : db
                      .select({ accountName: accounts.name, details: transactions.details })
                      .from(transactions)
                      .leftJoin(accounts, eq(accounts.id, transactions.accountId))
                      .where(eq(transactions.id, id))
                      .limit(1),
        [id]
    );
    return rows[0] ?? NO_FACTS;
}

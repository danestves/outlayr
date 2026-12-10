import { accountLook } from "@outlayr/money/ledger-log";

import type { TileLook } from "@/components/ledger/tiles";
import { NEUTRAL_COLOR } from "@/lib/dashboard-series-ledger";
import type { Ledger } from "@/lib/dashboard-series-ledger";

type CatalogSource = Pick<Ledger, "books" | "budgetTargets" | "categories">;

const catalogs = new WeakMap<CatalogSource, ReturnType<typeof buildCatalog>>();

// Callers use the catalog through method calls, which the compiler treats as mutation, so it can't cache
// the catalog on its own and folds it into the caller's widest scope. One index per ledger keeps that cheap.
export function catalogOf(ledger: CatalogSource) {
    const known = catalogs.get(ledger);
    if (known) {
        return known;
    }
    const built = buildCatalog(ledger);
    catalogs.set(ledger, built);
    return built;
}

function buildCatalog(ledger: CatalogSource) {
    const categories = new Map(ledger.books.categories.map((row) => [row.localId, row]));
    const accounts = new Map(ledger.books.accounts.map((row) => [row.localId, row]));
    const transactions = new Map(ledger.books.transactions.map((row) => [row.localId, row]));
    const transfers = new Map(ledger.books.transfers.map((row) => [row.localId, row]));
    return {
        account: (id: string | null) => {
            const row = id === null ? undefined : accounts.get(id);
            return row ? accountLook(row) : null;
        },
        category: (id: string): TileLook => {
            const row = categories.get(id);
            return {
                color: (ledger.budgetTargets.get(id) ?? ledger.categories.get(id))?.color ?? NEUTRAL_COLOR,
                emoji: row?.emoji ?? null,
                icon: row?.icon ?? null,
            };
        },
        transaction: (id: string) => transactions.get(id),
        transfer: (id: string) => transfers.get(id),
    };
}

export type Catalog = ReturnType<typeof catalogOf>;

import { settingsOf } from "@outlayr/money/ledger-view";
import type { LedgerSettings } from "@outlayr/money/ledger-view";
import { createTransaction } from "@tanstack/react-db";
import type { DbClient } from "@tanstack/react-db";
import { createContext, useContext, useMemo } from "react";

import { useNumberLocale } from "./exchange-locale";
import { clockTime, money, moneyFormat, moneyGroups } from "./ledger";
import { ledgerCollections, saveMeta, useRows } from "./ledger-db";
import type { MetaRow } from "./ledger-db";

export const LedgerSettingsContext = createContext<LedgerSettings>(settingsOf([]));

const useMetaRows = () => useRows(ledgerCollections.appMeta);

export function useLedgerSettings(): LedgerSettings {
    const rows = useMetaRows();
    return useMemo(() => settingsOf(rows), [rows]);
}

export function useMeta(): ReadonlyMap<string, string | null> {
    const rows = useMetaRows();
    return useMemo(() => new Map(rows.map((row) => [row.key, row.value])), [rows]);
}

// One value as a string, so a compiled caller's cache keys on it rather than on the whole meta map.
export function useMetaValue(key: string) {
    return useMeta().get(key) ?? null;
}

export const metaFlag = (meta: ReadonlyMap<string, string | null>, key: string, fallback: boolean) => {
    const raw = meta.get(key);
    return raw === undefined || raw === null ? fallback : raw === "true";
};

export function writeSettings(db: DbClient, changes: Readonly<Record<string, string>>) {
    const meta = db.collection(ledgerCollections.appMeta);
    const updatedAt = Date.now();
    // One transaction, so every setting reaches the server in one push and a refusal rolls back together.
    const transaction = createTransaction<MetaRow>({
        mutationFn: async ({ transaction: pending }) => {
            await saveMeta(db, pending.mutations);
        },
    });
    transaction.mutate(() => {
        for (const [key, value] of Object.entries(changes)) {
            if (meta.has(key)) {
                meta.update(key, (draft) => {
                    draft.value = value;
                    draft.updatedAt = updatedAt;
                });
            } else {
                meta.insert({ key, updatedAt, value });
            }
        }
    });
    return transaction.when("settled");
}

export function useDisplayFormat() {
    const { showCents, use24HourClock } = useContext(LedgerSettingsContext);
    const numberLocale = useNumberLocale();
    return useMemo(
        () => ({
            clockTime: (time: string) => clockTime(time, use24HourClock),
            money: (amount: number, currency: string, sign?: "always" | "auto") =>
                money(amount, currency, sign, showCents, numberLocale),
            moneyGroups: (amount: number, currency: string, sign?: "always" | "auto") =>
                moneyGroups(amount, currency, sign, showCents, numberLocale),
            moneyFormat: (amount: number, currency: string, sign?: "always" | "auto") =>
                moneyFormat(amount, currency, sign, showCents),
        }),
        [numberLocale, showCents, use24HourClock]
    );
}

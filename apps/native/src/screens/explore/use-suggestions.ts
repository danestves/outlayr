import { and, count, countDistinct, eq, gte, isNull, lte } from "drizzle-orm";
import { Platform } from "react-native";

import { useDatabase } from "@/contexts/local-data-context";
import { useMeta } from "@/data/app-meta";
import { useCategoryBudgetCount } from "@/data/budgets";
import { DUE_WINDOW_DAYS } from "@/data/debts-due";
import { useInstallmentPlans } from "@/data/installments";
import { upcomingInstallments } from "@/data/installments-core";
import { useLiveValue } from "@/data/live-query";
import { useSavingsGoals } from "@/data/savings-goals";
import { useSubscriptionSuggestions } from "@/data/subscription-suggestions";
import { useNow } from "@/data/use-now";
import { useWalletState } from "@/data/use-wallet-state";
import { transactions } from "@/db/schema";
import { KEEP_FOR, recommendations } from "@/domain/explore";
import type { Signals } from "@/domain/explore";
import { addLocalDays, startOfLocalDay } from "@/domain/local-day";
import { useMirror } from "@/lib/lifecycle";
import { usePurchaseListener } from "@/lib/use-purchase-listener";
import { useAtomAction } from "@/state/use-atom-action";

import { rememberSelection, usePins } from "./preferences";

function useSignals(now: number): Signals {
    const db = useDatabase();
    const today = new Date(now);
    const start = new Date(today.getFullYear(), today.getMonth() - 5, 1);
    const history = useLiveValue(
        transactions,
        () =>
            db
                .select({ months: countDistinct(transactions.month), entries: count() })
                .from(transactions)
                .where(
                    and(
                        isNull(transactions.deletedAt),
                        isNull(transactions.feeForId),
                        isNull(transactions.transferId),
                        eq(transactions.income, false),
                        gte(transactions.date, start),
                        lte(transactions.date, today)
                    )
                ),
        (rows) => rows[0],
        [now]
    );
    const installments = useInstallmentPlans(db, now);
    const due = upcomingInstallments(installments, new Date(addLocalDays(now, DUE_WINDOW_DAYS)));
    const overdue = due.filter(({ standing }) => standing.row.dueDate.getTime() < startOfLocalDay(now)).length;
    const goals = useSavingsGoals(db, now);
    const active = goals.filter(({ exact, progress }) => exact && !progress.reached);
    const fraction = Math.max(0, ...active.map(({ progress }) => progress.fraction));
    const percentage = active.length === 0 ? 100 : Math.min(99, Math.floor(fraction * 100));
    const [listener] = usePurchaseListener();
    const wallet = useWalletState(db);
    const budgets = useCategoryBudgetCount(db) > 0;
    const subscriptions = useSubscriptionSuggestions(db, now).length;
    return {
        budgets,
        subscriptions,
        due: due.length - overdue,
        overdue,
        progress: goals.length === 0 ? null : percentage,
        wallet: Platform.OS === "android" ? listener.enabled : wallet.applePayOn || wallet.added,
        months: history?.months ?? 0,
        manual: (history?.entries ?? 0) >= 10,
    };
}

export function useSuggestions(visits: Readonly<Record<string, number>>) {
    const db = useDatabase();
    const now = useNow();
    const signals = useSignals(now);
    const pins = usePins();
    const previous = useMeta(db, "exploreSelection");
    const dismissed = useMeta(db, "exploreDismissed");
    const remember = useAtomAction(rememberSelection);
    const ids = recommendations(signals, { pins, visits, previous, dismissed }, now);
    const refresh =
        !previous || previous.at > now || now - previous.at >= KEEP_FOR || previous.ids.join(",") !== ids.join(",");
    useMirror([refresh, ids[0], ids[1], db], () => {
        if (refresh) {
            remember({ db, selection: { at: now, ids } });
        }
    });
    return { ids, signals };
}

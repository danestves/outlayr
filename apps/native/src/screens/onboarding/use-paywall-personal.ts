import { useDatabase } from "@/contexts/local-data-context";
import { useGlobalCurrency, useMeta } from "@/data/app-meta";
import { formatAmount } from "@/domain/money";
import { useDailySpend } from "@/hooks/use-daily-spend";
import { useLanguage, useTranslation } from "@/i18n/context";
import type { PaywallPersonal } from "@/screens/paywall/paywall-parts";

import { keepRowTitle, personalizedBandCopy } from "./paywall-personal";

/** The onboarding offer's copy, read from the ledger the plan already filled: goal, month and daily figure. */
export function useOnboardingPaywallPersonal(amount: number): PaywallPersonal | undefined {
    const db = useDatabase();
    const t = useTranslation();
    const { language } = useLanguage();
    const currency = useGlobalCurrency(db);
    const goal = useMeta(db, "moneyGoal");
    const waiting = useMeta(db, "onboardingWaitingAccounts");
    const { perDay } = useDailySpend(db, amount);

    if (goal === null) {
        return undefined;
    }
    const monthlyText = amount > 0 ? formatAmount(amount, currency, amount % 1 !== 0, language) : null;
    const dailyText = amount > 0 ? formatAmount(perDay, currency, false, language) : null;
    const copy = personalizedBandCopy(goal, { daily: dailyText, monthly: monthlyText });
    const keep = keepRowTitle(waiting.map((pick) => pick.label));
    return {
        heading: t(copy.heading, copy.headingParams),
        keep:
            keep === null
                ? undefined
                : {
                      detail: t("pro.v2.personal.keep.detail"),
                      domains: waiting.slice(0, 2).map((pick) => pick.domain),
                      title: t(keep.key, keep.params),
                  },
        sub: t(copy.sub, copy.subParams),
    };
}

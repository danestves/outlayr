import { useAutologUsage } from "@/data/autolog-cap";
import type { Database } from "@/db/client";
import type { PaywallTrigger } from "@/domain/paywall-trigger";
import { useTranslation } from "@/i18n/context";

import type { PaywallPersonal } from "./paywall-parts";

/** What the free pool is holding back right now, so the auto-log offer names it instead of the generic pitch. */
export function useAutologPersonal(db: Database, trigger: typeof PaywallTrigger.Type) {
    const t = useTranslation();
    const { access, waiting } = useAutologUsage(db);
    const personal: PaywallPersonal | undefined =
        trigger === "autolog" && access === "free" && waiting > 0
            ? { heading: t("pro.autolog.held.title", { count: waiting }), sub: t("pro.autolog.held.sub") }
            : undefined;
    return { personal, waiting };
}

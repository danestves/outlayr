import { useAtomMount } from "@effect/atom-react/Hooks";
import { RegistryContext } from "@effect/atom-react/RegistryContext";
import * as Cause from "effect/Cause";
import { useFocusEffect, useRouter } from "expo-router";
import { use, useRef, useState } from "react";

import { useDatabase } from "@/contexts/local-data-context";
import { entitlementAtom } from "@/contexts/revenuecat-context";
import { proSellable } from "@/hooks/use-pro-locked";
import { useTranslation } from "@/i18n/context";
import { useHaptics } from "@/lib/use-haptics";
import { SILENT } from "@/state/atom-command";
import { finishFirstRunCommand } from "@/state/lifecycle-commands";
import { finishOnboardingOfferCommand } from "@/state/onboarding-commands";
import { useAtomAction } from "@/state/use-atom-action";

export function useFinishOnboarding() {
    const db = useDatabase();
    const router = useRouter();
    const t = useTranslation();
    const haptics = useHaptics();
    const registry = use(RegistryContext);
    useAtomMount(entitlementAtom);
    const [failed, setFailed] = useState(false);
    const finishing = useRef(false);
    useFocusEffect(() => {
        finishing.current = false;
    });
    const onFailure = (cause: Cause.Cause<unknown>) => {
        console.error("Finishing onboarding failed", Cause.squash(cause));
        finishing.current = false;
        haptics("error");
        setFailed(true);
    };
    const finishFirstRun = useAtomAction(finishFirstRunCommand, { onFailure }, SILENT);
    const finishAsPro = useAtomAction(finishOnboardingOfferCommand, { onFailure }, SILENT);

    const finish = (amount?: number) => {
        if (finishing.current) {
            return;
        }
        finishing.current = true;
        // Read now, not at render: the plan calls this after a permission prompt and the receipt tearing off.
        const { kind } = registry.get(entitlementAtom);
        if (kind === "pro") {
            finishAsPro({ db, purchased: true });
        } else if (kind === "free" && proSellable()) {
            if (amount === undefined || amount <= 0) {
                router.push("/onboarding/pro");
                return;
            }
            router.push({ params: { amount: String(amount) }, pathname: "/onboarding/pro" });
        } else {
            finishFirstRun(db);
        }
    };

    return {
        clearFailed: () => setFailed(false),
        failed: failed ? t("onboarding.firstEntry.finishFailed") : null,
        finish,
    };
}

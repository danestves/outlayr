import { countBucket } from "@outlayr/money/count-bucket";
import { useFocusEffect, useLocalSearchParams } from "expo-router";

import { CloseToolbar } from "@/components/close-toolbar";
import { useDatabase } from "@/contexts/local-data-context";
import { paywallTriggerOf } from "@/domain/paywall-trigger";
import { posthog } from "@/lib/posthog";
import { Paywall } from "@/screens/paywall";
import { useAutologPersonal } from "@/screens/paywall/use-autolog-personal";
import { SILENT } from "@/state/atom-command";
import { markPaywallSeenCommand } from "@/state/settings-flow-commands";
import { useAtomAction } from "@/state/use-atom-action";

export default function PaywallScreen() {
    const db = useDatabase();
    const { trigger: triggerParam } = useLocalSearchParams<{ trigger?: string }>();
    const trigger = paywallTriggerOf(triggerParam);
    const { personal, waiting } = useAutologPersonal(db, trigger);
    const markSeen = useAtomAction(markPaywallSeenCommand, {}, SILENT);
    useFocusEffect(() => {
        posthog?.capture(
            "paywall_viewed",
            trigger === "autolog" ? { trigger, waiting: countBucket(waiting) } : { trigger }
        );
        markSeen(db);
    });
    return (
        <>
            <CloseToolbar placement="right" />
            <Paywall personal={personal} />
        </>
    );
}

import { useLocalData } from "@/contexts/local-data-context";
import { useMeta } from "@/data/app-meta";
import { activeProfileId, ledgerKey } from "@/lib/active-profile";
import { reportAnalyticsChoiceCommand } from "@/lib/analytics-choice";
import { useCloudAccount } from "@/lib/convex";
import { useMirror } from "@/lib/lifecycle";
import { crashReporter, posthog } from "@/lib/posthog";
import { SILENT } from "@/state/atom-command";
import { appAtomRegistry } from "@/state/atom-registry";
import { fireAtomCommand } from "@/state/use-atom-action";

export function useAnalyticsConsent() {
    const { db } = useLocalData();
    const share = useMeta(db, "shareAnalytics");
    const crash = useMeta(db, "shareCrashReports");
    const account = useCloudAccount();
    useMirror([db, share], () => {
        if (posthog === null || db === null) {
            return;
        }
        void (share ? posthog.optIn() : posthog.optOut());
    });
    useMirror([db, crash], () => {
        if (crashReporter === null || db === null) {
            return;
        }
        void (crash ? crashReporter.optIn() : crashReporter.optOut());
    });
    useMirror([db, share, account], () => {
        if (db !== null && account) {
            fireAtomCommand(
                appAtomRegistry,
                reportAnalyticsChoiceCommand,
                { profileId: ledgerKey(activeProfileId()), share },
                {},
                SILENT
            );
        }
    });
}

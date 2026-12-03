import { useRouter } from "expo-router";

import { IMPORT_PATHS } from "@/domain/import-paths";
import { appImportSession, useAppImportSession } from "@/lib/app-import-session";
import { useWhen } from "@/lib/lifecycle";

/** Mounted by the tab bar, which first run only reaches once it has handed over to the ledger. */
export function useResumedImport() {
    const router = useRouter();
    const { resume } = useAppImportSession();

    // A backup opened in Outlayr before the first run lands here, since the guard keeps the ledger's routes shut.
    useWhen(resume !== null, () => {
        if (appImportSession.takeResume()) {
            router.push(IMPORT_PATHS.ledger.open);
        }
    });
}

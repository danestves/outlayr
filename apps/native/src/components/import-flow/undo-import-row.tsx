import { Alert } from "react-native";

import { LinkRow } from "@/components/list/list-row";
import { useDatabase } from "@/contexts/local-data-context";
import { useLastImport } from "@/data/last-import";
import { tc } from "@/domain/app-import/count-labels";
import { formatTargetDate } from "@/domain/dates";
import { IMPORT_APP_NAMES } from "@/domain/import-apps";
import { useTranslation } from "@/i18n/context";
import { notifyFailure } from "@/lib/notify";
import { SILENT } from "@/state/atom-command";
import { undoImportCommand } from "@/state/ledger-commands";
import { useAtomAction } from "@/state/use-atom-action";

/** Shown under Settings › Data only while an import can still be taken back. */
export function UndoImportRow() {
    const db = useDatabase();
    const t = useTranslation();
    const last = useLastImport(db);
    const undo = useAtomAction(
        undoImportCommand,
        { onFailure: () => notifyFailure({ title: t("appImport.undo.failed") }) },
        SILENT
    );
    if (last === null) {
        return null;
    }
    const title =
        last.kind === "moneyManager"
            ? t("appImport.undo.row", { app: IMPORT_APP_NAMES[last.app ?? "moneyManager"] })
            : t("settings.import.undoRow");

    return (
        <LinkRow
            destructive
            detail={t("appImport.undo.rowDetail", {
                date: formatTargetDate(new Date(last.importedAt)),
                entries: tc(t, "appImport.count.entries", last.entries),
            })}
            icon="ArchiveRestore"
            noChevron
            onPress={() =>
                Alert.alert(t("appImport.undo.title"), t("appImport.undo.body"), [
                    { style: "cancel", text: t("common.cancel") },
                    {
                        onPress: () => undo({ db, kind: last.kind }),
                        style: "destructive",
                        text: t("appImport.undo.confirm"),
                    },
                ])
            }
            title={title}
        />
    );
}

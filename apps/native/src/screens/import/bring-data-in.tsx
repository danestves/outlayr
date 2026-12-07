import { useAtomValue } from "@effect/atom-react/Hooks";
import { useRouter } from "expo-router";
import { useRef, useState } from "react";

import { CategoryIconTile } from "@/components/category-icon-tile";
import { ImportSheet } from "@/components/import-sheet/import-sheet";
import type { ImportSheetHandle } from "@/components/import-sheet/import-sheet";
import { SettingsSection } from "@/components/list/list-row";
import { SettingsScreen } from "@/components/settings/settings-screen";
import { IMPORT_APP_NAMES } from "@/domain/import-apps";
import type { ImportFlowEvent } from "@/domain/import-flow";
import type { ImportSourceId } from "@/domain/import-sources";
import { useProEntitled } from "@/hooks/use-pro-locked";
import { useTranslation } from "@/i18n/context";
import { appImportSession } from "@/lib/app-import-session";
import { useAuthSession } from "@/lib/auth-session";
import { importDraftStore } from "@/lib/import-draft-store";
import { emailSupport } from "@/lib/support-link";
import { notionConnectionAtom } from "@/state/notion-commands";
import { useColors } from "@/theme/use-colors";

import { ImportRow } from "./components/import-row";
import { SourceLogo } from "./components/parts";
import { NotionSheet, notionWorkspace } from "./notion-sheet";
import type { NotionSheetHandle } from "./notion-sheet";
import { useImportPaths } from "./paths";

export function BringDataIn() {
    const router = useRouter();
    const t = useTranslation();
    const colors = useColors();
    const { paths } = useImportPaths();
    const csvSheet = useRef<ImportSheetHandle>(null);
    const notionSheet = useRef<NotionSheetHandle>(null);
    const { accountId, gate } = useAuthSession();
    const entitled = useProEntitled();
    const [attempt, setAttempt] = useState(0);
    const notion = useAtomValue(notionConnectionAtom({ accountId, attempt, entitled }));
    const workspace = notionWorkspace(notion);

    const openFileImport = (sourceId: ImportSourceId) => {
        if (importDraftStore.getSnapshot().flow.sourceId !== sourceId) {
            importDraftStore.clear();
        }
        const resume = importDraftStore.getResumeStep();
        if (resume === "source") {
            importDraftStore.dispatch({ sourceId, type: "sourceSelected" });
        }
        importDraftStore.setStep(resume === "source" ? "file" : resume);
        csvSheet.current?.present();
    };

    const importFromNotion = (event: ImportFlowEvent) => {
        importDraftStore.clear();
        importDraftStore.dispatch({ sourceId: "notion", type: "sourceSelected" });
        importDraftStore.dispatch(event);
        importDraftStore.setStep("file");
        csvSheet.current?.present();
    };

    const notionDetail = () => {
        if (workspace === null) {
            return t("appImport.sources.notionDetail");
        }
        return workspace.name === null
            ? t("appImport.notion.connected")
            : t("appImport.notion.connectedTo", { workspace: workspace.name });
    };

    const askForApp = () => emailSupport(t("appImport.sources.requestSubject"));

    return (
        <SettingsScreen>
            <SettingsSection title={t("appImport.sources.apps")}>
                <ImportRow
                    detail={t("appImport.sources.moneyManagerDetail")}
                    leading={<SourceLogo source="moneyManager" />}
                    onPress={() => {
                        appImportSession.selectApp("moneyManager");
                        router.push(paths.intro);
                    }}
                    testID="import-source-money-manager"
                    title={t("appImport.nav.moneyManager")}
                />
                <ImportRow
                    detail={t("appImport.sources.rialDetail")}
                    leading={<SourceLogo source="rial" />}
                    onPress={() => {
                        appImportSession.selectApp("rial");
                        router.push(paths.intro);
                    }}
                    testID="import-source-rial"
                    title={IMPORT_APP_NAMES.rial}
                />
                <ImportRow
                    detail={t("appImport.sources.tuCajaDetail")}
                    leading={<SourceLogo source="tuCaja" />}
                    onPress={() => {
                        appImportSession.selectApp("tuCaja");
                        router.push(paths.intro);
                    }}
                    testID="import-source-tu-caja"
                    title={IMPORT_APP_NAMES.tuCaja}
                />
                <ImportRow
                    detail={t("appImport.sources.bluecoinsDetail")}
                    leading={<SourceLogo source="bluecoins" />}
                    onPress={() => {
                        appImportSession.selectApp("bluecoins");
                        router.push(paths.intro);
                    }}
                    testID="import-source-bluecoins"
                    title={IMPORT_APP_NAMES.bluecoins}
                />
                <ImportRow
                    detail={t("appImport.sources.moneyProDetail")}
                    leading={<SourceLogo source="moneyPro" />}
                    onPress={() => {
                        appImportSession.selectApp("moneyPro");
                        router.push(paths.intro);
                    }}
                    testID="import-source-money-pro"
                    title={IMPORT_APP_NAMES.moneyPro}
                />
                <ImportRow
                    detail={notionDetail()}
                    leading={<SourceLogo source="notion" />}
                    onPress={() => {
                        if (gate === "unconfigured") {
                            openFileImport("notion");
                            return;
                        }
                        setAttempt((count) => count + 1);
                        notionSheet.current?.present();
                    }}
                    testID="import-source-notion"
                    title={t("appImport.sources.notion")}
                />
            </SettingsSection>
            <SettingsSection
                footer={t("appImport.sources.footer")}
                footerLink={{ label: t("appImport.sources.request"), onPress: askForApp }}
                title={t("appImport.sources.file")}
            >
                <ImportRow
                    detail={t("appImport.sources.csvDetail")}
                    leading={<CategoryIconTile color={colors.foreground} icon="Invoice03" size={32} type="solid" />}
                    onPress={() => openFileImport("csv")}
                    testID="import-source-csv"
                    title={t("appImport.sources.csv")}
                />
                <ImportRow
                    detail={t("appImport.sources.pdfDetail")}
                    leading={<CategoryIconTile color={colors.foreground} icon="Pdf01" size={32} type="solid" />}
                    onPress={() => openFileImport("pdf")}
                    testID="import-source-pdf"
                    title={t("appImport.sources.pdf")}
                />
            </SettingsSection>
            <ImportSheet ref={csvSheet} />
            <NotionSheet
                connection={notion}
                onImport={importFromNotion}
                onRefresh={() => setAttempt((count) => count + 1)}
                onUpload={() => openFileImport("notion")}
                ref={notionSheet}
            />
        </SettingsScreen>
    );
}

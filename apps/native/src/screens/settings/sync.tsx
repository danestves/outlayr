import * as Cause from "effect/Cause";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { LinkRow, SettingsSection, ToggleRow } from "@/components/list/list-row";
import { MonoLabel } from "@/components/mono-label";
import { AccountRow } from "@/components/settings/account-row";
import { SettingsScreen } from "@/components/settings/settings-screen";
import { Text } from "@/components/text";
import { useDisplaySettings } from "@/contexts/display-settings-context";
import { useDatabase } from "@/contexts/local-data-context";
import { useMeta } from "@/data/app-meta";
import { useSyncStatus } from "@/data/use-sync-status";
import { formatDayHeader, formatTime } from "@/domain/dates";
import { freeSyncWaiting } from "@/domain/free-sync";
import { RESUME_ADOPTION } from "@/domain/ledger-adoption";
import {
    effectiveCapabilityStatus,
    ownsSyncSwitch,
    syncLimitTrigger,
    syncPresentation,
    syncRunnable,
} from "@/domain/sync-status";
import { useOpenPaywall } from "@/hooks/use-pro-gate";
import { useProLocked } from "@/hooks/use-pro-locked";
import { useRegionCode } from "@/hooks/use-region-code";
import { useLanguage, useTranslation } from "@/i18n/context";
import { useAuthSession } from "@/lib/auth-session";
import { cloudRuntime } from "@/lib/cloud-runtime";
import { useLedgerAdoption } from "@/lib/ledger-adoption";
import { notifyFailure } from "@/lib/notify";
import { posthog } from "@/lib/posthog";
import { SILENT } from "@/state/atom-command";
import { runAdoptionCommand } from "@/state/lifecycle-commands";
import { optInFreeSyncCommand, setSyncEnabledCommand } from "@/state/sync-commands";
import { useAtomAction } from "@/state/use-atom-action";

const syncTracked = (on: boolean) => () => posthog?.capture("setting_changed", { enabled: on, setting: "sync" });

export function Sync() {
    const db = useDatabase();
    const t = useTranslation();
    const router = useRouter();
    const openPaywall = useOpenPaywall();
    const { language } = useLanguage();
    const { accountId } = useAuthSession();
    const { status } = useLedgerAdoption();
    const { enabled, heldByLimit, pending, signedOut, syncedAt } = useSyncStatus(db);
    const confirmedFree = useProLocked();
    const regionCode = useRegionCode();
    const freeSyncOptIn = useMeta(db, "freeSyncOptIn");
    const { use24Hour } = useDisplaySettings().state;
    const [busy, setBusy] = useState(false);
    const handlers = {
        onFailure: (cause: Cause.Cause<unknown>) => {
            console.error("Sync switch failed", Cause.squash(cause));
            notifyFailure({ body: t("settings.sync.failedBody"), title: t("settings.sync.failedTitle") });
        },
        onSettled: () => setBusy(false),
    };
    const setSyncEnabled = useAtomAction(setSyncEnabledCommand, { ...handlers, onSuccess: syncTracked(false) }, SILENT);
    const runAdoption = useAtomAction(runAdoptionCommand, { ...handlers, onSuccess: syncTracked(true) }, SILENT);
    const optIn = useAtomAction(optInFreeSyncCommand, { ...handlers, onSuccess: syncTracked(true) }, SILENT);

    const runnable = syncRunnable(enabled);
    const capability = effectiveCapabilityStatus({
        accountId,
        cloud: cloudRuntime === null ? "unconfigured" : "configured",
        local: false,
        pending,
        syncEnabled: runnable,
        syncedAt,
    });
    const owned = ownsSyncSwitch(capability.kind, status);
    const presentation = syncPresentation(capability.kind, { enabled, limit: heldByLimit, signedOut });
    // Opting in sets the flag and resumes, which is the one path that turns a settled device's sync back on.
    const waitingForOptIn = freeSyncWaiting({
        accountId,
        confirmedFree,
        optedIn: freeSyncOptIn,
        regionCode,
        syncEnabled: enabled,
    });

    const toggle = (next: boolean) => {
        setBusy(true);
        if (next && waitingForOptIn) {
            optIn({ accountId, db });
        } else if (next && accountId) {
            runAdoption({ accountId, actions: RESUME_ADOPTION, db });
        } else {
            setSyncEnabled({ db, enabled: false });
        }
    };

    return (
        <SettingsScreen>
            <View className="gap-1.5 pt-6">
                <MonoLabel>{t("settings.sync.eyebrow")}</MonoLabel>
                <Text className="font-sans-semibold text-foreground text-title">{t(presentation.title)}</Text>
                <Text className="text-muted text-subtitle pt-1 leading-snug">
                    {t(presentation.detail, { count: presentation.count ?? 0 })}
                </Text>
            </View>

            <SettingsSection
                footer={t(owned ? "settings.sync.footer" : "settings.sync.needsAccount")}
                title={t("settings.sync.section")}
            >
                {enabled && signedOut ? (
                    <LinkRow
                        icon="UserCircle"
                        onPress={() => router.push("/settings/account")}
                        title={t("settings.sync.signInAgain")}
                    />
                ) : (
                    <AccountRow />
                )}
                {owned ? (
                    <ToggleRow icon="Cloud" onValueChange={toggle} title={t("settings.sync.toggle")} value={enabled} />
                ) : null}
                {heldByLimit !== null && presentation.title === "settings.sync.overLimit" ? (
                    <LinkRow
                        icon="Sparkles"
                        onPress={() => openPaywall(syncLimitTrigger(heldByLimit))}
                        title={t("settings.sync.overLimit.cta")}
                    />
                ) : null}
            </SettingsSection>

            {busy ? <Text className="text-muted text-subtitle pt-2">{t("settings.sync.working")}</Text> : null}

            {capability.kind === "active" || (enabled && signedOut) ? (
                <SettingsSection title={t("settings.sync.statusSection")}>
                    <LinkRow icon="Cloud" title={t("settings.sync.waiting")} value={String(pending)} />
                    <LinkRow
                        icon="CalendarClock"
                        title={t("settings.sync.lastSynced")}
                        value={
                            syncedAt == null
                                ? t("settings.sync.neverSynced")
                                : `${formatDayHeader(syncedAt, undefined, language)} ${formatTime(syncedAt, use24Hour, language)}`
                        }
                    />
                </SettingsSection>
            ) : null}
        </SettingsScreen>
    );
}

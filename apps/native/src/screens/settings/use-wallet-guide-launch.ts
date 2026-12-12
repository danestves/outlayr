import * as Cause from "effect/Cause";

import { useDatabase } from "@/contexts/local-data-context";
import { useTranslation } from "@/i18n/context";
import type { AutologSurface } from "@/lib/autolog-events";
import { trackAutologSetup } from "@/lib/autolog-events";
import { notifyFailure } from "@/lib/notify";
import { SILENT } from "@/state/atom-command";
import { appAtomRegistry } from "@/state/atom-registry";
import {
    openBankShortcutCommand,
    openShortcutEditorCommand,
    openShortcutsAutomationsCommand,
} from "@/state/link-commands";
import { getWalletShortcutCommand } from "@/state/settings-flow-commands";
import { fireAtomCommand } from "@/state/use-atom-action";

export const openShortcuts = () =>
    fireAtomCommand(appAtomRegistry, openShortcutsAutomationsCommand, undefined, {}, SILENT);

export function useWalletGuideLaunch(surface: AutologSurface) {
    const db = useDatabase();
    const t = useTranslation();

    const getShortcut = (onLaunched: () => void) => {
        trackAutologSetup({ outcome: "started", surface, trigger: "wallet_shortcut" });
        fireAtomCommand(
            appAtomRegistry,
            getWalletShortcutCommand,
            db,
            {
                onFailure: (cause) => {
                    console.error("Opening the Wallet shortcut failed", Cause.squash(cause));
                    notifyFailure({ title: t("settings.wallet.get") });
                },
                onSuccess: onLaunched,
            },
            SILENT
        );
    };
    const getBankShortcut = (onLaunched: () => void) => {
        trackAutologSetup({ outcome: "started", surface, trigger: "bank_shortcut" });
        fireAtomCommand(
            appAtomRegistry,
            openBankShortcutCommand,
            undefined,
            {
                onFailure: (cause) => {
                    console.error("Opening the bank shortcut failed", Cause.squash(cause));
                    notifyFailure({ title: t("settings.wallet.bankGet") });
                },
                onSuccess: onLaunched,
            },
            SILENT
        );
    };
    const openBankStep = (index: number) => {
        if (index === 1) {
            fireAtomCommand(
                appAtomRegistry,
                openShortcutEditorCommand,
                t("settings.wallet.bankShortcutName"),
                {},
                SILENT
            );
            return;
        }
        openShortcuts();
    };

    return { getBankShortcut, getShortcut, openBankStep };
}

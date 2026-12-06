import { Alert } from "react-native";

import type { ToolbarAction } from "@/components/toolbar-action";
import { stackMenuActions } from "@/components/toolbar-menu";
import type { Account } from "@/data/accounts-core";
import type { Database } from "@/db/client";
import { interestRateText, readInterestRate } from "@/domain/interest-rate";
import { useLanguage, useTranslation } from "@/i18n/context";
import { notifyFailure } from "@/lib/notify";
import { updateAccountCommand } from "@/state/accounts-commands";
import { SILENT } from "@/state/atom-command";
import { useAtomAction } from "@/state/use-atom-action";

/** The numeric-edit pattern the person rename already uses: one alert with the current value prefilled. */
export function useInterestRateAction(account: Account, db: Database) {
    const t = useTranslation();
    const { language } = useLanguage();
    const updateAccount = useAtomAction(
        updateAccountCommand,
        { onFailure: () => notifyFailure({ title: t("accounts.error.saveFailed") }) },
        SILENT
    );

    const save = (interestRate: number | null) => updateAccount({ db, id: account.id, patch: { interestRate } });

    const edit = () => {
        const remove =
            account.interestRate === null
                ? []
                : [{ style: "destructive" as const, text: t("debts.interest.remove"), onPress: () => save(null) }];
        Alert.prompt(
            t("debts.interest.title"),
            undefined,
            [
                ...remove,
                { style: "cancel" as const, text: t("common.cancel") },
                {
                    onPress: (next?: string) => {
                        const rate = readInterestRate(next ?? "");
                        if (rate === undefined) {
                            Alert.alert(t("debts.interest.title"), t("debts.interest.invalid"));
                            return;
                        }
                        save(rate);
                    },
                    text: t("common.save"),
                },
            ],
            "plain-text",
            account.interestRate === null ? "" : interestRateText(account.interestRate, language),
            "decimal-pad"
        );
    };

    const item: ToolbarAction = {
        icon: "percent",
        id: "interest",
        label: t("debts.interest.title"),
        onPress: edit,
    };

    // `action` is the header's menu element for the Android build, which type-checks against this file.
    return { action: stackMenuActions([item]), dialog: null, item };
}

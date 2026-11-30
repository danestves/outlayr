import {
    AlertDialog,
    OutlinedTextField,
    Text as ComposeText,
    TextButton,
    useNativeState,
} from "@expo/ui/jetpack-compose";
import { fillMaxWidth } from "@expo/ui/jetpack-compose/modifiers";
import { Stack } from "expo-router";
import { useState } from "react";

import { MaterialHost } from "@/components/material-host";
import type { Account } from "@/data/accounts-core";
import type { Database } from "@/db/client";
import { interestRateText, readInterestRate } from "@/domain/interest-rate";
import { useLanguage, useTranslation } from "@/i18n/context";
import { notifyFailure } from "@/lib/notify";
import { updateAccountCommand } from "@/state/accounts-commands";
import { SILENT } from "@/state/atom-command";
import { useAtomAction } from "@/state/use-atom-action";

const TEXT_FONT = { fontFamily: "GoogleSansFlex_400Regular" } as const;
const TITLE_FONT = { ...TEXT_FONT, typography: "headlineSmall" } as const;
const LABEL_FONT = { fontFamily: "GoogleSansFlex_500Medium" } as const;

/** Android has no `Alert.prompt`, so the rate is edited in the dialog the rename already uses. */
export function useInterestRateAction(account: Account, db: Database) {
    const t = useTranslation();
    const [editing, setEditing] = useState(false);
    const updateAccount = useAtomAction(
        updateAccountCommand,
        { onFailure: () => notifyFailure({ title: t("accounts.error.saveFailed") }) },
        SILENT
    );

    const save = (interestRate: number | null) => {
        setEditing(false);
        updateAccount({ db, id: account.id, patch: { interestRate } });
    };

    return {
        action: (
            <Stack.Toolbar.MenuAction key="interest" onPress={() => setEditing(true)}>
                {t("debts.interest.title")}
            </Stack.Toolbar.MenuAction>
        ),
        dialog: editing ? (
            <InterestRateDialog account={account} onCancel={() => setEditing(false)} onSave={save} />
        ) : null,
    };
}

function InterestRateDialog({
    account,
    onCancel,
    onSave,
}: {
    account: Account;
    onCancel: () => void;
    onSave: (interestRate: number | null) => void;
}) {
    const t = useTranslation();
    const { language } = useLanguage();
    const [text, setText] = useState(
        account.interestRate === null ? "" : interestRateText(account.interestRate, language)
    );
    const native = useNativeState(text);
    const rate = readInterestRate(text);

    const submit = () => {
        if (rate !== undefined) {
            onSave(rate);
        }
    };

    return (
        <MaterialHost>
            <AlertDialog onDismissRequest={onCancel}>
                <AlertDialog.Title>
                    <ComposeText style={TITLE_FONT}>{t("debts.interest.title")}</ComposeText>
                </AlertDialog.Title>
                <AlertDialog.Text>
                    <OutlinedTextField
                        autoFocus
                        keyboardActions={{ onDone: submit }}
                        keyboardOptions={{ keyboardType: "decimal" }}
                        modifiers={[fillMaxWidth()]}
                        onValueChange={setText}
                        singleLine
                        textStyle={TEXT_FONT}
                        value={native}
                    >
                        <OutlinedTextField.Label>
                            <ComposeText style={LABEL_FONT}>{t("debts.interest.title")}</ComposeText>
                        </OutlinedTextField.Label>
                        <OutlinedTextField.Placeholder>
                            <ComposeText style={TEXT_FONT}>{t("debts.interest.empty")}</ComposeText>
                        </OutlinedTextField.Placeholder>
                        <OutlinedTextField.Suffix>
                            <ComposeText style={TEXT_FONT}>%</ComposeText>
                        </OutlinedTextField.Suffix>
                    </OutlinedTextField>
                    {account.interestRate === null ? null : (
                        <TextButton onClick={() => onSave(null)}>
                            <ComposeText style={LABEL_FONT}>{t("debts.interest.remove")}</ComposeText>
                        </TextButton>
                    )}
                </AlertDialog.Text>
                <AlertDialog.ConfirmButton>
                    <TextButton enabled={rate !== undefined} onClick={submit}>
                        <ComposeText style={LABEL_FONT}>{t("common.save")}</ComposeText>
                    </TextButton>
                </AlertDialog.ConfirmButton>
                <AlertDialog.DismissButton>
                    <TextButton onClick={onCancel}>
                        <ComposeText style={LABEL_FONT}>{t("common.cancel")}</ComposeText>
                    </TextButton>
                </AlertDialog.DismissButton>
            </AlertDialog>
        </MaterialHost>
    );
}

import {
    AlertDialog,
    OutlinedTextField,
    Text as ComposeText,
    TextButton,
    useNativeState,
} from "@expo/ui/jetpack-compose";
import { fillMaxWidth } from "@expo/ui/jetpack-compose/modifiers";
import { useState } from "react";

import { MaterialHost } from "@/components/material-host";
import { interestRateText, readInterestRate } from "@/domain/interest-rate";
import { useLanguage, useTranslation } from "@/i18n/context";

const TEXT_FONT = { fontFamily: "GoogleSansFlex_400Regular" } as const;
const TITLE_FONT = { ...TEXT_FONT, typography: "headlineSmall" } as const;
const LABEL_FONT = { fontFamily: "GoogleSansFlex_500Medium" } as const;

/** Android has no `Alert.prompt`, so the rate is edited in the dialog the debt screens use. */
export function useYieldRatePrompt(text: string, onSave: (text: string) => void) {
    const [editing, setEditing] = useState(false);

    return {
        dialog: editing ? (
            <YieldRateDialog
                current={text}
                onCancel={() => setEditing(false)}
                onSave={(next) => {
                    setEditing(false);
                    onSave(next);
                }}
            />
        ) : null,
        open: () => setEditing(true),
    };
}

function YieldRateDialog({
    current,
    onCancel,
    onSave,
}: {
    current: string;
    onCancel: () => void;
    onSave: (text: string) => void;
}) {
    const t = useTranslation();
    const { language } = useLanguage();
    const [text, setText] = useState(current);
    const native = useNativeState(text);
    const rate = readInterestRate(text);

    const submit = () => {
        if (rate !== undefined) {
            onSave(rate === null ? "" : interestRateText(rate, language));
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
                    {current === "" ? null : (
                        <TextButton onClick={() => onSave("")}>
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

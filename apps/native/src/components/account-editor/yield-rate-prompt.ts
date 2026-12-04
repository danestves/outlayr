import { Alert } from "react-native";

import { interestRateText, readInterestRate } from "@/domain/interest-rate";
import { useLanguage, useTranslation } from "@/i18n/context";

/** The numeric-edit the debt screens use, reused for an asset's yield. `text` is the `%` figure, `""` for none. */
export function useYieldRatePrompt(text: string, onSave: (text: string) => void) {
    const t = useTranslation();
    const { language } = useLanguage();

    const open = () => {
        const remove =
            text === ""
                ? []
                : [{ onPress: () => onSave(""), style: "destructive" as const, text: t("debts.interest.remove") }];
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
                        onSave(rate === null ? "" : interestRateText(rate, language));
                    },
                    text: t("common.save"),
                },
            ],
            "plain-text",
            text,
            "decimal-pad"
        );
    };

    return { dialog: null, open };
}

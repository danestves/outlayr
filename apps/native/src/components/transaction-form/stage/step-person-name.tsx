import { View } from "react-native";

import { TextInput } from "@/components/text";
import { useTranslation } from "@/i18n/context";
import { useColors } from "@/theme/use-colors";

interface StepPersonNameProps {
    onChange: (name: string) => void;
    onSubmit: () => void;
    value: string;
}

export function StepPersonName({ onChange, onSubmit, value }: StepPersonNameProps) {
    const t = useTranslation();
    const colors = useColors();

    return (
        <View className="border-border border-b pb-2">
            <TextInput
                accessibilityLabel={t("transaction.people.new")}
                autoCapitalize="words"
                autoCorrect={false}
                autoFocus
                className="font-sans-medium text-foreground text-[22px]"
                onChangeText={onChange}
                onSubmitEditing={onSubmit}
                placeholder={t("transaction.people.new")}
                placeholderTextColor={colors.muted}
                returnKeyType="done"
                selectionColor={colors.tint}
                value={value}
            />
        </View>
    );
}

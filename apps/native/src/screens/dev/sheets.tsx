import * as Schema from "effect/Schema";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { useRef } from "react";
import { View } from "react-native";

import { AiConsentPromptSheet } from "@/components/ai-consent";
import { PolicyNoticeSheetView } from "@/components/policy-notice-sheet";
import { UpdateSheetView } from "@/components/update-sheet";
import { TERMS_NOTICE_FIXTURE, UPDATE_FIXTURE } from "@/screens/dev/sheets-fixtures";

const SHEETS = ["terms", "update", "ai-consent"] as const;
const isSheet = Schema.is(Schema.Literals(SHEETS));

export function DevSheets() {
    const { sheet } = useLocalSearchParams<{ sheet?: string }>();
    const router = useRouter();
    const closing = useRef(false);
    if (!__DEV__ || !isSheet(sheet)) {
        return <Redirect href="/" />;
    }
    const close = () => {
        if (closing.current) {
            return;
        }
        closing.current = true;
        if (router.canGoBack()) {
            router.back();
        } else {
            router.replace("/");
        }
    };
    return (
        <View className="bg-background flex-1">
            {sheet === "terms" ? (
                <PolicyNoticeSheetView notices={[TERMS_NOTICE_FIXTURE]} onAcknowledge={close} open />
            ) : null}
            {sheet === "update" ? (
                <UpdateSheetView onApply={close} onDismiss={close} open state="idle" update={UPDATE_FIXTURE} />
            ) : null}
            {sheet === "ai-consent" ? <AiConsentPromptSheet onAnswer={close} open /> : null}
        </View>
    );
}

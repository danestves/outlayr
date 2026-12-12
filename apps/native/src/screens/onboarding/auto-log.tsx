import { useRouter } from "expo-router";
import { ScrollView, View } from "react-native";

import { AutoLogSourceRow } from "@/components/auto-log-source-row";
import { FirstRun } from "@/components/first-run";
import { useDatabase } from "@/contexts/local-data-context";
import { useGlobalCurrency } from "@/data/app-meta";
import { useAutoLogSources } from "@/hooks/use-auto-log-sources";
import { useBankTexts } from "@/hooks/use-bank-texts";
import { useRegionCode } from "@/hooks/use-region-code";
import { useTranslation } from "@/i18n/context";
import { setupStarted, trackAutologSetup } from "@/lib/autolog-events";
import { HAS_SHARED_SHORTCUT, resolveWalletGuidePath } from "@/screens/settings/wallet-guide";

import { OnboardingBankTexts } from "./bank-texts";
import { STEP_PROGRESS } from "./progress";

export function OnboardingAutoLog() {
    const db = useDatabase();
    const region = useRegionCode();
    const currency = useGlobalCurrency(db);
    const bankTexts = useBankTexts();

    if (bankTexts && (region === "VE" || currency === "VES")) {
        return <OnboardingBankTexts bankTexts={bankTexts} />;
    }
    return <AutoLogSources />;
}

function AutoLogSources() {
    const db = useDatabase();
    const router = useRouter();
    const t = useTranslation();
    const sources = useAutoLogSources(db, (guide) => {
        router.push({
            params: { path: guide === "wallet" ? resolveWalletGuidePath(HAS_SHARED_SHORTCUT) : guide },
            pathname: "/onboarding/auto-log-guide",
        });
    });
    const skipUnset = () => {
        for (const source of sources) {
            if (source.trigger !== undefined && !source.on && !setupStarted(source.trigger)) {
                trackAutologSetup({ outcome: "skipped", surface: "onboarding", trigger: source.trigger });
            }
        }
        router.push("/onboarding/spend");
    };

    return (
        <FirstRun
            action={{ label: t("common.continue"), onPress: skipUnset }}
            layout="stage"
            ori={{ pose: "idea" }}
            progress={STEP_PROGRESS["auto-log"]}
            title={t("onboarding.autoLog.title")}
        >
            <ScrollView alwaysBounceVertical={false} className="shrink grow-0">
                <View className="border-fr-rule border-t">
                    {sources.map((source) => (
                        <AutoLogSourceRow key={source.id} source={source} />
                    ))}
                </View>
            </ScrollView>
        </FirstRun>
    );
}

import * as Cause from "effect/Cause";
import { useRouter } from "expo-router";
import { useRef } from "react";
import { View } from "react-native";

import { FirstRun } from "@/components/first-run";
import { OutlayrMark } from "@/components/outlayr-mark";
import { Text } from "@/components/text";
import { cn } from "@/components/tw";
import { useDatabase } from "@/contexts/local-data-context";
import { useMeta } from "@/data/app-meta";
import { META } from "@/data/app-meta-registry";
import { formatTimeOfDay, REMINDER_EVENING, reminderTime } from "@/domain/reminder";
import { useTranslation } from "@/i18n/context";
import { SILENT } from "@/state/atom-command";
import { chooseFirstRunReminderCommand } from "@/state/settings-flow-commands";
import { useAtomAction } from "@/state/use-atom-action";

import { useFinishOnboarding } from "./finish";
import { STEP_PROGRESS } from "./progress";

const EVENING = reminderTime(REMINDER_EVENING, { hour: 20, minute: 0 });

/** Content only: the OS prompt waits for the first saved entry, since iOS never asks twice. */
function MockNotification({ body, back }: { body: string; back?: boolean }) {
    return (
        <View
            className={cn(
                "border-fr-rule bg-fr-card w-64 flex-row items-start gap-2.5 rounded-2xl border px-3.5 py-3",
                back && "-mb-10 scale-90 -rotate-1 opacity-55"
            )}
        >
            <OutlayrMark size={26} />
            <View className="flex-1 gap-0.5">
                <Text className="font-sans-semibold text-footnote text-fr-ink">Outlayr</Text>
                <Text className="text-footnote text-fr-muted">{body}</Text>
            </View>
        </View>
    );
}

export function OnboardingRhythm() {
    const db = useDatabase();
    const t = useTranslation();
    const router = useRouter();
    const shareAnalytics = useMeta(db, "shareAnalytics");
    const { clearFailed, failed } = useFinishOnboarding();
    const next = () => {
        if (shareAnalytics) {
            router.push("/onboarding/heard-from");
        } else if (META.shareAnalytics.default) {
            router.push("/onboarding/spend");
        } else {
            router.push("/onboarding/analytics");
        }
    };
    const choosing = useRef(false);
    const chooseReminder = useAtomAction(
        chooseFirstRunReminderCommand,
        {
            onFailure: (cause) => console.error("Saving the first-run reminder choice failed", Cause.squash(cause)),
            onSettled: () => {
                choosing.current = false;
                next();
            },
        },
        SILENT
    );

    const choose = (option: number | null) => {
        if (choosing.current) {
            return;
        }
        choosing.current = true;
        clearFailed();
        chooseReminder({ db, option });
    };
    const remind = () => choose(REMINDER_EVENING);
    const skip = () => choose(null);

    return (
        <FirstRun
            action={{
                label: t("onboarding.rhythm.remind", {
                    time: formatTimeOfDay(EVENING),
                }),
                onPress: remind,
            }}
            body={t("onboarding.rhythm.body")}
            error={failed}
            eyebrow={t("onboarding.rhythm.eyebrow")}
            object={
                <View className="items-center">
                    <MockNotification back body={t("onboarding.rhythm.notifYesterday")} />
                    <MockNotification body={t("onboarding.rhythm.notifToday")} />
                </View>
            }
            progress={STEP_PROGRESS.rhythm}
            skip={{ label: t("onboarding.rhythm.none"), onPress: skip }}
            title={t("onboarding.rhythm.title")}
        />
    );
}

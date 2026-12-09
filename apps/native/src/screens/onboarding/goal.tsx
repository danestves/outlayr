import { HugeiconsIcon } from "@hugeicons/react-native";
import * as Cause from "effect/Cause";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import Animated, { Keyframe, LinearTransition, ReduceMotion, useReducedMotion } from "react-native-reanimated";
import { useCSSVariable } from "uniwind";

import { FirstRun } from "@/components/first-run";
import { FirstRunCheck } from "@/components/first-run-check";
import { EASE_OUT, riseEntering } from "@/components/first-run-motion";
import { settingsIcon } from "@/components/settings/settings-icons";
import type { SettingsIconName } from "@/components/settings/settings-icons";
import { Text } from "@/components/text";
import { useDatabase } from "@/contexts/local-data-context";
import { useMeta } from "@/data/app-meta";
import type { MoneyGoal } from "@/domain/money-goal";
import type { TranslationKey } from "@/i18n/catalog";
import { useTranslation } from "@/i18n/context";
import { useHaptics } from "@/lib/use-haptics";
import { SILENT } from "@/state/atom-command";
import { setMoneyGoalCommand } from "@/state/onboarding-commands";
import { useAtomAction } from "@/state/use-atom-action";

import { LiveReceipt } from "./live-receipt";
import { STEP_PROGRESS } from "./progress";
import { GOAL_VALUE } from "./receipt-parts";

interface GoalRow {
    answer: TranslationKey;
    icon: SettingsIconName;
    label: TranslationKey;
    value: MoneyGoal;
}

const GOALS: readonly GoalRow[] = [
    {
        answer: "onboarding.goal.answer.track",
        icon: "ChartBarIncreasing",
        label: "onboarding.goal.option.track",
        value: "track",
    },
    {
        answer: "onboarding.goal.answer.spendLess",
        icon: "Wallet01",
        label: "onboarding.goal.option.spendLess",
        value: "spendLess",
    },
    {
        answer: "onboarding.goal.answer.save",
        icon: "Coins01",
        label: "onboarding.goal.option.save",
        value: "save",
    },
    {
        answer: "onboarding.goal.answer.payDebt",
        icon: "CreditCard",
        label: "onboarding.goal.option.payDebt",
        value: "payDebt",
    },
];

const ROW_MOVE = LinearTransition.duration(220).easing(EASE_OUT);
const ANSWER_RISE = new Keyframe({
    0: { opacity: 0, transform: [{ translateY: 6 }] },
    100: { easing: EASE_OUT, opacity: 1, transform: [{ translateY: 0 }] },
})
    .duration(350)
    .delay(200)
    .reduceMotion(ReduceMotion.System);

export function OnboardingGoal() {
    const db = useDatabase();
    const router = useRouter();
    const t = useTranslation();
    const haptics = useHaptics();
    const reduced = useReducedMotion();
    const stored = useMeta(db, "moneyGoal");
    const { edit } = useLocalSearchParams<{ edit?: string }>();
    const editing = edit === "1";
    const [picked, setPicked] = useState<MoneyGoal | null>(stored);
    const [hop, setHop] = useState(0);
    const choosing = useRef(false);
    // SAFETY: declared in global.css for both schemes, so it always resolves.
    const [ink] = useCSSVariable(["--color-fr-ink"]) as [string];

    useFocusEffect(() => {
        choosing.current = false;
    });

    const chooseGoal = useAtomAction(
        setMoneyGoalCommand,
        {
            onFailure: (cause) => {
                console.error("Saving the onboarding goal failed", Cause.squash(cause));
                choosing.current = false;
            },
            onSuccess: () => {
                if (editing) {
                    router.back();
                    return;
                }
                router.push("/onboarding/money");
            },
        },
        SILENT
    );

    const pick = (goal: MoneyGoal) => {
        setPicked(goal);
        setHop((count) => count + 1);
        haptics("selection");
    };

    const next = () => {
        if (picked === null || choosing.current) {
            return;
        }
        choosing.current = true;
        chooseGoal({ db, goal: picked, source: "onboarding" });
    };

    const pose = picked === null ? "thinking" : "happy";
    const liveGoal = picked === null ? "" : t(GOAL_VALUE[picked]);

    return (
        <FirstRun
            action={{ disabled: picked === null, label: t("common.continue"), onPress: next }}
            aside={<LiveReceipt live={{ value: liveGoal }} ori={{ hop, pose }} through="goal" />}
            layout="stage"
            ori={{ hop, pose }}
            progress={STEP_PROGRESS.goal}
            staggered
            title={t("onboarding.goal.title")}
        >
            <ScrollView alwaysBounceVertical={false} className="shrink grow-0">
                <View className="border-fr-rule border-t">
                    {GOALS.map((goal, index) => {
                        const selected = picked === goal.value;
                        return (
                            <Animated.View
                                entering={riseEntering(2 + index, reduced)}
                                key={goal.value}
                                layout={reduced ? undefined : ROW_MOVE}
                            >
                                <Pressable
                                    accessibilityRole="radio"
                                    accessibilityState={{ checked: selected }}
                                    className="border-fr-rule flex-row items-center gap-3 border-b py-3.5 active:opacity-60"
                                    onPress={() => pick(goal.value)}
                                >
                                    <View className="w-6 items-center">
                                        <HugeiconsIcon icon={settingsIcon(goal.icon)} color={ink} size={22} />
                                    </View>
                                    <View className="flex-1">
                                        <Text className="text-body text-fr-ink">{t(goal.label)}</Text>
                                        {selected ? (
                                            <Animated.View entering={ANSWER_RISE}>
                                                <Text className="text-footnote text-fr-muted pt-0.5 leading-snug">
                                                    {t(goal.answer)}
                                                </Text>
                                            </Animated.View>
                                        ) : null}
                                    </View>
                                    <FirstRunCheck checked={selected} variant="radio" />
                                </Pressable>
                            </Animated.View>
                        );
                    })}
                </View>
            </ScrollView>
        </FirstRun>
    );
}

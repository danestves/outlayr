import { BUDGET_TYPE } from "@outlayr/money/budget-window";
import * as Cause from "effect/Cause";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import Animated, {
    interpolate,
    useAnimatedReaction,
    useAnimatedStyle,
    useReducedMotion,
    useSharedValue,
    withDelay,
    withSequence,
    withSpring,
    withTiming,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";
import { useCSSVariable } from "uniwind";

import { FlowAmount } from "@/components/amount-text";
import { FirstRun, SHORT_SCREEN_HEIGHT } from "@/components/first-run";
import { EASE_OUT } from "@/components/first-run-motion";
import { Ori } from "@/components/ori";
import { FontScaleCapContext, Text } from "@/components/text";
import { useDisplaySettings } from "@/contexts/display-settings-context";
import { useDatabase } from "@/contexts/local-data-context";
import { useGlobalCurrency } from "@/data/app-meta";
import { formatSentenceDate } from "@/domain/dates";
import { currencySymbol, symbolPrefix } from "@/domain/money";
import { numpadToNumber } from "@/domain/numpad";
import { formatTimeOfDay, REMINDER_EVENING, reminderTime } from "@/domain/reminder";
import { LARGEST_STANDARD_FONT_SCALE } from "@/hooks/use-accessibility-text-size";
import { useDailySpend } from "@/hooks/use-daily-spend";
import { useLanguage, useTranslation } from "@/i18n/context";
import { useOnChange, useOnMount } from "@/lib/lifecycle";
import { useHaptics } from "@/lib/use-haptics";
import { SILENT } from "@/state/atom-command";
import { askForReminderCommand, saveOnboardingPlanCommand } from "@/state/onboarding-commands";
import { useAtomAction } from "@/state/use-atom-action";
import { useAtomCommand } from "@/state/use-atom-command";
import { useIsDark } from "@/theme/use-is-dark";

import { useFinishOnboarding } from "./finish";
import { STEP_PROGRESS } from "./progress";
import { DashedRule, ReceiptHeader, ReceiptRow, RECEIPT_SLOT_HEIGHT, useReceiptLines } from "./receipt-parts";

const SLOT_MS = 240;
const PRINT_START_MS = 380;
const PAPER_STEP_MS = 120;
const PAPER_PAUSE_MS = 70;
const PAPER_STEPS = 5;
const RIP_MS = 160;
const FALL_MS = 320;
const ORI_SIZE = 96;
const ORI_SIZE_SHORT = 72;
const EVENING = reminderTime(REMINDER_EVENING, { hour: 20, minute: 0 });
const TEETH = 8;
const TOOTH_DEPTH = 8;

function tornPath(): string {
    const width = 200;
    const step = width / TEETH;
    let path = `M0 0 H${width}`;
    for (let tooth = 0; tooth < TEETH; tooth += 1) {
        const edge = width - tooth * step;
        path += ` L${edge - step / 2} ${TOOTH_DEPTH} L${edge - step} 0`;
    }
    return `${path} Z`;
}

const TORN_PATH = tornPath();

const paperStep = (step: number) => withTiming(step / PAPER_STEPS, { duration: PAPER_STEP_MS, easing: EASE_OUT });

function totalFontSize(value: number): number {
    if (value >= 1_000_000) {
        return 40;
    }
    if (value >= 10_000) {
        return 50;
    }
    if (value >= 1000) {
        return 64;
    }
    return 76;
}

function TornFoot({ paper }: { paper: string }) {
    return (
        <Svg height={TOOTH_DEPTH} preserveAspectRatio="none" viewBox={`0 0 200 ${TOOTH_DEPTH}`} width="100%">
            <Path d={TORN_PATH} fill={paper} />
        </Svg>
    );
}

export function OnboardingPlan() {
    const db = useDatabase();
    const router = useRouter();
    const t = useTranslation();
    const { language } = useLanguage();
    const haptics = useHaptics();
    const reduced = useReducedMotion();
    const dark = useIsDark();
    const { fontScale, height } = useWindowDimensions();
    const { use24Hour } = useDisplaySettings().state;
    const { amount: rawAmount, currency: retypedIn } = useLocalSearchParams<{ amount?: string; currency?: string }>();
    const currency = useGlobalCurrency(db);
    const [typedIn] = useState(currency);
    // A figure typed in one currency says nothing in another, so editing the currency asks for it again.
    const amount = (retypedIn ?? typedIn) === currency ? numpadToNumber(rawAmount ?? "") : 0;
    const hasAmount = amount > 0;
    const daily = useDailySpend(db, amount);
    const { firstLabel, firstValue, goalValue, monthValue, moneyValue } = useReceiptLines({
        amount,
        typed: numpadToNumber(rawAmount ?? "") > 0,
    });
    const { clearFailed, failed, finish } = useFinishOnboarding();
    // SAFETY: both are declared in global.css for both schemes, so they always resolve.
    const [paper, ink] = useCSSVariable(["--color-fr-paper", "--color-fr-paper-ink"]) as [string, string];

    const [reminderOn, setReminderOn] = useState(true);
    const [busy, setBusy] = useState(false);
    const [saveFailed, setSaveFailed] = useState(false);
    const [hop, setHop] = useState(0);
    const [revealed, setRevealed] = useState(reduced);
    const saving = useRef(false);
    const settled = useRef(false);
    const askReminder = useAtomCommand(askForReminderCommand);

    const print = useSharedValue(reduced ? 1 : 0);
    const slotScale = useSharedValue(reduced ? 1 : 0.6);
    const tear = useSharedValue(0);

    useOnMount(() => {
        if (reduced) {
            return;
        }
        slotScale.set(withTiming(1, { duration: SLOT_MS, easing: EASE_OUT }));
        print.set(
            withDelay(
                PRINT_START_MS,
                withSequence(
                    paperStep(1),
                    withDelay(PAPER_PAUSE_MS, paperStep(2)),
                    withDelay(PAPER_PAUSE_MS, paperStep(3)),
                    withDelay(PAPER_PAUSE_MS, paperStep(4)),
                    withDelay(PAPER_PAUSE_MS, paperStep(5))
                )
            )
        );
    });

    useFocusEffect(() => {
        saving.current = false;
        setBusy(false);
        tear.set(0);
        return () => {
            saving.current = false;
        };
    });
    useOnChange([failed], ([message]) => {
        if (message) {
            saving.current = false;
            setBusy(false);
            tear.set(withSpring(0, { dampingRatio: 0.7, duration: 320 }));
        }
    });

    const complete = () => {
        if (settled.current) {
            return;
        }
        settled.current = true;
        haptics("success");
        setHop((count) => count + 1);
        setRevealed(true);
    };
    useAnimatedReaction(
        () => print.get() >= 0.999,
        (done) => {
            if (done) {
                scheduleOnRN(complete);
            }
        }
    );

    const jump = () => {
        if (reduced) {
            complete();
            return;
        }
        print.set(withTiming(1, { duration: PAPER_STEP_MS, easing: EASE_OUT }));
    };
    const interact = (run: () => void) => () => {
        if (saving.current) {
            return;
        }
        if (settled.current) {
            run();
            return;
        }
        jump();
    };

    const printStyle = useAnimatedStyle(() => ({ transform: [{ translateY: `${(print.get() - 1) * 100}%` }] }));
    const tearStyle = useAnimatedStyle(() => ({
        opacity: interpolate(tear.get(), [1, 2], [1, 0], "clamp"),
        transform: [
            { translateY: interpolate(tear.get(), [0, 1, 2], [0, 14, 130]) },
            { rotate: `${interpolate(tear.get(), [0, 1, 2], [0, 1.2, 4])}deg` },
        ],
    }));
    const slotStyle = useAnimatedStyle(() => ({ transform: reduced ? [] : [{ scaleX: slotScale.get() }] }));

    const savePlan = useAtomAction(
        saveOnboardingPlanCommand,
        {
            onFailure: (cause) => {
                console.error("Saving the onboarding plan failed", Cause.squash(cause));
                saving.current = false;
                setBusy(false);
                tear.set(withSpring(0, { dampingRatio: 0.7, duration: 320 }));
                setSaveFailed(true);
            },
            onSuccess: () => {
                if (saving.current) {
                    finish(amount);
                }
            },
        },
        SILENT
    );

    const persist = (reminder: number | null) => {
        // Leaving the screen mid-tear calls it off.
        if (!saving.current) {
            return;
        }
        savePlan({
            budget: hasAmount ? { amount, type: BUDGET_TYPE.month } : null,
            db,
            reminder,
        });
    };

    const open = async () => {
        if (saving.current) {
            return;
        }
        clearFailed();
        setSaveFailed(false);
        saving.current = true;
        setBusy(true);
        let reminder: number | null = reminderOn ? REMINDER_EVENING : null;
        if (reminderOn) {
            const asked = await askReminder(undefined);
            if (!saving.current) {
                return;
            }
            if (AsyncResult.isSuccess(asked) && (asked.value === "denied" || asked.value === "undetermined")) {
                reminder = null;
                setReminderOn(false);
            }
        }
        if (reduced) {
            persist(reminder);
            return;
        }
        haptics("medium");
        tear.set(
            withSequence(
                withTiming(1, { duration: RIP_MS, easing: EASE_OUT }),
                withTiming(2, { duration: FALL_MS, easing: EASE_OUT }, (finished) => {
                    if (finished) {
                        scheduleOnRN(persist, reminder);
                    }
                })
            )
        );
    };

    const totalSize =
        totalFontSize(hasAmount ? daily.perDay : daily.spentToday) *
        Math.min(1, LARGEST_STANDARD_FONT_SCALE / fontScale);
    const until = t("onboarding.plan.until", {
        date: formatSentenceDate(daily.periodEnd, language),
    });
    let total = 0;
    if (revealed) {
        total = hasAmount ? daily.perDay : daily.spentToday;
    }
    const shadow = dark
        ? undefined
        : {
              elevation: 2,
              shadowColor: "#000000",
              shadowOffset: { height: 6, width: 0 },
              shadowOpacity: 0.08,
              shadowRadius: 12,
          };

    return (
        <FirstRun
            action={{ disabled: busy, label: t("onboarding.bankLinked.action"), onPress: open }}
            error={saveFailed ? t("onboarding.reveal.saveFailed") : failed}
            layout="plain"
            progress={STEP_PROGRESS.plan}
        >
            <ScrollView alwaysBounceVertical={false} className="flex-1" contentContainerClassName="grow justify-center">
                <View className="items-center">
                    <Ori
                        drop
                        hop={hop}
                        pose="celebrating"
                        size={height < SHORT_SCREEN_HEIGHT ? ORI_SIZE_SHORT : ORI_SIZE}
                    />
                    <Animated.View
                        className="bg-fr-ink w-full rounded-full"
                        style={[{ height: RECEIPT_SLOT_HEIGHT }, slotStyle]}
                    />
                </View>
                <FontScaleCapContext value={LARGEST_STANDARD_FONT_SCALE}>
                    <Animated.View className="mx-2" style={tearStyle}>
                        <Pressable
                            accessible={false}
                            className="overflow-hidden pb-5"
                            onPress={() => (settled.current ? undefined : jump())}
                        >
                            <Animated.View style={printStyle}>
                                <View className="bg-fr-paper px-4 pt-4" style={shadow}>
                                    <ReceiptHeader label={t("onboarding.plan.title")} />
                                    <View className="py-2">
                                        <DashedRule ink={ink} />
                                    </View>
                                    <ReceiptRow
                                        accessibilityLabel={t("onboarding.plan.edit", {
                                            line: t("onboarding.plan.goal"),
                                        })}
                                        iconColor={ink}
                                        label={t("onboarding.plan.goal")}
                                        onPress={interact(() => router.push("/onboarding/goal?edit=1"))}
                                        value={goalValue}
                                    />
                                    <ReceiptRow
                                        accessibilityLabel={t("onboarding.plan.edit", {
                                            line: t("onboarding.plan.money"),
                                        })}
                                        iconColor={ink}
                                        label={t("onboarding.plan.money")}
                                        onPress={interact(() => router.push("/onboarding/money?edit=1"))}
                                        value={moneyValue}
                                    />
                                    {firstLabel === null || firstValue === null ? null : (
                                        <ReceiptRow iconColor={ink} label={firstLabel} value={firstValue} />
                                    )}
                                    {monthValue === null ? null : (
                                        <ReceiptRow
                                            accessibilityLabel={t("onboarding.plan.edit", {
                                                line: t("onboarding.plan.month"),
                                            })}
                                            iconColor={ink}
                                            label={t("onboarding.plan.month")}
                                            onPress={interact(() =>
                                                router.push({
                                                    params: { amount: String(amount), edit: "1" },
                                                    pathname: "/onboarding/spend",
                                                })
                                            )}
                                            value={monthValue}
                                        />
                                    )}
                                    <ReceiptRow
                                        accessibilityLabel={t("onboarding.plan.edit", {
                                            line: t("onboarding.plan.reminder"),
                                        })}
                                        iconColor={ink}
                                        label={t("onboarding.plan.reminder")}
                                        onPress={interact(() => setReminderOn((on) => !on))}
                                        value={
                                            reminderOn ? formatTimeOfDay(EVENING, use24Hour, language) : t("common.off")
                                        }
                                    />
                                    <View className="gap-0.5 pt-3">
                                        <View style={{ backgroundColor: ink, height: 1 }} />
                                        <View style={{ backgroundColor: ink, height: 1 }} />
                                    </View>
                                    <View className="flex-row flex-wrap justify-between gap-x-3 pt-3">
                                        <Text className="text-fr-paper-ink font-mono text-[13px] uppercase">
                                            {hasAmount ? t("onboarding.plan.perDay") : t("onboarding.plan.spentToday")}
                                        </Text>
                                        {hasAmount ? (
                                            <Text className="text-fr-paper-ink font-mono text-[13px] uppercase">
                                                {until}
                                            </Text>
                                        ) : null}
                                    </View>
                                    <FlowAmount
                                        amount={total}
                                        className="text-fr-paper-total font-sans-semibold tabular-nums"
                                        code={currency}
                                        prefix={symbolPrefix(currencySymbol(currency))}
                                        showCents={false}
                                        size={totalSize}
                                        still={reduced}
                                    />
                                </View>
                                <TornFoot paper={paper} />
                            </Animated.View>
                        </Pressable>
                    </Animated.View>
                </FontScaleCapContext>
            </ScrollView>
        </FirstRun>
    );
}

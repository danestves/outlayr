import Camera01Icon from "@hugeicons-pro/core-stroke-rounded/Camera01Icon";
import Wallet01Icon from "@hugeicons-pro/core-stroke-rounded/Wallet01Icon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import type { IconSvgElement } from "@hugeicons/react-native";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { Button } from "panelui-native/components/button";
import { useState } from "react";
import { ScrollView, useWindowDimensions, View } from "react-native";
import { useCSSVariable } from "uniwind";

import { AmountNumpad } from "@/components/amount-numpad";
import { CategoryIcon } from "@/components/category-icon";
import { FIRST_RUN_KEYPAD, FirstRun, SHORT_SCREEN_HEIGHT, UnlessAside } from "@/components/first-run";
import { Ori } from "@/components/ori";
import { Sentence } from "@/components/sentence/sentence";
import { SentenceValue } from "@/components/sentence/sentence-value";
import { Text } from "@/components/text";
import { StepCategory } from "@/components/transaction-form/stage/step-category";
import { cn } from "@/components/tw";
import { useDatabase } from "@/contexts/local-data-context";
import { useGlobalCurrency } from "@/data/app-meta";
import { useCategoriesByNamespace } from "@/data/categories";
import { formatAmount, minorUnitsFor } from "@/domain/money";
import { useAiGate } from "@/hooks/use-ai-gate";
import { useFirstEntryDraft } from "@/hooks/use-first-entry-draft";
import { useFirstLineDoors } from "@/hooks/use-first-line-doors";
import { useLanguage, useTranslation } from "@/i18n/context";
import { authClient } from "@/lib/auth-client";
import { useOnChange, useWhen } from "@/lib/lifecycle";
import { posthog } from "@/lib/posthog";
import { useColors } from "@/theme/use-colors";

import type { FirstEntrySeed } from "./first-entry-seed";
import { LiveReceipt } from "./live-receipt";
import { STEP_PROGRESS } from "./progress";
import { holdScanForSignIn, scanHeldForSignIn } from "./scan-sign-in";
import { ScanSignInSheet } from "./scan-sign-in-sheet";

type Door = "auto" | "scan" | "type";

function captureDoor(door: Door) {
    posthog?.capture("onboarding_first_line", { door });
}

export function OnboardingFirstEntry() {
    const seed = useLocalSearchParams<FirstEntrySeed & { scanned?: string }>();
    // A scan that saved the expense returns here only to move on, so Back from Spend skips this form.
    if (seed.scanned === "1") {
        return <Redirect href="/onboarding/spend" />;
    }
    // A scan hands its draft back through these params, so the form starts over from it.
    return <FirstEntryStep key={`${seed.amount}|${seed.categoryId}|${seed.merchant}`} seed={seed} />;
}

function FirstEntryStep({ seed }: { seed: FirstEntrySeed }) {
    const db = useDatabase();
    const router = useRouter();
    const t = useTranslation();
    const { language } = useLanguage();
    const colors = useColors();
    const currency = useGlobalCurrency(db);
    const categories = useCategoriesByNamespace(db, false);
    const doors = useFirstLineDoors();
    const gate = useAiGate();
    const [step, setStep] = useState<"amount" | "category">("amount");
    const [signInOpen, setSignInOpen] = useState(false);
    const { height } = useWindowDimensions();
    const [hop, setHop] = useState(0);
    // SAFETY: declared in global.css for both schemes, so it always resolves.
    const [ink] = useCSSVariable(["--color-fr-ink"]) as [string];
    const { amount, category, clearFailure, failed, figure, ready, save, saving, setAmount, setPickedId } =
        useFirstEntryDraft({
            categories,
            currency,
            db,
            onSaved: () => router.replace("/onboarding/spend"),
            seed,
            source: "onboarding",
        });

    const hasAmount = figure > 0;
    useOnChange([hasAmount], ([now], [before]) => {
        if (now && !before) {
            if (hop === 0) {
                captureDoor("type");
            }
            setHop((count) => count + 1);
        }
    });

    const typeInstead = () => {
        holdScanForSignIn(false);
        setSignInOpen(false);
    };
    useWhen(gate === "signed-in" && scanHeldForSignIn(), () => {
        if (!scanHeldForSignIn()) {
            return;
        }
        holdScanForSignIn(false);
        setSignInOpen(false);
        router.push("/onboarding/scan");
    });

    const openScan = () => {
        captureDoor("scan");
        if (gate === "signed-in" || authClient === null) {
            router.push("/onboarding/scan");
            return;
        }
        setSignInOpen(true);
    };

    const later = () => {
        if (saving) {
            return;
        }
        clearFailure();
        posthog?.capture("onboarding_first_entry", { outcome: "skipped" });
        router.push("/onboarding/spend");
    };

    const liveEntry = hasAmount ? formatAmount(figure, currency, true, language) : "";

    return (
        <>
            <FirstRun
                action={{
                    disabled: !ready || saving,
                    label: t("common.save"),
                    onPress: save,
                }}
                aside={
                    <LiveReceipt
                        live={{ label: category?.name ?? undefined, value: liveEntry }}
                        ori={{ hop, pose: hasAmount ? "idea" : "thinking" }}
                        through="entry"
                    />
                }
                error={failed ? t("transaction.save.failedBody") : null}
                layout="plain"
                progress={STEP_PROGRESS["first-entry"]}
                skip={{ label: t("onboarding.firstEntry.later"), onPress: later }}
                title={t("onboarding.firstEntry.title")}
            >
                <ScrollView alwaysBounceVertical={false} className="flex-1" contentContainerClassName="grow gap-5">
                    <View className={cn("grow gap-5", height >= SHORT_SCREEN_HEIGHT && "pt-8")}>
                        <View className="flex-row items-end gap-3">
                            <UnlessAside>
                                <Ori hop={hop} pose={hasAmount ? "idea" : "thinking"} size={84} />
                            </UnlessAside>
                            <View className="flex-1">
                                <Sentence<"amount" | "category">
                                    slots={{
                                        amount: (
                                            <SentenceValue
                                                accessibilityLabel={t("transaction.field.amount")}
                                                active={step === "amount"}
                                                figure={{ amount: figure, code: currency }}
                                                onPress={() => setStep("amount")}
                                                swapKey="amount"
                                                value={formatAmount(figure, currency, true, language)}
                                            />
                                        ),
                                        category:
                                            category === null ? null : (
                                                <SentenceValue
                                                    accessibilityLabel={t("transaction.field.category")}
                                                    active={step === "category"}
                                                    onPress={() => setStep("category")}
                                                    value={category.name ?? ""}
                                                >
                                                    <CategoryIcon
                                                        color={category.color ?? colors.foreground}
                                                        name={category.icon}
                                                        size={20}
                                                    />
                                                </SentenceValue>
                                            ),
                                    }}
                                    template={t("onboarding.firstEntry.sentence")}
                                />
                            </View>
                        </View>
                        {doors.auto || doors.scan ? (
                            <View className="flex-row flex-wrap justify-center gap-x-5 gap-y-2">
                                {doors.scan ? (
                                    <DoorButton
                                        color={ink}
                                        icon={Camera01Icon}
                                        label={t("onboarding.firstEntry.scan")}
                                        onPress={openScan}
                                    />
                                ) : null}
                                {doors.auto ? (
                                    <DoorButton
                                        color={ink}
                                        icon={Wallet01Icon}
                                        label={t("onboarding.firstEntry.auto")}
                                        onPress={() => {
                                            captureDoor("auto");
                                            router.push("/onboarding/auto-log");
                                        }}
                                    />
                                ) : null}
                            </View>
                        ) : null}
                    </View>
                    {step === "category" ? (
                        <StepCategory
                            categories={categories}
                            onSelect={(next) => {
                                setPickedId(next.id);
                                setStep("amount");
                            }}
                            selectedId={category?.id ?? null}
                        />
                    ) : (
                        <View className={FIRST_RUN_KEYPAD}>
                            <AmountNumpad
                                code={currency}
                                fill
                                minorUnits={minorUnitsFor(currency)}
                                onChange={setAmount}
                                showDisplay={false}
                                value={amount}
                            />
                        </View>
                    )}
                </ScrollView>
            </FirstRun>
            {authClient === null ? null : (
                <ScanSignInSheet
                    client={authClient}
                    onOpenChange={(next) => {
                        holdScanForSignIn(next && scanHeldForSignIn());
                        setSignInOpen(next);
                    }}
                    onType={typeInstead}
                    open={signInOpen}
                />
            )}
        </>
    );
}

function DoorButton({
    color,
    icon,
    label,
    onPress,
}: {
    color: string;
    icon: IconSvgElement;
    label: string;
    onPress: () => void;
}) {
    return (
        <Button
            className="rounded-full"
            onPress={onPress}
            size="sm"
            startContent={<HugeiconsIcon color={color} icon={icon} size={18} strokeWidth={1.9} />}
            variant="ghost"
        >
            <Text className="font-sans-medium text-body text-fr-ink">{label}</Text>
        </Button>
    );
}

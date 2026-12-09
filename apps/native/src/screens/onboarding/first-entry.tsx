import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Platform, ScrollView } from "react-native";

import { AmountNumpad } from "@/components/amount-numpad";
import { CategoryIcon } from "@/components/category-icon";
import { FirstRun } from "@/components/first-run";
import { Sentence } from "@/components/sentence/sentence";
import { SentenceValue } from "@/components/sentence/sentence-value";
import { StepCategory } from "@/components/transaction-form/stage/step-category";
import { useDatabase } from "@/contexts/local-data-context";
import { useGlobalCurrency } from "@/data/app-meta";
import { useCategoriesByNamespace } from "@/data/categories";
import { formatAmount, minorUnitsFor } from "@/domain/money";
import { useFirstEntryDraft } from "@/hooks/use-first-entry-draft";
import { useLanguage, useTranslation } from "@/i18n/context";
import { posthog } from "@/lib/posthog";
import { useColors } from "@/theme/use-colors";

import type { FirstEntrySeed } from "./first-entry-seed";
import { STEP_PROGRESS } from "./progress";

export function OnboardingFirstEntry() {
    const db = useDatabase();
    const router = useRouter();
    const t = useTranslation();
    const { language } = useLanguage();
    const colors = useColors();
    const currency = useGlobalCurrency(db);
    const categories = useCategoriesByNamespace(db, false);
    const seed = useLocalSearchParams<FirstEntrySeed>();
    const [step, setStep] = useState<"amount" | "category">("amount");
    const { amount, category, clearFailure, failed, figure, ready, save, saving, setAmount, setPickedId } =
        useFirstEntryDraft({
            categories,
            currency,
            db,
            onSaved: () => router.replace("/onboarding/rhythm"),
            seed,
            source: "onboarding",
        });

    const later = () => {
        if (saving) {
            return;
        }
        clearFailure();
        posthog?.capture("onboarding_first_entry", { outcome: "skipped" });
        router.push("/onboarding/rhythm");
    };

    return (
        <FirstRun
            action={{
                disabled: !ready || saving,
                label: t("common.save"),
                onPress: save,
            }}
            contentScroll="child"
            error={failed ? t("transaction.save.failedBody") : null}
            eyebrow={t("onboarding.firstEntry.eyebrow")}
            progress={STEP_PROGRESS["first-entry"]}
            skip={{ label: t("onboarding.firstEntry.later"), onPress: later }}
            title={t("onboarding.firstEntry.title")}
        >
            {/* Android's keypad sizes its keys to the room left, so the ScrollView has to fill it. Otherwise a
                short phone with three-button navigation scrolls the bottom rows out of view. */}
            <ScrollView
                className={Platform.OS === "android" ? "flex-1" : "shrink grow-0"}
                contentContainerClassName={Platform.OS === "android" ? "grow gap-5" : "gap-5"}
            >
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
                    <AmountNumpad
                        code={currency}
                        fill
                        minorUnits={minorUnitsFor(currency)}
                        onChange={setAmount}
                        showDisplay={false}
                        value={amount}
                    />
                )}
            </ScrollView>
        </FirstRun>
    );
}

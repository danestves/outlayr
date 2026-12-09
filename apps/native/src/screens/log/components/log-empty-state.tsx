import Mic01Icon from "@hugeicons-pro/core-stroke-rounded/Mic01Icon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { AmountNumpad } from "@/components/amount-numpad";
import { AmountsHiddenContext } from "@/components/amount-text";
import { CategoryIcon } from "@/components/category-icon";
import { Sentence } from "@/components/sentence/sentence";
import { SentenceValue } from "@/components/sentence/sentence-value";
import { Text } from "@/components/text";
import { StepCategory } from "@/components/transaction-form/stage/step-category";
import { useDatabase } from "@/contexts/local-data-context";
import { useGlobalCurrency } from "@/data/app-meta";
import { useCategoriesByNamespace } from "@/data/categories";
import { formatAmount, minorUnitsFor } from "@/domain/money";
import { useFirstEntryDraft } from "@/hooks/use-first-entry-draft";
import { useLanguage, useTranslation } from "@/i18n/context";
import { posthog } from "@/lib/posthog";
import { useColors } from "@/theme/use-colors";

export function LogEmptyState() {
    const db = useDatabase();
    const router = useRouter();
    const t = useTranslation();
    const { language } = useLanguage();
    const colors = useColors();
    const currency = useGlobalCurrency(db);
    const categories = useCategoriesByNamespace(db, false);
    const [step, setStep] = useState<"amount" | "category" | null>(null);
    const { amount, category, failed, figure, ready, save, saving, setAmount, setPickedId } = useFirstEntryDraft({
        categories,
        currency,
        db,
        onSaved: () => posthog?.capture("log_empty_entry_saved"),
        source: "form",
    });

    return (
        <View className="w-full max-w-[520px] items-center gap-6 self-center pt-6">
            <Text className="font-sans-semibold text-foreground text-title text-center">{t("log.empty.title")}</Text>
            {/* A draft is being typed, so it stays readable even with amounts hidden on the Log. */}
            <AmountsHiddenContext value={false}>
                <View className="w-full gap-4">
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
                    ) : null}
                    {step === "amount" ? (
                        <AmountNumpad
                            code={currency}
                            minorUnits={minorUnitsFor(currency)}
                            onChange={setAmount}
                            showDisplay={false}
                            value={amount}
                        />
                    ) : null}
                    <View className="flex-row items-center justify-center gap-3">
                        <Pressable
                            accessibilityRole="button"
                            className="bg-accent rounded-full px-7 py-3.5 active:opacity-80 disabled:opacity-50"
                            disabled={!ready || saving}
                            onPress={save}
                        >
                            <Text className="font-sans-semibold text-accent-foreground text-body">
                                {t("common.save")}
                            </Text>
                        </Pressable>
                        <Pressable
                            accessibilityLabel={t("log.add.voice")}
                            accessibilityRole="button"
                            className="bg-surface border-border h-[50px] w-[50px] items-center justify-center rounded-full border active:opacity-60"
                            onPress={() => router.push("/transactions/voice")}
                        >
                            <HugeiconsIcon color={colors.foreground} icon={Mic01Icon} size={22} />
                        </Pressable>
                    </View>
                    {failed ? (
                        <Text
                            accessibilityLiveRegion="polite"
                            className="text-danger text-subtitle text-center leading-snug"
                            role="alert"
                        >
                            {t("transaction.save.failedBody")}
                        </Text>
                    ) : null}
                    <View className="items-center gap-1">
                        <Pressable
                            accessibilityRole="button"
                            className="px-4 pt-3 pb-1 active:opacity-60"
                            onPress={() => router.push("/settings/integrations")}
                        >
                            <Text className="text-tint text-body">{t("log.empty.autoLog")}</Text>
                        </Pressable>
                        <Pressable
                            accessibilityRole="button"
                            className="px-4 py-1 active:opacity-60"
                            onPress={() => router.push("/import")}
                        >
                            <Text className="text-tint text-body">{t("log.empty.import")}</Text>
                        </Pressable>
                    </View>
                </View>
            </AmountsHiddenContext>
        </View>
    );
}
